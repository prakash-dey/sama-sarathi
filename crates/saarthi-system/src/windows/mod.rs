//! Windows 11 `SystemWatcher`: file activity (portable) plus UI Automation, Shell COM and settings.
//!
//! COM objects are not `Send`, so all COM work happens on one dedicated STA thread (`worker`); this
//! struct only holds channels and is `Send + Sync`.
//!
//! Not implemented: learner input events (`SystemEvent::LearnerInput`). They need a global
//! low-level hook (SetWindowsHookEx WH_MOUSE_LL / WH_KEYBOARD_LL) and a decision about privacy; see WINDOWS-TESTING.md.

mod automation;
mod com;
mod explorer;
mod foreground;
mod settings;
mod worker;

use crate::file_activity::FileActivityLog;
use crate::folders::KnownFolderPaths;
use crate::fs_checks::evaluate_file_check;
use saarthi_contracts::{CheckContext, CheckResult, CheckSpec, Lang, OsId, ScreenRect, SystemEvent, SystemWatcher, UiTarget};
use std::sync::mpsc::{channel, Sender};
use std::time::Duration;
use worker::Request;

/// Upper bound for one answer from the COM thread (the UIA search budget plus slack).
const REPLY_TIMEOUT: Duration = Duration::from_millis(2000);

pub struct Windows11Watcher {
    log: FileActivityLog,
    requests: Sender<Request>,
}

impl Windows11Watcher {
    pub fn new(folders: KnownFolderPaths) -> Self {
        let log = FileActivityLog::start(folders.clone());
        let requests = worker::spawn(folders, log.broadcaster());
        Self { log, requests }
    }
}

impl SystemWatcher for Windows11Watcher {
    fn os(&self) -> OsId {
        OsId::Windows11
    }

    fn evaluate(&self, check: &CheckSpec, context: &CheckContext) -> CheckResult {
        if let Some(result) = evaluate_file_check(&self.log, check, context) {
            return result;
        }
        let (reply, answer) = channel();
        let request = Request::Evaluate { check: check.clone(), context: context.clone(), reply };
        if self.requests.send(request).is_err() {
            return CheckResult::unknown("system reader stopped");
        }
        answer.recv_timeout(REPLY_TIMEOUT).unwrap_or_else(|_| CheckResult::unknown("system reader did not answer in time"))
    }

    fn locate(&self, target: &UiTarget, _lang: Lang) -> Option<ScreenRect> {
        let (reply, answer) = channel();
        self.requests.send(Request::Locate { target: target.clone(), reply }).ok()?;
        answer.recv_timeout(REPLY_TIMEOUT).ok().flatten()
    }

    fn subscribe(&self, sender: Sender<SystemEvent>) {
        self.log.subscribe(sender);
    }
}
