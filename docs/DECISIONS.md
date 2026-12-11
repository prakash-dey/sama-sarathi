# Decisions and open questions log

Judgment calls made while the product owner was unavailable. Each can be revisited.

| Date | Decision | Why | Revisit? |
|------|----------|-----|----------|
| 2026-12-10 | Monorepo: pnpm workspaces, TypeScript, React + Vite UI; Tauri shell added in M3 | PRD prefers Tauri (memory on 4 GB laptops) and reusing the web prototype | Phase 0 benchmark |
| 2026-12-10 | Engines are pure reducers in `@saarthi/core` | Testable check accuracy (PRD ≥98%) without a desktop | — |
| 2026-12-10 | Task matching in v1 = alias/keyword matcher; LLM later behind same function | PRD "scripted first, AI second"; Phase 0 gates the LLM | After Phase 0 |
| 2026-12-10 | Sample scenario content is drafted by engineering as placeholders; titles/order to be matched to the demo's 17 stories | The demo repo (sama-learning-os) is not accessible from this session | Needs demo repo access |
| 2026-12-10 | Hindi strings in sample content are engineering drafts, marked for review by the content team | PRD: content team owns Hindi review | Content team |
| 2026-12-10 | Auto-update: one signed pack format (Ed25519 + SHA-256) for content and app, from USB or online; own format instead of Tauri's updater | Same flow works offline by USB (most centres); Tauri updater is online-only. Online download lives in the Rust shell | M3 |
| 2026-12-11 | Learner store: plain SQLite + AES-256-GCM per JSON record (pure Rust), not SQLCipher | SQLCipher needs OpenSSL builds on Windows; pure-Rust crypto keeps one simple installer. Row ids/learner ids stay plaintext for indexing (random ids, not personal) | Security review |
| 2026-12-11 | DB key protected by Windows DPAPI (current user) | No password for learners to remember; key never stored in clear on Windows | Shared Windows accounts in centres: all learners share one OS user, so DPAPI protects against other machines/users, not other learners — PIN + app-level profiles do that |
| 2026-12-11 | Windows checks: UI Automation for generic UI, Shell COM for Explorer folder/selection | Explorer's folder path and selection are exact through IShellWindows/IFolderView; UIA labels are localised | Test on Hindi Windows |
| 2026-12-11 | Shell commands are allow-listed twice: `build.rs` app manifest + per-window capabilities; main window gets only event listen/unlisten and our commands, pointer window only event listen; no http/shell/fs plugins | Webview must not reach the network or disk | — |
| 2026-12-11 | Startup warnings are kept by the shell until the UI takes them (`app_take_warnings`) as well as emitted as "app-warning" | The event fires before the webview is listening | — |
| 2026-12-11 | Scenarios 2–5, 8–17 authored by engineering from the PRD table as drafts | Demo site unreachable from the build environment; product owner asked for an end-to-end product | Match to demo stories + content-team review |
| 2026-12-11 | Speech runs as sidecar processes (Piper, whisper.cpp) with models from a signed "voice pack" | No C++/ONNX build in the app; models (100s of MB) ship by USB like content; testable with fake sidecars | Phase 0 benchmark picks models |
| 2026-12-11 | Local LLM (F5 free questions, F30 unknown tasks, both P1) not in this build; unknown requests are logged | P1 and gated on the Phase 0 benchmark | Phase 0 |
| 2026-12-11 | Wake word (F4, P1) not in this build | P1; push-to-talk covers F3 | After pilot feedback |

| 2026-12-11 | Facilitator password = PBKDF2-SHA256 (WebCrypto), 210,000 iterations, stored as `pbkdf2$iter$salt$hash`; checked with a constant-time compare; stored hashes below the floor are refused | No password dependency; works in the webview; the iteration count travels with the hash so it can be raised later | Raise iterations after timing on the slowest centre PC |
| 2026-12-11 | Centre settings live in a sealed `settings` table (schema v2, AD `setting:<key>`) in the learner database | Same encryption and key protection as learner data; no second store | — |
| 2026-12-11 | Forced first-launch set-up only in the desktop shell; the browser build (dev, tests) opens the same set-up from the "Teacher" button | Keeps the practice-only browser build and its e2e tests usable without a password | — |
| 2026-12-11 | Names in exports only in a separate `<centre>-<date>-names.json`, opt-in, only learners with guardian consent recorded; the anonymised file type has no name field | `AnonymisedExport` is fixed by contract and must stay name-free | Programme team to confirm they want the names file |
| 2026-12-11 | The shell never returns absolute paths: `export_write_usb` returns the drive index, or null if no drive; browser build downloads via Blob | Rule from M3 | — |
| 2026-12-11 | Update packs are selected per pack id (targets: lessons, voice, app) and a pack with an unknown id is "not for this app" | Voice models ship separately into their own store; also covers app packs for other platforms | — |
| 2026-12-11 | The installer is English only | The NSIS bundler has no Hindi language; the app UI is bilingual | Custom NSIS language file if centres need it |

