//! COM apartment guard and the small helpers every Windows module shares.

use windows::core::Error;
use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED};

/// A short, learner-safe reason for an `unknown` result, e.g. "reading the foreground window failed (0x80070005)".
pub type Reason = String;

pub fn describe_failure(action: &str, error: &Error) -> Reason {
    format!("{action} failed (0x{:08x})", error.code().0)
}

/// Single-threaded apartment for the current thread; shell and UI Automation objects must be used on it.
pub struct ComApartment;

impl ComApartment {
    pub fn enter() -> Result<Self, Reason> {
        // SAFETY: plain COM initialisation; balanced by `Drop`.
        let result = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) };
        if result.is_ok() {
            Ok(Self)
        } else {
            Err(format!("COM initialisation failed (0x{:08x})", result.0))
        }
    }
}

impl Drop for ComApartment {
    fn drop(&mut self) {
        // SAFETY: only constructed after a successful `CoInitializeEx` on this thread.
        unsafe { CoUninitialize() };
    }
}
