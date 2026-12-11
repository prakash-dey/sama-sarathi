//! Choosing the `SystemWatcher` for this OS.

use crate::file_activity::FileActivityLog;
use crate::folders::KnownFolderPaths;
use crate::fs_checks::evaluate_file_check;
use saarthi_contracts::{CheckContext, CheckResult, CheckSpec, Lang, OsId, ScreenRect, SystemEvent, SystemWatcher, UiTarget};
use std::sync::mpsc::Sender;

pub const NOT_SUPPORTED_YET: &str = "not supported on this OS yet";

pub fn current_os() -> OsId {
    if cfg!(target_os = "windows") {
        OsId::Windows11
    } else if cfg!(target_os = "macos") {
        OsId::Macos
    } else {
        OsId::Linux
    }
}

pub fn create_watcher(folders: KnownFolderPaths) -> Box<dyn SystemWatcher> {
    #[cfg(windows)]
    {
        Box::new(crate::windows::Windows11Watcher::new(folders))
    }
    #[cfg(not(windows))]
    {
        Box::new(PortableWatcher::new(folders))
    }
}

/// File checks only; every check that needs the screen answers "unknown" (AT-SPI / macOS later).
pub struct PortableWatcher {
    log: FileActivityLog,
    os: OsId,
}

impl PortableWatcher {
    pub fn new(folders: KnownFolderPaths) -> Self {
        Self::with_os(folders, current_os())
    }

    pub fn with_os(folders: KnownFolderPaths, os: OsId) -> Self {
        Self { log: FileActivityLog::start(folders), os }
    }
}

impl SystemWatcher for PortableWatcher {
    fn os(&self) -> OsId {
        self.os
    }

    fn evaluate(&self, check: &CheckSpec, context: &CheckContext) -> CheckResult {
        evaluate_file_check(&self.log, check, context).unwrap_or_else(|| CheckResult::unknown(NOT_SUPPORTED_YET))
    }

    fn locate(&self, _target: &UiTarget, _lang: Lang) -> Option<ScreenRect> {
        None
    }

    fn subscribe(&self, sender: Sender<SystemEvent>) {
        self.log.subscribe(sender);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::sandbox;
    use saarthi_contracts::{CheckStatus, KnownFolder, LocalizedText};
    use std::collections::BTreeMap;

    fn context() -> CheckContext {
        CheckContext { vars: BTreeMap::new(), step_started_at: 0, lang: Lang::En }
    }

    #[test]
    fn screen_checks_are_unknown_and_locate_is_none() {
        let sandbox = sandbox();
        let watcher = PortableWatcher::new(sandbox.folders.clone());
        let screen_checks = [
            CheckSpec::AppActive { app: "file-explorer".into() },
            CheckSpec::FolderShowing { app: "file-explorer".into(), folder: KnownFolder::Documents },
            CheckSpec::Selected { in_folder: KnownFolder::Documents, item_type: saarthi_contracts::ItemType::File, capture_as: None },
            CheckSpec::Setting { key: "audio.volume".into(), equals: saarthi_contracts::SettingValue::Number(50.0) },
            CheckSpec::AskLearner,
        ];
        for check in &screen_checks {
            let result = watcher.evaluate(check, &context());
            assert_eq!(result.status, CheckStatus::Unknown);
            assert_eq!(result.observed.as_deref(), Some(NOT_SUPPORTED_YET));
        }
        let target = UiTarget { role: "button".into(), name: LocalizedText { en: "OK".into(), hi: "ठीक है".into(), hinglish: None }, app: None };
        assert!(watcher.locate(&target, Lang::En).is_none());
    }

    #[test]
    fn reports_the_host_os() {
        let sandbox = sandbox();
        let watcher = create_watcher(sandbox.folders.clone());
        assert_eq!(watcher.os(), current_os());
        assert_ne!(watcher.os(), OsId::Windows11);
    }
}
