use crate::config::{STT_SAMPLE_RATE, WHISPER_TIMEOUT};
use crate::error::{audio_error, SpeechError};
use crate::sidecar::run_sidecar;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;

/// Scratch files start with this so leftovers from a crash can be recognised and removed.
const SCRATCH_PREFIX: &str = "saarthi-stt-";
const SCRATCH_EXTENSION: &str = "wav";
/// whisper prints these for silence or non-speech; they are not what the learner said.
const NOISE_OPENERS: [char; 2] = ['[', '('];
const NOISE_CLOSERS: [char; 2] = [']', ')'];

static SCRATCH_COUNTER: AtomicU64 = AtomicU64::new(0);

/// A temporary WAV that is deleted when dropped: success, error, timeout or panic.
/// This is the "audio is deleted right after transcription" guarantee.
struct ScratchWav {
    path: PathBuf,
}

impl ScratchWav {
    fn create(directory: &Path, samples: &[i16]) -> Result<Self, SpeechError> {
        fs::create_dir_all(directory).map_err(audio_error)?;
        let sequence = SCRATCH_COUNTER.fetch_add(1, Ordering::Relaxed);
        let path = directory.join(format!("{SCRATCH_PREFIX}{}-{sequence}.{SCRATCH_EXTENSION}", std::process::id()));
        // The guard exists before the data is written, so a half-written file is also removed.
        let scratch = Self { path };
        write_wav(&scratch.path, samples)?;
        Ok(scratch)
    }
}

impl Drop for ScratchWav {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.path);
    }
}

fn write_wav(path: &Path, samples: &[i16]) -> Result<(), SpeechError> {
    let spec = hound::WavSpec { channels: 1, sample_rate: STT_SAMPLE_RATE, bits_per_sample: 16, sample_format: hound::SampleFormat::Int };
    let mut writer = hound::WavWriter::create(path, spec).map_err(audio_error)?;
    for sample in samples {
        writer.write_sample(*sample).map_err(audio_error)?;
    }
    writer.finalize().map_err(audio_error)
}

/// Remove scratch WAVs left behind by an earlier crash or power cut. Call once at startup.
pub fn purge_stale_scratch(directory: &Path) {
    let Ok(entries) = fs::read_dir(directory) else { return };
    for entry in entries.flatten() {
        if entry.file_name().to_string_lossy().starts_with(SCRATCH_PREFIX) {
            let _ = fs::remove_file(entry.path());
        }
    }
}

/// Speech to text through the whisper.cpp `whisper-cli` executable.
pub struct WhisperTranscriber {
    executable: PathBuf,
    model: PathBuf,
    scratch_directory: PathBuf,
    timeout: Duration,
}

impl WhisperTranscriber {
    pub fn new(executable: &Path, model: &Path, scratch_directory: &Path) -> Self {
        Self {
            executable: executable.to_path_buf(),
            model: model.to_path_buf(),
            scratch_directory: scratch_directory.to_path_buf(),
            timeout: WHISPER_TIMEOUT,
        }
    }

    pub fn with_timeout(mut self, timeout: Duration) -> Self {
        self.timeout = timeout;
        self
    }

    /// `samples` are 16 kHz mono. `language` is a whisper code ("en", "hi") or "auto".
    /// Returns None when nothing intelligible was said.
    pub fn transcribe(&self, samples: &[i16], language: &str) -> Result<Option<String>, SpeechError> {
        let wav = ScratchWav::create(&self.scratch_directory, samples)?;
        let arguments = vec![
            "-m".to_string(),
            self.model.to_string_lossy().into_owned(),
            "-f".to_string(),
            wav.path.to_string_lossy().into_owned(),
            "-l".to_string(),
            language.to_string(),
            "-nt".to_string(),
            "-np".to_string(),
        ];
        let output = run_sidecar(&self.executable, &arguments, &[], self.timeout);
        drop(wav); // delete the audio before anything else happens, on success and on error alike
        Ok(clean_transcript(&String::from_utf8_lossy(&output?)))
    }
}

fn clean_transcript(raw: &str) -> Option<String> {
    let text = raw.split_whitespace().collect::<Vec<_>>().join(" ");
    let is_noise_marker = text.starts_with(NOISE_OPENERS) && text.ends_with(NOISE_CLOSERS);
    (!text.is_empty() && !is_noise_marker).then_some(text)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn transcripts_are_trimmed_and_noise_markers_dropped() {
        assert_eq!(clean_transcript("  hello \n world\n"), Some("hello world".to_string()));
        assert_eq!(clean_transcript(" [BLANK_AUDIO]\n"), None);
        assert_eq!(clean_transcript("(music)"), None);
        assert_eq!(clean_transcript("\n"), None);
    }
}
