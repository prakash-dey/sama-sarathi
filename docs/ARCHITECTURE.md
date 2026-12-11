# Saarthi architecture (v1)

Source of truth for scope: the *Saarthi – Product Requirements Document* (Claude Doc).
This file is owned by the architect/reviewer. Coders follow it; changes go through review.

## Shape

```
apps/desktop            React + Vite UI. Later wrapped by Tauri (src-tauri/) for the real app.
  └─ uses
packages/core           Pure TS: contracts (types.ts), scenario engine, task-guide engine,
                        task matcher, memory/skills logic, i18n helpers. No DOM, no Node, no I/O.
                        Engines take language data as parameters (GuideLexicon, MatcherLexicon).
packages/platform       SystemAdapter implementations. v1: `MockAdapter` (dev + tests).
                        Windows 11 adapter later lives in Rust (Tauri commands) behind the same
                        TS interface (`TauriAdapter`), using UI Automation + ReadDirectoryChangesW.
packages/updates        Signed update packs (content + app): verify, select, stage, commit, rollback.
packages/content        Data, not code: scenarios/*.json, tasks/*.json, lexicon/*.json (guide + matcher
                        language data), JSON Schemas, validator CLI.
scripts/                Repo-wide checks (e.g. no-network guard).
```

Dependency rule: `apps → platform → core`, `apps → content`, `content → core (types only)`.
`core` depends on nothing.

## Key design decisions (from the PRD)

1. **Engines are pure reducers.** `step(state, event) -> { state, effects }`. The UI/driver performs
   effects (speak, point, run a check). This makes check-accuracy and flow testable without a desktop.
2. **Platform adapter is the only OS-specific code.** Content references apps (`file-explorer`),
   known folders (`documents`) and UI targets by role + visible label — never paths or coordinates.
3. **Content is data.** Scenarios and tasks are JSON validated against schemas in CI; the content team
   edits them without a developer. Every learner-facing string is `{ en, hi }`.
4. **Offline and private by construction.** No `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`
   or `navigator.sendBeacon` anywhere in shipped source; `scripts/check-no-network.mjs` fails CI.
   Memory stores names/places only, never contents, typed text, screenshots or audio.
5. **Scripted first, AI second.** Fixed lines are pre-recorded audio (`AudioRef`) with TTS fallback.
   The task matcher is keyword/alias based in v1; the local LLM (llama.cpp) slots in behind the same
   `matchTask` signature after the Phase 0 benchmark.

## Updates (PRD F21)

One signed **pack** format carries content updates and app updates (`packages/core/src/update-types.ts`).

- A pack is a plain folder (`manifest.json`, `manifest.sig`, `files/…`) so it can be copied to a USB drive.
- `manifest.sig` is an Ed25519 signature over the manifest bytes; the app pins trusted public keys
  (several allowed, for key rotation). Every file is checked against its SHA-256 and size in the manifest.
- Sources: **USB** (a mounted folder) and **online** (download done shell-side in Rust, only when the
  facilitator turns on online updates). The TS side never makes network calls.
- Install is staged then committed atomically, with one-step rollback for content. App packs are verified
  in TS and handed to the shell, which runs the installer on the next restart.
- Versions must go up (no downgrade, except explicit rollback) and respect `minAppVersion`.
- `scripts/pack.mjs` generates keys, builds and signs packs. Private keys live outside the repo.

## M3: desktop shell (Tauri 2) and native side

