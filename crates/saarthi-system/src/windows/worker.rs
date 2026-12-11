//! The STA thread: owns every COM object, answers requests, and watches the foreground app.

use super::automation::{Found, UiAutomationReader};
use super::com::{ComApartment, Reason};
use super::explorer::{read_view, ExplorerView};
use super::foreground::{app_of_window, foreground_app, foreground_window_handle};
use super::settings::evaluate_setting;
use crate::app_catalog::AppCatalog;
use crate::broadcaster::EventBroadcaster;
use crate::file_activity::now_ms;
use crate::folders::{folder_id, KnownFolderPaths};
use crate::language::lang_from_language_id;
use crate::ui_roles::UiaRoleMap;
use saarthi_contracts::{CheckContext, CheckResult, CheckSpec, ItemType, KnownFolder, Lang, ScreenRect, SystemEvent, UiTarget};
use std::collections::BTreeMap;
use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::time::Duration;
use windows::core::HSTRING;
use windows::Win32::Foundation::HWND;
use windows::Win32::Globalization::GetUserDefaultUILanguage;
use windows::Win32::UI::WindowsAndMessaging::FindWindowW;

/// How often the foreground app is sampled to emit `AppActive` events (a step must confirm within 1 s).
const FOREGROUND_POLL_INTERVAL: Duration = Duration::from_millis(250);
const NO_ACTIVE_APP: &str = "none";
const UNRECOGNISED_APP: &str = "unrecognised";
const ELEMENT_NOT_VISIBLE: &str = "element not visible";

pub enum Request {
    Evaluate { check: CheckSpec, context: CheckContext, reply: Sender<CheckResult> },
    Locate { target: UiTarget, reply: Sender<Option<ScreenRect>> },
}

pub fn spawn(folders: KnownFolderPaths, broadcaster: EventBroadcaster) -> Sender<Request> {
    let (requests, incoming) = channel::<Request>();
    let spawned = std::thread::Builder::new().name("saarthi-windows-com".into()).spawn(move || {
        let apartment = ComApartment::enter();
        let mut desktop = Desktop::new(folders, apartment.as_ref().err().cloned());
        let mut last_announced_app: Option<String> = None;
        loop {
            match incoming.recv_timeout(FOREGROUND_POLL_INTERVAL) {
                Ok(request) => desktop.answer(request),
                Err(RecvTimeoutError::Timeout) => desktop.announce_app_change(&broadcaster, &mut last_announced_app),
                Err(RecvTimeoutError::Disconnected) => break,
            }
        }
    });
    if let Err(error) = spawned {
        log::warn!("cannot start the Windows COM thread: {error}");
    }
    requests
}

/// Everything the COM thread needs. Fields are `Err(reason)` when that part could not start, so each
/// check can say why it is unknown instead of the whole watcher failing.
struct Desktop {
    folders: KnownFolderPaths,
    catalog: Result<AppCatalog, Reason>,
    reader: Result<UiAutomationReader, Reason>,
    os_language: Lang,
}

impl Desktop {
    fn new(folders: KnownFolderPaths, com_failure: Option<Reason>) -> Self {
        let catalog = AppCatalog::bundled().ok_or_else(|| "app list is unreadable".to_owned());
        let reader = match com_failure {
            Some(reason) => Err(reason),
            None => UiAutomationReader::new(UiaRoleMap::bundled()),
        };
        // SAFETY: no arguments, returns a language id.
        let os_language = lang_from_language_id(unsafe { GetUserDefaultUILanguage() });
        Self { folders, catalog, reader, os_language }
    }

    fn answer(&mut self, request: Request) {
        match request {
            Request::Evaluate { check, context, reply } => {
                let _ = reply.send(self.evaluate(&check, &context));
            }
            Request::Locate { target, reply } => {
                let _ = reply.send(self.locate(&target));
            }
        }
    }

    fn announce_app_change(&self, broadcaster: &EventBroadcaster, last_announced_app: &mut Option<String>) {
        let Ok(catalog) = &self.catalog else { return };
        let Ok(Some(app)) = foreground_app(catalog) else { return };
        if last_announced_app.as_deref() != Some(app.as_str()) {
            broadcaster.emit(&SystemEvent::AppActive { app: app.clone(), at: now_ms() });
            *last_announced_app = Some(app);
        }
    }

    fn evaluate(&self, check: &CheckSpec, _context: &CheckContext) -> CheckResult {
        let outcome = match check {
            CheckSpec::AppActive { app } => self.app_active(app),
            CheckSpec::FolderShowing { app, folder } => self.folder_showing(app, *folder),
            CheckSpec::UiVisible { target } => self.ui_visible(target),
            CheckSpec::Selected { in_folder, item_type, capture_as } => self.selected(*in_folder, *item_type, capture_as.as_deref()),
            CheckSpec::Setting { key, equals } => Ok(evaluate_setting(key, equals)),
            CheckSpec::AskLearner => Err("the learner confirms this step".to_owned()),
            CheckSpec::Created { .. } | CheckSpec::Exists { .. } | CheckSpec::Renamed { .. } | CheckSpec::Deleted { .. } => {
                Err("file checks are answered by the file activity log".to_owned())
            }
        };
        outcome.unwrap_or_else(CheckResult::unknown)
    }

