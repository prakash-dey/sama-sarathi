use crate::audio::Pcm;
use crate::config::PIPER_TIMEOUT;
use crate::error::{sidecar_error, SpeechError};
use crate::sidecar::run_sidecar;
use serde::Deserialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

/// Speaking rates outside this range are unintelligible; the UI offers 0.75 to 1.25.
const RATE_MIN: f32 = 0.5;
const RATE_MAX: f32 = 2.0;
const BYTES_PER_SAMPLE: usize = 2;

#[derive(Deserialize)]
struct PiperConfigFile {
    audio: PiperAudio,
}

#[derive(Deserialize)]
struct PiperAudio {
    sample_rate: u32,
}

/// Text to speech through the Piper executable (one process per sentence; the model loads in
/// well under a second on the target laptop, see docs/SPEECH.md for the benchmark).
pub struct PiperSynthesizer {
    executable: PathBuf,
    model: PathBuf,
    config: PathBuf,
    timeout: Duration,
}

impl PiperSynthesizer {
    pub fn new(executable: &Path, model: &Path, config: &Path) -> Self {
        Self { executable: executable.to_path_buf(), model: model.to_path_buf(), config: config.to_path_buf(), timeout: PIPER_TIMEOUT }
    }

    pub fn with_timeout(mut self, timeout: Duration) -> Self {
        self.timeout = timeout;
        self
    }

    /// Speaking `rate` 1.0 is normal; Piper's `--length_scale` is the inverse (bigger = slower).
    pub fn synthesize(&self, text: &str, rate: f32) -> Result<Pcm, SpeechError> {
        if text.trim().is_empty() {
            return Err(SpeechError::Invalid("nothing to say".to_string()));
        }
        let sample_rate = self.sample_rate()?;
        let length_scale = 1.0 / rate.clamp(RATE_MIN, RATE_MAX);
        let arguments = vec![
            "--model".to_string(),
            self.model.to_string_lossy().into_owned(),
            "--config".to_string(),
            self.config.to_string_lossy().into_owned(),
            "--output_raw".to_string(),
            "--length_scale".to_string(),
            format!("{length_scale:.3}"),
        ];
        // Piper reads one utterance per line.
        let input = format!("{}\n", text.replace(['\r', '\n'], " "));
        let raw = run_sidecar(&self.executable, &arguments, input.as_bytes(), self.timeout)?;
        if raw.len() < BYTES_PER_SAMPLE {
            return Err(sidecar_error("piper produced no audio"));
        }
        let samples = raw.chunks_exact(BYTES_PER_SAMPLE).map(|pair| i16::from_le_bytes([pair[0], pair[1]])).collect();
        Ok(Pcm { samples, sample_rate })
    }

    fn sample_rate(&self) -> Result<u32, SpeechError> {
        let bytes = fs::read(&self.config).map_err(sidecar_error)?;
        let parsed: PiperConfigFile = serde_json::from_slice(&bytes).map_err(sidecar_error)?;
        Ok(parsed.audio.sample_rate)
    }
}