## Open questions for the product owner
- Access to the `sama-learning-os` demo repo, to port its 17 stories and HTML/CSS.
- Code licence (PRD open question) — no LICENSE file added yet.
- Who holds the production signing key, and where (hardware token / offline machine)?
- DONE (M5): app packs are matched to the platform pack id via update targets.

## Review backlog (reviewer)
- DONE: resume at saved step. Follow-up: restore the practice-desktop state (Explorer open, folder, selection) on resume.
- DONE: `selected`, `renamed`, `deleted` checks. Follow-up: delete task step 2 (Delete button visible) passes as soon as a file is selected; merge it into the final step.
- DONE: practise retry from the result card (bug found by e2e).
- Recorded audio (`AudioRef`) is ignored by the UI; TTS only until voice-over is recorded.
- Questions the learner asks Saarthi are stored as `question` memory: allowed by the PRD memory table ("Questions asked"); the "never store typed text" rule covers text typed into other apps.
- Risk (reviewer, M3): if the DPAPI-protected data key can't be unprotected (Windows profile reset, disk moved), the learner store can't be opened. Mitigation to build in M5: facilitator export/backup; on failure the shell must not silently create a new key over the old DB — it should keep the old DB aside and tell the facilitator.
- DONE (M5): `safe_join` rejects Windows reserved names (CON, PRN, AUX, NUL, COM1-9, LPT1-9, with or without extension) and trailing dots/spaces.
- CI needs `gcc-mingw-w64-x86-64` for the Windows cross-check (rusqlite builds bundled SQLite C code).
- Known limit (reviewer, M3): one hung UIA/COM call on the Windows watcher's single STA thread delays later checks (each answers "unknown" after 2 s) until it returns. Revisit if field tests show hangs.
- Backlog (reviewer, M3): style the Task screen's compact companion panel (400x560) for real-desktop guiding.
- DONE (M5): the app reads content through a `ContentBundle` (installed pack when valid, else bundled; reloaded after install or rollback). Still open: delete task step merge is content work.
- Pilot gate (reviewer, M3): run crates/saarthi-system/WINDOWS-TESTING.md on a real Windows 11 laptop in English and Hindi; build the NSIS installer per docs/BUILDING.md.
- Backlog (reviewer, M2): files.copy-file / files.move-file final checks are weak (move should also check the original is gone: split into two steps — deleted from source + exists in target).
- Backlog (reviewer, M2): add a `store` app id (Microsoft Store) to crates/saarthi-system/data/windows11-apps.json for apps.install-from-store.

## 2026-12-11 — Product owner decisions after comparing with the demo (docs/DEMO-GAP.md)

- **Curriculum:** keep our 17 practice stories (s01–s17). The demo's product-tour scenes (video, typing, interview, dashboard, architecture) are not part of the curriculum.
- **Look:** adopt the demo's visual identity: the purple dome Saarthi mascot with 7 moods (idle, listening, thinking, speaking, celebrating, concerned, sleeping); the purple/pink/green tokens; Baloo 2 headings, bundled locally (no web fonts at run time); SVG icons instead of emoji; lessons shown inside a practice desktop with windows and a taskbar; Ruko shown in context (a spotlight ring on the risky element plus a concerned face) instead of a full-screen alarm. The practice desktop is generic: no Windows logo, no Microsoft, YouTube or other real brand marks.
- **Language:** add Hinglish (Latin script) as a third language, `Lang = "en" | "hi" | "hinglish"`, and make it the default for new learners. `LocalizedText.hinglish` is optional in the type so older packs load (falls back to English); the content validator requires it for shipped content. The Hindi voice speaks Hinglish after a data-driven Latin→Devanagari conversion (`HinglishSpeechLexicon`, packages/content/lexicon/hinglish-speech.json). Speech recognition for Hinglish uses Hindi.
- **Brand hygiene:** the sender "SBl-Alert" (a lookalike of a real bank's header) and the "sh0pkart" domain are replaced with the demo's invented brands (Prayaas Bank, etc.) and fictional domains.
- **Open design tension (not decided):** the demo argues against streaks and locks; we keep ordered unlocking and badges for now because the facilitator flow relies on them.
