use std::fmt::Display;

/// Details can contain absolute paths, so the shell logs them and tells the webview only
/// a fixed short message.
#[derive(Debug, thiserror::Error, PartialEq, Eq)]
pub enum SpeechError {
    #[error("speech feature unavailable: {0}")]
    Unavailable(String),
    #[error("sidecar failed: {0}")]
    Sidecar(String),
    #[error("sidecar timed out")]
    Timeout,
    #[error("audio device error: {0}")]
    Audio(String),
    #[error("invalid request: {0}")]
    Invalid(String),
}

pub(crate) fn audio_error(error: impl Display) -> SpeechError {
    SpeechError::Audio(error.to_string())
}

pub(crate) fn sidecar_error(error: impl Display) -> SpeechError {
    SpeechError::Sidecar(error.to_string())
}
