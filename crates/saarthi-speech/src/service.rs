use crate::audio::{Pcm, Player, Recorder};
use crate::clips::{load_clip, resolve_clip};
use crate::config::{Availability, SpeechConfig};
use crate::error::SpeechError;
use crate::piper::PiperSynthesizer;
use crate::whisper::{purge_stale_scratch, WhisperTranscriber};
use saarthi_contracts::Lang;
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;

/// Looks up a folder at call time, because a pack update can change which folder is active.
pub type DirectoryProvider = Arc<dyn Fn() -> Option<PathBuf> + Send + Sync>;

/// Mirror of `Transcript` in packages/core/src/types.ts.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Transcript {
    pub text: String,
    pub lang: Lang,
}

/// Everything the shell needs: speak (clip first, then Piper), push-to-talk, status.
pub struct SpeechService {
    piper_exe: PathBuf,
    whisper_exe: PathBuf,
    scratch_directory: PathBuf,
    voice_directory: DirectoryProvider,
    content_directory: DirectoryProvider,
    player: Player,
    recorder: Recorder,
    /// Bumped by every speak/stop so an older request that finishes synthesising late stays silent.
    generation: AtomicU64,
    /// Language of the recording in progress.
    listening_lang: std::sync::Mutex<Option<Lang>>,
}

impl SpeechService {
    pub fn new(
        piper_exe: PathBuf,
        whisper_exe: PathBuf,
        scratch_directory: PathBuf,
        voice_directory: DirectoryProvider,
        content_directory: DirectoryProvider,
    ) -> Self {
        purge_stale_scratch(&scratch_directory);
        Self {
            piper_exe,
            whisper_exe,
            scratch_directory,
            voice_directory,
            content_directory,
            player: Player::default(),
            recorder: Recorder::default(),
            generation: AtomicU64::new(0),
            listening_lang: std::sync::Mutex::new(None),
        }
    }

    fn config(&self) -> SpeechConfig {
        SpeechConfig { piper_exe: self.piper_exe.clone(), whisper_exe: self.whisper_exe.clone(), voice_dir: (self.voice_directory)() }
    }

    pub fn availability(&self) -> Availability {
        self.config().availability()
    }

    /// Plays the clip when there is one, else synthesises `text`. Blocks until the audio ended or
    /// was replaced/stopped; run it off the UI thread. A newer `speak` or `stop` ends this one.
    pub fn speak(&self, text: &str, lang: Lang, rate: f32, clip_id: Option<&str>) -> Result<(), SpeechError> {
        let ticket = self.generation.fetch_add(1, Ordering::SeqCst) + 1;
        self.player.stop();
        let pcm = match self.recorded_clip(clip_id) {
            Some(pcm) => pcm,
            None => self.synthesize(text, lang, rate)?,
        };
        if self.generation.load(Ordering::SeqCst) != ticket {
            return Ok(());
        }
        self.player.play(&pcm)?.wait();
        Ok(())
    }

    pub fn stop(&self) {
        self.generation.fetch_add(1, Ordering::SeqCst);
        self.player.stop();
    }

    pub fn listen_start(&self, lang: Lang) -> Result<(), SpeechError> {
        if !self.availability().stt_available {
            return Err(SpeechError::Unavailable("speech recognition".to_string()));
        }
        // The learner is talking: stop Saarthi so the microphone does not hear it.
        self.stop();
        self.recorder.start()?;
        *self.listening_lang.lock().unwrap_or_else(std::sync::PoisonError::into_inner) = Some(lang);
        Ok(())
    }

    /// Ends the recording and transcribes it. The audio is dropped (and its temporary WAV deleted)
    /// before this returns.
    pub fn listen_stop(&self) -> Result<Option<Transcript>, SpeechError> {
        let lang = self.listening_lang.lock().unwrap_or_else(std::sync::PoisonError::into_inner).take();
        let (Some(samples), Some(lang)) = (self.recorder.stop(), lang) else {
            return Ok(None);
        };
        let config = self.config();
        let (model, language_flag) = config.stt_paths(lang)?;
        let transcriber = WhisperTranscriber::new(&self.whisper_exe, &model, &self.scratch_directory);
        Ok(transcriber.transcribe(&samples, language_flag)?.map(|text| Transcript { text, lang }))
    }

    pub fn listen_level(&self) -> f32 {
        self.recorder.level()
    }

    fn recorded_clip(&self, clip_id: Option<&str>) -> Option<Pcm> {
        let content_directory = (self.content_directory)()?;
        let path = resolve_clip(&content_directory, clip_id?).ok()?;
        load_existing(&path)
    }

    fn synthesize(&self, text: &str, lang: Lang, rate: f32) -> Result<Pcm, SpeechError> {
        let (model, config) = self.config().tts_paths(lang)?;
        PiperSynthesizer::new(&self.piper_exe, &model, &config).synthesize(text, rate)
    }
}

/// A missing or unreadable clip is not an error: the line is then spoken by Piper.
fn load_existing(path: &Path) -> Option<Pcm> {
    path.is_file().then(|| load_clip(path).ok()).flatten()
}
