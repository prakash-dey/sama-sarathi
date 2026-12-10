# Coder guide

You are implementing a work order from the reviewer. Follow it exactly.

1. Read `docs/ARCHITECTURE.md` and `packages/core/src/types.ts` first.
2. **Do not edit `packages/core/src/types.ts`** or anything outside your work order's file list.
   If a contract is wrong or missing something, stop and report it as a *change request* in your
   final message (what, why, proposed diff). Do not work around it with `any` or casts.
3. TypeScript strict. No `any`, no `@ts-ignore`, no non-null `!` unless justified in a comment.
4. No network APIs, no new runtime dependencies unless the work order allows them.
5. Every engine behaviour in the work order gets a vitest test. Run `pnpm -r typecheck` and
   `pnpm -r test` before finishing; both must pass.
6. Do not commit. The reviewer reviews and commits.
7. Final message: files changed, test results (paste the summary line), deviations from the
   work order, and open questions/change requests.

## Code quality rules (product owner, enforced by `pnpm lint`)

8. **Meaningful names.** No single- or two-letter identifiers: not `c`, `d`, `e`, `i`, `s`, `t`, `ev`, `cb`.
   Name what it is: `scenario`, `node`, `option`, `event`, `index`, `learner`, `error`.
   Only domain terms may be short: `x`, `y`, `en`, `hi`, `id`, `os`, `at`, `ok`. Lint rule `id-length` fails CI.
9. **Reuse before writing.** Search `@saarthi/core`, `@saarthi/platform`, `@saarthi/updates` for a helper
   before adding one (`fill`, `localize`, `matchTask`, ...). Never copy a helper into a second file; move it
   to a shared module instead.
10. **No hardcoded data in logic.** Learner-facing text, language word lists, curriculum lists and folder names
   are data in `@saarthi/content` (passed into engines as lexicons) or `ui-strings.ts` for UI chrome.
   Tunable numbers (timeouts, limits, sizes) are named constants in one config/types location, not inline literals.
11. Small functions with one job; comments explain *why*, not *what*.