    fn catalog(&self) -> Result<&AppCatalog, Reason> {
        self.catalog.as_ref().map_err(Clone::clone)
    }

    fn app_active(&self, app: &str) -> Result<CheckResult, Reason> {
        let active = foreground_app(self.catalog()?)?;
        if active.as_deref() == Some(app) {
            return Ok(CheckResult::pass());
        }
        let observed = match (active, foreground_window_handle()) {
            (Some(other), _) => other,
            (None, Some(_)) => UNRECOGNISED_APP.to_owned(),
            (None, None) => NO_ACTIVE_APP.to_owned(),
        };
        Ok(CheckResult::fail(Some(format!("active app {observed}"))))
    }

    /// The File Explorer window in front, with its folder and selection; `Ok(None)` if the app in front is something else.
    fn explorer_view_if_in_front(&self, app: &str) -> Result<Option<ExplorerView>, Reason> {
        let catalog = self.catalog()?;
        if !catalog.is_folder_view_app(app) {
            return Err(format!("showing a folder is not supported for {app}"));
        }
        let Some(window_handle) = foreground_window_handle() else { return Ok(None) };
        if app_of_window(catalog, window_handle)?.as_deref() != Some(app) {
            return Ok(None);
        }
        read_view(window_handle).map(Some)
    }

    fn folder_showing(&self, app: &str, folder: KnownFolder) -> Result<CheckResult, Reason> {
        let Some(view) = self.explorer_view_if_in_front(app)? else {
            return Ok(CheckResult::fail(Some(format!("{app} is not in front"))));
        };
        match self.folders.folder_at(&view.folder_path) {
            Some(showing) if showing == folder => Ok(CheckResult::pass()),
            Some(showing) => Ok(CheckResult::fail(Some(format!("{app} showing {}", folder_id(showing))))),
            None => Ok(CheckResult::fail(Some(format!("{app} showing another folder")))),
        }
    }

    fn selected(&self, folder: KnownFolder, item_type: ItemType, capture_as: Option<&str>) -> Result<CheckResult, Reason> {
        let explorer_app = self.catalog()?.folder_view_app_ids().next().ok_or_else(|| "no folder-view app configured".to_owned())?;
        let nothing_selected = || CheckResult::fail(Some(format!("nothing selected in {}", folder_id(folder))));
        let Some(view) = self.explorer_view_if_in_front(explorer_app)? else { return Ok(nothing_selected()) };
        if self.folders.folder_at(&view.folder_path) != Some(folder) {
            return Ok(nothing_selected());
        }
        let Some(selected) = view.first_selected_path else { return Ok(nothing_selected()) };
        let is_folder = std::fs::metadata(&selected).map(|metadata| metadata.is_dir());
        let Some(name) = selected.file_name().map(|name| name.to_string_lossy().into_owned()) else { return Ok(nothing_selected()) };
        match is_folder {
            Ok(is_folder) if is_folder == (item_type == ItemType::Folder) => Ok(CheckResult {
                captured: capture_as.map(|key| BTreeMap::from([(key.to_owned(), name)])),
                ..CheckResult::pass()
            }),
            _ => Ok(nothing_selected()),
        }
    }

    /// The window to search: the one in front, or for a named app that is not in front, its own top-level window by class.
    fn search_root(&self, target: &UiTarget) -> Result<Option<HWND>, Reason> {
        let catalog = self.catalog()?;
        let in_front = foreground_window_handle();
        let Some(app) = target.app.as_deref() else { return Ok(in_front) };
        if let Some(window_handle) = in_front {
            if app_of_window(catalog, window_handle)?.as_deref() == Some(app) {
                return Ok(Some(window_handle));
            }
        }
        match catalog.expectation(app) {
            Some((_, Some(window_class))) => {
                // SAFETY: the class name string outlives the call; a missing window is reported as an error.
                Ok(unsafe { FindWindowW(&HSTRING::from(window_class), None) }.ok())
            }
            _ => Ok(None),
        }
    }

    fn find_element(&self, target: &UiTarget) -> Result<Found, Reason> {
        let reader = self.reader.as_ref().map_err(Clone::clone)?;
        match self.search_root(target)? {
            Some(root_window) => reader.find(root_window, target, self.os_language),
            None => Ok(Found::NotThere),
        }
    }

    fn ui_visible(&self, target: &UiTarget) -> Result<CheckResult, Reason> {
        Ok(match self.find_element(target)? {
            Found::At(_) => CheckResult::pass(),
            Found::NotThere => CheckResult::fail(Some(ELEMENT_NOT_VISIBLE.to_owned())),
        })
    }

    fn locate(&self, target: &UiTarget) -> Option<ScreenRect> {
        match self.find_element(target) {
            Ok(Found::At(rect)) => Some(rect),
            Ok(Found::NotThere) => None,
            Err(reason) => {
                log::debug!("locate failed: {reason}");
                None
            }
        }
    }
}
