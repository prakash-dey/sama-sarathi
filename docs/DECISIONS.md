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

## Open questions for the product owner
- Access to the `sama-learning-os` demo repo, to port its 17 stories and HTML/CSS.
- Code licence (PRD open question) — no LICENSE file added yet.
- Who holds the production signing key, and where (hardware token / offline machine)?
- Follow-up (reviewer): app packs should also be matched to the running platform's pack id (e.g. `saarthi-app-windows11-x64`) before install; add when the Tauri shell lands (M3).

## Review backlog (reviewer)
- DONE: resume at saved step. Follow-up: restore the practice-desktop state (Explorer open, folder, selection) on resume.
- DONE: `selected`, `renamed`, `deleted` checks. Follow-up: delete task step 2 (Delete button visible) passes as soon as a file is selected; merge it into the final step.
- DONE: practise retry from the result card (bug found by e2e).
- Recorded audio (`AudioRef`) is ignored by the UI; TTS only until voice-over is recorded.
- Questions the learner asks Saarthi are stored as `question` memory: allowed by the PRD memory table ("Questions asked"); the "never store typed text" rule covers text typed into other apps.
- Risk (reviewer, M3): if the DPAPI-protected data key can't be unprotected (Windows profile reset, disk moved), the learner store can't be opened. Mitigation to build in M5: facilitator export/backup; on failure the shell must not silently create a new key over the old DB — it should keep the old DB aside and tell the facilitator.
- Follow-up (reviewer, M3): reject Windows reserved names (CON, NUL, COM1…) in pack paths.
- CI needs `gcc-mingw-w64-x86-64` for the Windows cross-check (rusqlite builds bundled SQLite C code).
- Known limit (reviewer, M3): one hung UIA/COM call on the Windows watcher's single STA thread delays later checks (each answers "unknown" after 2 s) until it returns. Revisit if field tests show hangs.
- Backlog (reviewer, M3): style the Task screen's compact companion panel (400x560) for real-desktop guiding.
- Backlog (reviewer, M3): content is still bundled at build time; load scenarios/tasks from FsPackStore.active_content_dir() so installed content packs take effect (needed before the first content update ships).
- Pilot gate (reviewer, M3): run crates/saarthi-system/WINDOWS-TESTING.md on a real Windows 11 laptop in English and Hindi; build the NSIS installer per docs/BUILDING.md.
- Backlog (reviewer, M2): files.copy-file / files.move-file final checks are weak (move should also check the original is gone: split into two steps — deleted from source + exists in target).
- Backlog (reviewer, M2): add a `store` app id (Microsoft Store) to crates/saarthi-system/data/windows11-apps.json for apps.install-from-store.
