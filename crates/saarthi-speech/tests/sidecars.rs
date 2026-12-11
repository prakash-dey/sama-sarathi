//! Sidecar behaviour against fake executables. Unix only (the fakes are shell scripts); the
//! Windows build is compile-checked and covered by the on-device benchmark in docs/SPEECH.md.
#![cfg(unix)]

use saarthi_contracts::Lang;
use saarthi_speech::{PiperSynthesizer, SpeechConfig, SpeechError, WhisperTranscriber};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

const FIXTURES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures");
const SHORT_TIMEOUT: Duration = Duration::from_millis(300);
const SILENCE: [i16; 1600] = [0; 1600];

/// Copy a fixture into `directory` so what it records lands in the temp dir, not the repo.
fn install(directory: &Path, name: &str) -> PathBuf {
    let target = directory.join(name);
    fs::copy(Path::new(FIXTURES).join(name), &target).expect("copy fixture");
    target
}

fn files_in(directory: &Path) -> Vec<String> {
    let mut names: Vec<String> =
        fs::read_dir(directory).expect("read dir").filter_map(|entry| entry.ok()?.file_name().into_string().ok()).collect();
    names.sort();
    names
}

struct Setup {
    directory: tempfile::TempDir,
    scratch: PathBuf,
}

fn setup() -> Setup {
    let directory = tempfile::tempdir().expect("tempdir");
    let scratch = directory.path().join("scratch");
    Setup { directory, scratch }
}

fn piper_files(directory: &Path) -> (PathBuf, PathBuf) {
    let model = directory.join("voice.onnx");
    let config = directory.join("voice.onnx.json");
    fs::write(&model, b"model").expect("model");
    fs::write(&config, br#"{"audio":{"sample_rate":22050}}"#).expect("config");
    (model, config)
}

#[test]
fn piper_returns_samples_at_the_models_rate_and_scales_length_by_the_inverse_rate() {
    let setup = setup();
    let piper = install(setup.directory.path(), "fake-piper.sh");
    let (model, config) = piper_files(setup.directory.path());
    let pcm = PiperSynthesizer::new(&piper, &model, &config).synthesize("hello\nthere", 2.0).expect("synthesize");
    assert_eq!(pcm.sample_rate, 22_050);
    assert_eq!(pcm.samples.len(), 2205);
    assert!(pcm.samples.iter().any(|sample| sample.abs() > 7000), "a sine, not silence");
    let arguments = fs::read_to_string(setup.directory.path().join("fake-piper.sh.args")).expect("args");
    assert!(arguments.contains("--output_raw"));
    assert!(arguments.contains("--length_scale 0.500"), "{arguments}");
    let spoken = fs::read_to_string(setup.directory.path().join("fake-piper.sh.stdin")).expect("stdin");
    assert_eq!(spoken, "hello there\n", "one line per utterance");
}

#[test]
fn piper_that_fails_or_hangs_is_an_error_and_a_hang_is_killed() {
    let setup = setup();
    let (model, config) = piper_files(setup.directory.path());
    let failing = install(setup.directory.path(), "fake-sidecar-fail.sh");
    assert!(matches!(PiperSynthesizer::new(&failing, &model, &config).synthesize("hi", 1.0), Err(SpeechError::Sidecar(_))));

    let hanging = install(setup.directory.path(), "fake-sidecar-hang.sh");
    let started = Instant::now();
    let result = PiperSynthesizer::new(&hanging, &model, &config).with_timeout(SHORT_TIMEOUT).synthesize("hi", 1.0);
    assert_eq!(result, Err(SpeechError::Timeout));
    assert!(started.elapsed() < Duration::from_secs(5), "returned at the deadline, not when the child ended");
    let pid = fs::read_to_string(setup.directory.path().join("fake-sidecar-hang.sh.pid")).expect("pid");
    assert!(!Path::new(&format!("/proc/{}", pid.trim())).exists(), "the child was killed");
}

#[test]
fn whisper_returns_the_transcript_and_deletes_the_wav() {
    let setup = setup();
    let whisper = install(setup.directory.path(), "fake-whisper.sh");
    let transcriber = WhisperTranscriber::new(&whisper, Path::new("model.bin"), &setup.scratch);
    let text = transcriber.transcribe(&SILENCE, "hi").expect("transcribe");
    assert_eq!(text.as_deref(), Some("namaste saarthi"));
    let wav = fs::read_to_string(setup.directory.path().join("fake-whisper.sh.wav")).expect("wav path");
    assert!(wav.trim().starts_with(setup.scratch.to_str().expect("utf8")), "private scratch directory");
    assert_eq!(fs::read_to_string(setup.directory.path().join("fake-whisper.sh.lang")).expect("lang").trim(), "hi");
    assert!(files_in(&setup.scratch).is_empty(), "no audio left behind");
}

#[test]
fn whisper_deletes_the_wav_when_the_sidecar_fails_or_times_out() {
    let setup = setup();
    let failing = install(setup.directory.path(), "fake-sidecar-fail.sh");
    let result = WhisperTranscriber::new(&failing, Path::new("model.bin"), &setup.scratch).transcribe(&SILENCE, "en");
    assert!(matches!(result, Err(SpeechError::Sidecar(_))));
    assert!(files_in(&setup.scratch).is_empty());

    let hanging = install(setup.directory.path(), "fake-sidecar-hang.sh");
    let result = WhisperTranscriber::new(&hanging, Path::new("model.bin"), &setup.scratch).with_timeout(SHORT_TIMEOUT).transcribe(&SILENCE, "en");
    assert_eq!(result, Err(SpeechError::Timeout));
    assert!(files_in(&setup.scratch).is_empty());
}

#[test]
fn whisper_deletes_the_wav_when_the_executable_is_missing() {
    let setup = setup();
    let result = WhisperTranscriber::new(Path::new("/no/such/whisper"), Path::new("model.bin"), &setup.scratch).transcribe(&SILENCE, "en");
    assert!(result.is_err());
    assert!(files_in(&setup.scratch).is_empty());
}

#[test]
fn silence_gives_no_transcript() {
    let setup = setup();
    let whisper = install(setup.directory.path(), "fake-whisper-silence.sh");
    let text = WhisperTranscriber::new(&whisper, Path::new("model.bin"), &setup.scratch).transcribe(&SILENCE, "en").expect("ok");
    assert_eq!(text, None);
}

fn write_voice_pack(directory: &Path, manifest: &str) {
    fs::create_dir_all(directory).expect("voice dir");
    fs::write(directory.join("voice-manifest.json"), manifest).expect("manifest");
    for file in ["tts/en.onnx", "tts/en.onnx.json", "stt/ggml-base.bin"] {
        let path = directory.join(file);
        fs::create_dir_all(path.parent().expect("parent")).expect("dirs");
        fs::write(path, b"x").expect("file");
    }
}

const MANIFEST: &str = r#"{
  "tts": { "en": { "model": "tts/en.onnx", "config": "tts/en.onnx.json" }, "hi": { "model": "tts/hi.onnx", "config": "tts/hi.onnx.json" } },
  "stt": { "model": "stt/ggml-base.bin", "languages": ["en"] }
}"#;

