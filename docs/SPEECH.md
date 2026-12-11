# Speech (M4, work order WO-16)

Saarthi talks and listens **on the device**. Nothing is sent anywhere: no cloud TTS/STT, no
browser Web Speech *recognition* (it streams audio to a server and is never used).

## Architecture

```
React UI ── SpeechOutput / SpeechInput (packages/core types)
   │  NativeSpeechOutput  → Piper voice or recorded clip, else on-device browser voice, else silent
   │  NativeSpeechInput   → push-to-talk; unavailable in the browser build
   ▼  Tauri commands: speech_status / speech_speak / speech_stop / speech_listen_start /
   ▼                  speech_listen_stop / speech_listen_level   (+ voice_packs_* store commands)
crates/saarthi-speech (Rust)
   SpeechService ── PiperSynthesizer   spawns `piper --model --config --output_raw --length_scale`
                 ── WhisperTranscriber spawns `whisper-cli -m model -f tmp.wav -l <lang> -nt -np`
                 ── Recorder / Player  cpal (WASAPI on Windows, ALSA on Linux), 16 kHz mono capture, 15 s cap
                 ── clips             <active content pack>/audio/<clipId>.wav (path via safe_join)
```

- Sidecars are separate processes with a timeout (`PIPER_TIMEOUT` 20 s, `WHISPER_TIMEOUT` 30 s); a
  hung child is killed. stderr is discarded (it can echo the spoken text).
- Speaking: `speech_speak(text, lang, rate, clipId?)` plays the clip if the content pack has one,
  otherwise synthesises. It resolves when the line ended; a newer `speak`/`stop` ends the older one.
  Rate is sent to Piper as `--length_scale = 1/rate`.
- Listening language: the learner's language is passed to whisper (`-l en|hi`). If the voice pack's
  `stt.languages` does not list it, `-l auto` is used. Hinglish is decoded by the multilingual model
  under the learner's language; a smarter "auto when Hinglish" switch waits for Phase 0 numbers.
- Everything is optional: a missing sidecar, voice pack or microphone only turns that feature off
  (`speech_status` reports it, the talk button hides, voices fall back, captions always show).
- Recorded clips: 16-bit PCM or float WAV only for now (no ogg decoder is bundled).

## Sidecar executables (not downloaded by the build)

Place them in `apps/desktop/src-tauri/binaries/` named with the target triple (Tauri `externalBin`
rule), e.g. for Windows 64-bit:

```
binaries/piper-x86_64-pc-windows-msvc.exe
binaries/whisper-cli-x86_64-pc-windows-msvc.exe
binaries/piper-support/            piper's DLLs and espeak-ng-data/ (from the same release)
```

- **Piper**: take the `piper_windows_amd64.zip` release of rhasspy/piper; copy `piper.exe` as above and the
  rest of the folder (DLLs, `espeak-ng-data`) into `binaries/piper-support/`.
- **whisper.cpp**: build with CMake (`cmake -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build -j --config Release`),
  copy `build/bin/Release/whisper-cli.exe` (static build recommended: `-DBUILD_SHARED_LIBS=OFF`).

They are bundled only when the extra config is passed, so CI and dev builds do not need them:

    pnpm --filter @saarthi/desktop tauri build --config src-tauri/tauri.speech.conf.json

Tauri puts them beside `saarthi-desktop.exe` without the triple suffix; the shell looks there. For
development and benchmarks set `SAARTHI_PIPER` / `SAARTHI_WHISPER` to the executables' full paths.
The `resources` mapping in `tauri.speech.conf.json` (support files next to the exe) was written from the
Tauri docs and has NOT been run on Windows: verify `piper.exe` finds its DLLs/espeak data after install.

## Voice pack ("saarthi-voice")

A signed content-like pack with its own id, installed into its own store (`<app data>/voice-packs`,
second `FsPackStore`), so models do not touch content versions or rollback. `files/` layout:

```
voice-manifest.json
tts/en.onnx  tts/en.onnx.json  tts/hi.onnx  tts/hi.onnx.json
stt/ggml-base.bin
```
```json
{
  "tts": { "en": { "model": "tts/en.onnx", "config": "tts/en.onnx.json" },
           "hi": { "model": "tts/hi.onnx", "config": "tts/hi.onnx.json" } },
  "stt": { "model": "stt/ggml-base.bin", "languages": ["en", "hi"] }
}
```

