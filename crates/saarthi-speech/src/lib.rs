//! Local speech for Saarthi (PRD F2/F3). Piper (text to speech) and whisper.cpp (speech to text)
//! run as sidecar processes; the models come from the signed "saarthi-voice" pack.
//!
//! Privacy: nothing here touches the network. Microphone audio lives in memory and, for the few
//! seconds whisper needs it, in one temporary WAV that is deleted on every path (see `whisper`).

mod audio;
mod clips;
mod config;
mod error;
mod piper;
mod resample;
mod service;
mod sidecar;
mod whisper;

pub use audio::{Pcm, Player, PlaybackDone, Recorder};
pub use clips::{load_clip, resolve_clip};
pub use config::{
    Availability, SpeechConfig, SttModel, TtsVoice, VoiceManifest, MAX_RECORDING_SECONDS, PIPER_TIMEOUT, STT_SAMPLE_RATE,
    VOICE_MANIFEST_FILE, WHISPER_TIMEOUT,
};
pub use error::SpeechError;
pub use piper::PiperSynthesizer;
pub use resample::{resample_linear, samples_to_f32, samples_to_i16, to_mono};
pub use service::{DirectoryProvider, SpeechService, Transcript};
pub use whisper::{purge_stale_scratch, WhisperTranscriber};
