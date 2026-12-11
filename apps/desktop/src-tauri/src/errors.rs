//! Errors that cross the IPC boundary: short fixed messages. Details (which may contain
//! absolute paths) go to the log only, never to the webview.

use saarthi_contracts::StoreError;

pub fn store_message(error: StoreError) -> String {
    log::warn!("store operation failed: {error}");
    match error {
        StoreError::Storage(_) => "storage error",
        StoreError::Crypto(_) => "encryption error",
        StoreError::Invalid(_) => "invalid request",
    }
    .to_string()
}

pub fn task_message(operation: &str, error: impl std::fmt::Display) -> String {
    log::warn!("{operation} failed: {error}");
    format!("{operation} failed")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn messages_never_include_the_underlying_detail() {
        let message = store_message(StoreError::Storage("C:\\Users\\asha\\learner.db is locked".to_string()));
        assert_eq!(message, "storage error");
    }
}