```
crates/saarthi-contracts   Rust mirror of the TS contracts (serde, same JSON). Shared fixtures prove both
                           sides agree. Owned by the reviewer.
crates/saarthi-store       Learner store: SQLite (WAL, synchronous=FULL) with every profile/memory JSON
                           encrypted by AES-256-GCM. The data key is random per install, protected by
                           Windows DPAPI (user scope); 0600 key file elsewhere (dev only).
                           Also FsPackStore (atomic staged install via directory rename) and UsbSource.
crates/saarthi-system      SystemWatcher implementations. Portable part: known folders + file-system
                           watching (notify) and the created/renamed/deleted/exists bookkeeping.
                           windows11: UI Automation for appActive/uiVisible/locate; Shell COM
                           (IShellWindows/IFolderView) for folderShowing/selected; settings readers.
                           linux: file checks work, UI checks answer "unknown" (AT-SPI later).
apps/desktop/src-tauri     Tauri shell: IPC commands, "system-event" forwarding, pointer overlay window
                           (transparent, always on top, click-through), compact companion mode while
                           guiding real tasks, strict CSP, no network capability in the webview.
apps/desktop/src/native    TS side: TauriAdapter (SystemAdapter), TauriLearnerStore, TauriPackStore,
                           UsbUpdateSource; chosen at runtime when running inside Tauri.
```

Rules: absolute paths never cross IPC (only known-folder ids and item names). The webview gets only the
commands it needs (Tauri capabilities). Windows code is compile-checked in CI with
`cargo check --target x86_64-pc-windows-gnu` and must be tested on real Windows 11 laptops.

## M5: facilitator side

`apps/desktop/src/facilitator/` holds set-up (password, centre name, language, speaker/mic check), the facilitator view
(learner table, per-learner detail, stuck points, consent, delete, settings, export, updates). Pure logic (anonymised
export, learner overview, stuck points) is in `packages/core/src/facilitator/`. Centre settings use `SettingsStore`
(localStorage in the browser, sealed SQLite table in the shell). The app reads learning content from a `ContentBundle`
in the app context (`content-bundle.ts`, `native/content-source.ts`) so installed content packs take effect.

## Speech and Hinglish

Learner text is spoken by `SpeechOutputSpeaker` (Piper in the shell, on-device browser voices as fallback) and
heard by whisper.cpp push-to-talk. Hinglish (`Lang = "hinglish"`, Latin script) has no voice of its own:

- **Conversion happens in TypeScript, in one place:** `speakLines` in `apps/desktop/src/app-context.tsx`. When the
  learner's language is `hinglish` it runs `hinglishForSpeech(text, content.hinglishSpeechLexicon)` (pure, in
  `@saarthi/core` `i18n.ts`) and calls the speaker with lang `"hi"`, so the Hindi voice reads Devanagari. The
  speakers and the Rust side never receive a converted-or-not ambiguity (the Rust side also maps `Hinglish` to the
  Hindi voice, as a safety net).
- **The word list is data:** `packages/content/lexicon/hinglish-speech.json` (`words`: Latin word to Devanagari;
  `keepAsEnglish`: left in Latin, e.g. OTP, UPI). It is part of the `ContentBundle`, so a content pack can ship
  `lexicon/hinglish-speech.json` to update it. A content test fails if shipped Hinglish text uses a word that is in neither list.
- **Listening:** the shell is told the learner's language and maps Hinglish to whisper `hi`. Answers by voice match
  the Hinglish label, the Hindi label and option numbers (`matchSpokenOption`).

## Milestones

| # | Milestone | Status |
|---|-----------|--------|
| M1 | Walking skeleton: contracts, scenario engine, task-guide engine, mock adapter, sample content, UI shell (profiles, home, scenarios, player, task helper, memory page), e2e | done |
| M2 | All 17 scenarios as content; simulated apps (mail, browser, chat, UPI, files, AI chat); quizzes | done (Hindi text is a draft awaiting native review) |
| M3 | Tauri shell + encrypted SQLite store + Windows 11 adapter (Rust) + overlay pointer | done in code; Windows field test pending |
| M4 | Speech: Piper TTS, whisper.cpp STT, push-to-talk (sidecars + voice pack); local LLM after Phase 0 | done in code (Piper/whisper sidecars, voice pack updates); needs voice-pack binaries and a Windows field test; local LLM and wake word deferred |
| M1u | Update system: pack format, verification, update manager, pack CLI | done |
| M5 | Facilitator view, export, demo mode, installer, update screen, runtime content packs | done in code; CI workflow untested on GitHub; production signing key and licence undecided |
