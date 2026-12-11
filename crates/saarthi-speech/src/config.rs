use crate::error::SpeechError;
use saarthi_contracts::Lang;
use saarthi_store::safe_join;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

/// Name of the voice pack's manifest inside its `files/` folder.
pub const VOICE_MANIFEST_FILE: &str = "voice-manifest.json";
/// A sentence is a few seconds of audio; anything slower than this means a stuck sidecar.
pub const PIPER_TIMEOUT: Duration = Duration::from_secs(20);
/// Covers the longest recording on the slowest supported laptop.
pub const WHISPER_TIMEOUT: Duration = Duration::from_secs(30);
/// Push-to-talk is for short requests; recording stops capturing after this.
pub const MAX_RECORDING_SECONDS: u32 = 15;
/// whisper.cpp only accepts 16 kHz mono input.
pub const STT_SAMPLE_RATE: u32 = 16_000;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TtsVoice {
    /// Pack-relative path of the Piper `.onnx` model.
    pub model: String,
    /// Pack-relative path of its `.onnx.json` config.
    pub config: String,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct TtsVoices {
    pub en: Option<TtsVoice>,
    pub hi: Option<TtsVoice>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SttModel {
    /// Pack-relative path of the whisper.cpp ggml model.
    pub model: String,
    pub languages: Vec<Lang>,
}

/// `files/voice-manifest.json` of the "saarthi-voice" pack.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct VoiceManifest {
    #[serde(default)]
    pub tts: TtsVoices,
    #[serde(default)]
    pub stt: Option<SttModel>,
}

impl VoiceManifest {
    pub fn voice(&self, lang: Lang) -> Option<&TtsVoice> {
        match lang {
            Lang::En => self.tts.en.as_ref(),
            // Hinglish is converted to Devanagari before it reaches the voice.
            Lang::Hi | Lang::Hinglish => self.tts.hi.as_ref(),
        }
    }
}

/// What the UI is told: which languages can be spoken and whether the learner can talk.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Availability {
    pub tts_languages: Vec<Lang>,
    pub stt_available: bool,
}

/// Where the sidecars and the installed voice pack are. A missing piece only turns the matching
/// feature off; it is never an error.
#[derive(Debug, Clone)]
pub struct SpeechConfig {
    pub piper_exe: PathBuf,
    pub whisper_exe: PathBuf,
    /// The active voice pack's files folder, or None while no voice pack is installed.
    pub voice_dir: Option<PathBuf>,
}

impl SpeechConfig {
    pub fn manifest(&self) -> Option<VoiceManifest> {
        let bytes = fs::read(self.voice_dir.as_ref()?.join(VOICE_MANIFEST_FILE)).ok()?;
        serde_json::from_slice(&bytes).ok()
    }

    pub fn availability(&self) -> Availability {
        let (Some(voice_dir), Some(manifest)) = (self.voice_dir.as_deref(), self.manifest()) else {
            return Availability::default();
        };
        let tts_languages = if self.piper_exe.is_file() {
            [Lang::En, Lang::Hi].into_iter().filter(|lang| manifest.voice(*lang).is_some_and(|voice| voice_files_exist(voice_dir, voice))).collect()
        } else {
            Vec::new()
        };
        let stt_available = self.whisper_exe.is_file() && manifest.stt.as_ref().is_some_and(|stt| file_exists(voice_dir, &stt.model));
        Availability { tts_languages, stt_available }
    }

    /// Absolute model and config paths for `lang`, checked to stay inside the voice pack.
    pub fn tts_paths(&self, lang: Lang) -> Result<(PathBuf, PathBuf), SpeechError> {
        let unavailable = || SpeechError::Unavailable(format!("no voice for {lang:?}"));
        let voice_dir = self.voice_dir.as_deref().ok_or_else(unavailable)?;
        let manifest = self.manifest().ok_or_else(unavailable)?;
        let voice = manifest.voice(lang).ok_or_else(unavailable)?;
        let invalid = |error: saarthi_contracts::StoreError| SpeechError::Invalid(error.to_string());
        Ok((safe_join(voice_dir, &voice.model).map_err(invalid)?, safe_join(voice_dir, &voice.config).map_err(invalid)?))
    }

    /// Absolute STT model path and the whisper language flag for `lang`: the learner's language
    /// when the model supports it, otherwise "auto" so whisper detects it.
    pub fn stt_paths(&self, lang: Lang) -> Result<(PathBuf, &'static str), SpeechError> {
        let unavailable = || SpeechError::Unavailable("no speech recognition model".to_string());
        let voice_dir = self.voice_dir.as_deref().ok_or_else(unavailable)?;
        let manifest = self.manifest().ok_or_else(unavailable)?;
        let stt = manifest.stt.ok_or_else(unavailable)?;
        let model = safe_join(voice_dir, &stt.model).map_err(|error| SpeechError::Invalid(error.to_string()))?;
        let flag = if stt.languages.contains(&lang) { language_flag(lang) } else { AUTO_LANGUAGE_FLAG };
        Ok((model, flag))
    }
}

/// whisper.cpp's value for "detect the language yourself".
const AUTO_LANGUAGE_FLAG: &str = "auto";

fn language_flag(lang: Lang) -> &'static str {
    match lang {
        Lang::En => "en",
        // Spoken Hinglish is Hindi speech.
        Lang::Hi | Lang::Hinglish => "hi",
    }
}

fn file_exists(base: &Path, relative: &str) -> bool {
    safe_join(base, relative).is_ok_and(|path| path.is_file())
}

fn voice_files_exist(base: &Path, voice: &TtsVoice) -> bool {
    file_exists(base, &voice.model) && file_exists(base, &voice.config)
}
