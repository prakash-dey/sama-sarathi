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
