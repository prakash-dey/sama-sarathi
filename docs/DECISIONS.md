# Decisions and open questions log

Judgment calls made while the product owner was unavailable. Each can be revisited.

| Date | Decision | Why | Revisit? |
|------|----------|-----|----------|
| 2026-12-10 | Monorepo: pnpm workspaces, TypeScript, React + Vite UI; Tauri shell added in M3 | PRD prefers Tauri (memory on 4 GB laptops) and reusing the web prototype | Phase 0 benchmark |
| 2026-12-10 | Engines are pure reducers in `@saarthi/core` | Testable check accuracy (PRD ≥98%) without a desktop | — |
| 2026-12-10 | Task matching in v1 = alias/keyword matcher; LLM later behind same function | PRD "scripted first, AI second"; Phase 0 gates the LLM | After Phase 0 |
| 2026-12-10 | Sample scenario content is drafted by engineering as placeholders; titles/order to be matched to the demo's 17 stories | The demo repo (sama-learning-os) is not accessible from this session | Needs demo repo access |
| 2026-12-10 | Hindi strings in sample content are engineering drafts, marked for review by the content team | PRD: content team owns Hindi review | Content team |

## Open questions for the product owner
- Access to the `sama-learning-os` demo repo, to port its 17 stories and HTML/CSS.
- Code licence (PRD open question) — no LICENSE file added yet.
