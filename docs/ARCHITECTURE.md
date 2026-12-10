# Saarthi architecture (v1)

Source of truth for scope: the *Saarthi – Product Requirements Document* (Claude Doc).
This file is owned by the architect/reviewer. Coders follow it; changes go through review.

## Shape

```
apps/desktop            React + Vite UI. Later wrapped by Tauri (src-tauri/) for the real app.
  └─ uses
packages/core           Pure TS: contracts (types.ts), scenario engine, task-guide engine,
                        task matcher, memory/skills logic, i18n helpers. No DOM, no Node, no I/O.
packages/platform       SystemAdapter implementations. v1: `MockAdapter` (dev + tests).
                        Windows 11 adapter later lives in Rust (Tauri commands) behind the same
                        TS interface (`TauriAdapter`), using UI Automation + ReadDirectoryChangesW.
packages/content        Data, not code: scenarios/*.json, tasks/*.json, JSON Schemas, validator CLI.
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

## Milestones

| # | Milestone | Status |
|---|-----------|--------|
| M1 | Walking skeleton: contracts, scenario engine, task-guide engine, mock adapter, sample content, UI shell (profiles, home, scenarios, player, task helper, memory page) | in progress |
| M2 | All 17 scenarios as content; simulated apps (mail, browser, chat, UPI, files, AI chat); quizzes | |
| M3 | Tauri shell + encrypted SQLite store + Windows 11 adapter (Rust) + overlay pointer | |
| M4 | Speech: Piper TTS, whisper.cpp STT, push-to-talk; local LLM matcher (post Phase 0 benchmark) | |
| M5 | Facilitator view, export, demo mode, installer | |