Build and verify (see docs/UPDATES.md for keys):

    node scripts/pack.mjs build --kind content --id saarthi-voice --version 1.0.0 --min-app 0.1.0 \
      --in voice-pack-src --include voice-manifest.json,tts,stt --key keys/prod.key --out dist/packs
    node scripts/pack.mjs verify dist/packs/saarthi-voice-1.0.0 --pub keys/prod.pub

Wiring status: `runtime.voicePackStore` (`TauriPackStore.forVoicePacks()`) is the store; speech reads the
installed pack at call time. **Not done here (update coder): `UpdateManager` picks one "best" pack per
kind regardless of id and installs into one store.** It must select the best pack per pack id and install
`saarthi-voice` into `runtime.voicePackStore` (everything else into `packStore`). Until then the pack can be
installed by copying it to `<app data>/voice-packs/content/<version>/` and writing `state.json`, or tested
with `SAARTHI_*` paths plus a hand-made folder.

## Using the talk button from a screen (F3)

`TalkButton` is in the Saarthi panel (hold the round mic button, or hold Space while it is focused).
On release the transcript goes to the **newest registered handler**:

```tsx
import { useTranscriptHandler } from "../services/speech-hooks";
useTranscriptHandler((transcript) => answerOrMatch(transcript.text)); // Transcript = { text, lang }
```

Home uses it to match tasks (same path as typing). Quiz/Player: register the same way to treat speech as
an answer; the handler is released when the screen unmounts. If no screen handles it, nothing happens.
Lower level API on the app context: `registerTranscriptHandler(handler) => unregister`, `deliverTranscript(t)`.

## Windows microphone permission

Windows 11 > Settings > Privacy & security > Microphone: **Microphone access** on and **Let desktop apps
access your microphone** on. Centre facilitators must allow this once per PC (a shared Windows account is
fine). If blocked, `speech_listen_start` fails, the learner is told "I could not listen just now" and typing
still works.

## Privacy guarantees and how they are tested

| Guarantee | Mechanism | Test |
|---|---|---|
| Audio never leaves the device | no network code in the speech crate or TS; sidecars are local executables; Web Speech recognition unused | `pnpm check:offline` (no-network guard) |
| Voice is deleted right after transcription | `ScratchWav` guard (Drop) deletes the 16 kHz WAV on success, sidecar error, timeout, missing exe; stale files purged at startup | `crates/saarthi-speech/tests/sidecars.rs` (fake whisper) |
| No recordings kept | audio only in memory + that one temp file in `<app data>/speech-tmp`; nothing is stored in the learner DB (memory stores text only) | same tests; transcript text is not stored by speech code |
| Hung sidecar cannot freeze the app | timeout + kill | `piper_that_fails_or_hangs...`, whisper timeout test |
| Pack paths cannot escape | `safe_join` on manifest paths and clip ids | `a_manifest_path_that_escapes...`, `clip_ids_cannot_escape...` |

Real microphone, speakers and the real sidecars are NOT exercised in CI (no audio hardware, no models).

## Phase 0 benchmark (target: end of speech to reply <= 3 s at p90, 4 GB laptop)

1. Install the app with the sidecars and a voice pack on the target laptop (4 GB, no GPU). Close other apps.
2. Use fixed test lines: 20 Hindi, 20 English, 20 Hinglish questions ("folder kaise banaye", ...), spoken at normal pace.
3. Measure with `SAARTHI_*` set and the app started with `RUST_LOG=info`: for each utterance time (a) release of the
   button to transcript shown (whisper), (b) reply text to first audio (Piper), (c) peak RAM in Task Manager.
   Stopwatch is acceptable for (a)+(b) summed: release of the button to start of Saarthi's spoken reply, 20 runs per language.
4. Compare models: whisper `tiny`/`base`/`small` (ggml, q5 variants), Piper `low`/`medium` voices. Keep the
   smallest combination whose p90 <= 3 s and word error rate on the 60 lines is acceptable.
5. Record results:

| Laptop (CPU/RAM) | STT model | TTS voice | STT p50 / p90 (s) | TTS p50 / p90 (s) | Total p90 (s) | Peak RAM | WER en / hi / hinglish |
|---|---|---|---|---|---|---|---|
| _to be measured_ | | | | | | | |