#[test]
fn availability_lists_only_languages_whose_files_and_sidecars_exist() {
    let setup = setup();
    let voice = setup.directory.path().join("voice");
    write_voice_pack(&voice, MANIFEST);
    let piper = install(setup.directory.path(), "fake-piper.sh");
    let whisper = install(setup.directory.path(), "fake-whisper.sh");
    let config = SpeechConfig { piper_exe: piper, whisper_exe: whisper, voice_dir: Some(voice) };
    let availability = config.availability();
    assert_eq!(availability.tts_languages, vec![Lang::En], "hi model file is missing from the pack");
    assert!(availability.stt_available);
    assert_eq!(config.stt_paths(Lang::En).expect("paths").1, "en");
    assert_eq!(config.stt_paths(Lang::Hi).expect("paths").1, "auto", "unsupported language falls back to auto-detect");
}

#[test]
fn everything_is_unavailable_when_executables_or_the_pack_are_missing() {
    let setup = setup();
    let voice = setup.directory.path().join("voice");
    write_voice_pack(&voice, MANIFEST);
    let missing = PathBuf::from("/no/such/exe");
    let without_sidecars = SpeechConfig { piper_exe: missing.clone(), whisper_exe: missing.clone(), voice_dir: Some(voice) };
    assert!(without_sidecars.availability().tts_languages.is_empty());
    assert!(!without_sidecars.availability().stt_available);
    let without_pack = SpeechConfig { piper_exe: missing.clone(), whisper_exe: missing, voice_dir: None };
    assert!(!without_pack.availability().stt_available);
    assert!(matches!(without_pack.tts_paths(Lang::En), Err(SpeechError::Unavailable(_))));
}

#[test]
fn a_manifest_path_that_escapes_the_pack_is_rejected() {
    let setup = setup();
    let voice = setup.directory.path().join("voice");
    write_voice_pack(&voice, r#"{"tts":{"en":{"model":"../evil.onnx","config":"tts/en.onnx.json"}}}"#);
    let config = SpeechConfig { piper_exe: PathBuf::from("x"), whisper_exe: PathBuf::from("x"), voice_dir: Some(voice) };
    assert!(matches!(config.tts_paths(Lang::En), Err(SpeechError::Invalid(_))));
    assert!(config.availability().tts_languages.is_empty());
}
