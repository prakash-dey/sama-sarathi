//! Which window is in front and which app it belongs to.

use super::com::{describe_failure, Reason};
use crate::app_catalog::AppCatalog;
use windows::core::PWSTR;
use windows::Win32::Foundation::{CloseHandle, BOOL, HANDLE, HWND, LPARAM, MAX_PATH};
use windows::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION};
use windows::Win32::UI::WindowsAndMessaging::{EnumChildWindows, GetClassNameW, GetForegroundWindow, GetWindowThreadProcessId};

const CLASS_NAME_CAPACITY: usize = 256;

struct WindowIdentity {
    process_id: u32,
    /// File name only, never the directory: it is compared with the app catalog.
    process_image_name: String,
    window_class: String,
}

struct OwnedProcessHandle(HANDLE);

impl Drop for OwnedProcessHandle {
    fn drop(&mut self) {
        // SAFETY: the handle came from `OpenProcess` and is closed exactly once here.
        // Nothing useful can be done if closing fails.
        let _ = unsafe { CloseHandle(self.0) };
    }
}

pub fn foreground_window_handle() -> Option<HWND> {
    // SAFETY: no arguments; returns a null handle when there is no foreground window.
    let window_handle = unsafe { GetForegroundWindow() };
    (!window_handle.is_invalid()).then_some(window_handle)
}

fn window_class(window_handle: HWND) -> String {
    let mut buffer = [0u16; CLASS_NAME_CAPACITY];
    // SAFETY: the slice outlives the call; the API writes at most its length.
    let length = unsafe { GetClassNameW(window_handle, &mut buffer) };
    String::from_utf16_lossy(&buffer[..usize::try_from(length).unwrap_or(0)])
}

fn window_process_id(window_handle: HWND) -> u32 {
    let mut process_id = 0u32;
    // SAFETY: the out-pointer is a valid local.
    unsafe { GetWindowThreadProcessId(window_handle, Some(&mut process_id)) };
    process_id
}

fn process_image_name(process_id: u32) -> Result<String, Reason> {
    // SAFETY: the returned handle is owned by the guard below.
    let process = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, process_id) }
        .map(OwnedProcessHandle)
        .map_err(|error| describe_failure("opening the window's process", &error))?;
    let mut buffer = [0u16; MAX_PATH as usize];
    let mut length = buffer.len() as u32;
    // SAFETY: `buffer` and `length` stay valid for the call; `length` is the buffer capacity in characters.
    unsafe { QueryFullProcessImageNameW(process.0, PROCESS_NAME_WIN32, PWSTR(buffer.as_mut_ptr()), &mut length) }
        .map_err(|error| describe_failure("reading the process name", &error))?;
    let full_path = String::from_utf16_lossy(&buffer[..length as usize]);
    Ok(full_path.rsplit(['\\', '/']).next().unwrap_or_default().to_owned())
}

fn identify_window(window_handle: HWND) -> Result<WindowIdentity, Reason> {
    let process_id = window_process_id(window_handle);
    Ok(WindowIdentity { process_id, process_image_name: process_image_name(process_id)?, window_class: window_class(window_handle) })
}

struct ChildSearch {
    wanted_class: String,
    host_process_id: u32,
    found: Option<HWND>,
}

unsafe extern "system" fn visit_child(child_handle: HWND, search_pointer: LPARAM) -> BOOL {
    // SAFETY: `search_pointer` is the address of the `ChildSearch` passed by `find_content_child`, alive during the enumeration.
    let search = unsafe { &mut *(search_pointer.0 as *mut ChildSearch) };
    let is_wanted_class = window_class(child_handle) == search.wanted_class;
    if is_wanted_class && window_process_id(child_handle) != search.host_process_id {
        search.found = Some(child_handle);
        return BOOL(0);
    }
    BOOL(1)
}

/// A modern app's real window is a child of the frame host window and belongs to the app's own process.
fn find_content_child(host_window: HWND, content_class: &str, host_process_id: u32) -> Option<HWND> {
    let mut search = ChildSearch { wanted_class: content_class.to_owned(), host_process_id, found: None };
    // SAFETY: the callback only dereferences the pointer passed here, which outlives the call.
    // The return value is FALSE when the callback stops the walk early, which is how a match is reported.
    let _ = unsafe { EnumChildWindows(host_window, Some(visit_child), LPARAM(&mut search as *mut ChildSearch as isize)) };
    search.found
}

/// The catalog app id of a window, or `None` for an app the catalog does not know.
pub fn app_of_window(catalog: &AppCatalog, window_handle: HWND) -> Result<Option<String>, Reason> {
    let identity = identify_window(window_handle)?;
    let frame_host = catalog.frame_host();
    let is_frame_host = identity.process_image_name.eq_ignore_ascii_case(&frame_host.process)
        && identity.window_class.eq_ignore_ascii_case(&frame_host.window_class);
    if is_frame_host {
        if let Some(content) = find_content_child(window_handle, &frame_host.content_window_class, identity.process_id) {
            let content_identity = identify_window(content)?;
            return Ok(catalog.identify(&content_identity.process_image_name, &content_identity.window_class).map(str::to_owned));
        }
    }
    Ok(catalog.identify(&identity.process_image_name, &identity.window_class).map(str::to_owned))
}

/// The app id in front, `Ok(None)` when it is not one the catalog knows or nothing is in front.
pub fn foreground_app(catalog: &AppCatalog) -> Result<Option<String>, Reason> {
    match foreground_window_handle() {
        Some(window_handle) => app_of_window(catalog, window_handle),
        None => Ok(None),
    }
}
