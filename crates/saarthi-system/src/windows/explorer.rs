//! Exact folder and selection of the File Explorer window in front, through Shell COM
//! (IShellWindows -> IShellBrowser -> IShellView -> IFolderView). Paths stay in this module's callers.

use super::com::{describe_failure, Reason};
use std::path::PathBuf;
use windows::core::{Interface, PWSTR, VARIANT};
use windows::Win32::Foundation::HWND;
use windows::Win32::System::Com::{CoCreateInstance, CoTaskMemFree, IServiceProvider, CLSCTX_ALL};

use windows::Win32::UI::Shell::{
    IFolderView, IPersistFolder2, IShellBrowser, IShellItemArray, IShellView, IShellWindows, IWebBrowserApp, SHGetPathFromIDListW, ShellWindows,
    SID_STopLevelBrowser, SIGDN_FILESYSPATH, SVGIO_SELECTION,
};
use windows::Win32::UI::WindowsAndMessaging::IsWindowVisible;

pub struct ExplorerView {
    pub folder_path: PathBuf,
    /// First selected item with a real file-system path; `None` when nothing (or only a virtual item) is selected.
    pub first_selected_path: Option<PathBuf>,
}

/// One Explorer window can host several tabs, each with its own browser object and the same top-level
/// window handle; the visible tab window is the one the learner sees.
struct TabCandidate {
    shell_view: IShellView,
    tab_is_visible: bool,
}

pub fn read_view(explorer_window: HWND) -> Result<ExplorerView, Reason> {
    let candidates = tabs_of_window(explorer_window)?;
    let chosen = candidates
        .iter()
        .find(|candidate| candidate.tab_is_visible)
        .or_else(|| candidates.first())
        .ok_or_else(|| "no Explorer view found for the foreground window".to_owned())?;
    view_state(&chosen.shell_view)
}

fn tabs_of_window(explorer_window: HWND) -> Result<Vec<TabCandidate>, Reason> {
    // SAFETY: standard COM activation on an STA thread.
    let shell_windows: IShellWindows =
        unsafe { CoCreateInstance(&ShellWindows, None, CLSCTX_ALL) }.map_err(|error| describe_failure("opening the shell windows list", &error))?;
    // SAFETY: plain COM getter.
    let count = unsafe { shell_windows.Count() }.map_err(|error| describe_failure("counting Explorer windows", &error))?;
    let mut candidates = Vec::new();
    for index in 0..count {
        if let Some(candidate) = tab_if_in_window(&shell_windows, index, explorer_window) {
            candidates.push(candidate);
        }
    }
    Ok(candidates)
}

/// Any failure on one entry just means that entry is not the window we want (windows come and go).
fn tab_if_in_window(shell_windows: &IShellWindows, index: i32, explorer_window: HWND) -> Option<TabCandidate> {
    // SAFETY: COM calls on interfaces created on this thread; every result is checked.
    unsafe {
        let dispatch = shell_windows.Item(&VARIANT::from(index)).ok()?;
        let browser_app: IWebBrowserApp = dispatch.cast().ok()?;
        let window_value = browser_app.HWND().ok()?.0;
        if window_value != explorer_window.0 as isize {
            return None;
        }
        let provider: IServiceProvider = browser_app.cast().ok()?;
        let shell_browser: IShellBrowser = provider.QueryService(&SID_STopLevelBrowser).ok()?;
        let shell_view = shell_browser.QueryActiveShellView().ok()?;
        let tab_window: HWND = shell_browser.GetWindow().ok()?;
        Some(TabCandidate { shell_view, tab_is_visible: IsWindowVisible(tab_window).as_bool() })
    }
}

fn view_state(shell_view: &IShellView) -> Result<ExplorerView, Reason> {
    let folder_view: IFolderView = shell_view.cast().map_err(|error| describe_failure("reading the folder view", &error))?;
    Ok(ExplorerView { folder_path: current_folder_path(&folder_view)?, first_selected_path: first_selected_path(&folder_view) })
}

fn current_folder_path(folder_view: &IFolderView) -> Result<PathBuf, Reason> {
    // SAFETY: COM calls; the PIDL returned by `GetCurFolder` is freed below.
    unsafe {
        let persist: IPersistFolder2 = folder_view.GetFolder().map_err(|error| describe_failure("reading the current folder", &error))?;
        let item_list = persist.GetCurFolder().map_err(|error| describe_failure("reading the folder location", &error))?;
        let mut buffer = [0u16; 260];
        let converted = SHGetPathFromIDListW(item_list, &mut buffer).as_bool();
        CoTaskMemFree(Some(item_list as *const std::ffi::c_void));
        if !converted {
            return Err("the current folder has no file-system path".to_owned());
        }
        let length = buffer.iter().position(|&character| character == 0).unwrap_or(buffer.len());
        Ok(PathBuf::from(String::from_utf16_lossy(&buffer[..length])))
    }
}

fn first_selected_path(folder_view: &IFolderView) -> Option<PathBuf> {
    // SAFETY: COM calls; the display-name string is freed after copying.
    unsafe {
        let selection: IShellItemArray = folder_view.Items(SVGIO_SELECTION).ok()?;
        if selection.GetCount().ok()? == 0 {
            return None;
        }
        let item = selection.GetItemAt(0).ok()?;
        let name: PWSTR = item.GetDisplayName(SIGDN_FILESYSPATH).ok()?;
        let path = name.to_string().ok().map(PathBuf::from);
        CoTaskMemFree(Some(name.0 as *const std::ffi::c_void));
        path
    }
}

