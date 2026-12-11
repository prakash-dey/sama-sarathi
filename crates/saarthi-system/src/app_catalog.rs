//! Which app id (as used in content, e.g. "file-explorer") a foreground window belongs to,
//! from `data/windows11-apps.json`. Pure logic: the Windows layer supplies process and class.

use serde::Deserialize;
use std::collections::BTreeMap;

const APP_DATA: &str = include_str!("../data/windows11-apps.json");

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AppEntry {
    process: String,
    #[serde(default)]
    window_class: Option<String>,
}

/// Modern (UWP) apps are drawn inside one host window; the real app is its content child window.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FrameHost {
    pub process: String,
    pub window_class: String,
    pub content_window_class: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppCatalog {
    frame_host: FrameHost,
    /// Apps whose windows show a folder (the Shell COM reader answers for these).
    folder_view_apps: Vec<String>,
    apps: BTreeMap<String, AppEntry>,
}

impl AppCatalog {
    pub fn from_json(text: &str) -> Result<Self, serde_json::Error> {
        serde_json::from_str(text)
    }

    /// Parsed once by the caller and kept; `None` only if the embedded file is broken (covered by a test).
    pub fn bundled() -> Option<Self> {
        Self::from_json(APP_DATA).ok()
    }

    pub fn is_folder_view_app(&self, app_id: &str) -> bool {
        self.folder_view_apps.iter().any(|candidate| candidate == app_id)
    }

    pub fn folder_view_app_ids(&self) -> impl Iterator<Item = &str> {
        self.folder_view_apps.iter().map(String::as_str)
    }

    pub fn frame_host(&self) -> &FrameHost {
        &self.frame_host
    }

    /// The most specific entry wins: an entry that also names a window class beats one that does not.
    pub fn identify(&self, process_image_name: &str, window_class: &str) -> Option<&str> {
        self.apps
            .iter()
            .filter(|(_, entry)| entry.process.eq_ignore_ascii_case(process_image_name))
            .filter(|(_, entry)| entry.window_class.as_deref().is_none_or(|wanted| wanted.eq_ignore_ascii_case(window_class)))
            .max_by_key(|(_, entry)| entry.window_class.is_some())
            .map(|(app_id, _)| app_id.as_str())
    }

    /// The process and window class an app id is expected to have, used to find its window.
    pub fn expectation(&self, app_id: &str) -> Option<(&str, Option<&str>)> {
        self.apps.get(app_id).map(|entry| (entry.process.as_str(), entry.window_class.as_deref()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn catalog() -> AppCatalog {
        AppCatalog::from_json(APP_DATA).expect("bundled data parses")
    }

    #[test]
    fn explorer_windows_are_told_apart_by_class() {
        let apps = catalog();
        assert_eq!(apps.identify("explorer.exe", "CabinetWClass"), Some("file-explorer"));
        assert_eq!(apps.identify("EXPLORER.EXE", "Shell_TrayWnd"), Some("taskbar"));
        assert_eq!(apps.identify("explorer.exe", "Progman"), None);
    }

    #[test]
    fn process_only_entries_match_any_class() {
        let apps = catalog();
        assert_eq!(apps.identify("Notepad.exe", "Notepad"), Some("notepad"));
        assert_eq!(apps.identify("msedge.exe", "Chrome_WidgetWin_1"), Some("edge"));
        assert_eq!(apps.identify("SystemSettings.exe", "Windows.UI.Core.CoreWindow"), Some("settings"));
    }

    #[test]
    fn unknown_processes_are_not_guessed() {
        assert_eq!(catalog().identify("mystery.exe", "Anything"), None);
    }

    #[test]
    fn explorer_is_the_folder_view_app() {
        assert!(catalog().is_folder_view_app("file-explorer"));
        assert!(!catalog().is_folder_view_app("notepad"));
    }

    #[test]
    fn frame_host_is_configured() {
        assert_eq!(catalog().frame_host().window_class, "ApplicationFrameWindow");
    }
}
