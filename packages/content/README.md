# @saarthi/content

Data, not code: scenarios and tasks as JSON, plus a hand-written validator (no dependencies).

## Layout
- `scenarios/sNN-name.json` — a `Scenario` (see `@saarthi/core` types). File name = `id`.
- `tasks/category.name.json` — a `TaskDef`. File name = `id`.
- `src/validate.ts` — `loadScenario` / `loadTask`; throw one error listing ALL problems.
- `src/index.ts` — exports `scenarios` (sorted by number) and `tasks`.

## Add a scenario
1. Create `scenarios/sNN-short-name.json` (id must match `^s\d{2}-[a-z0-9-]+$`, `number` must equal NN).
2. Use phases in order: setup, action, ruko (`ruko: true` choice), explain, practise (choice, no ruko), done (`end`).
3. 2-3 options per choice, at least one `safe: true`, each with short `feedback`. Every text needs `en` AND `hi`.
4. Import it in `src/index.ts` and add it to the `scenarios` list.

## Add a task
1. Create `tasks/category.name.json` (id must match `^[a-z]+\.[a-z0-9-]+$`).
2. Put the platform-neutral `say`/`check` on the step; Windows labels and targets go in `platforms.windows11`
   (`target: null` means nothing to point at). Every supported OS needs an entry on every step.
3. `${var}` may only be used after an earlier step captured it with `created.captureAs`.
4. Import it in `src/index.ts` and add it to the `tasks` list.

## Validate
- `pnpm validate:content` (from repo root) — checks every JSON file, exits 1 on any problem.
- `pnpm --filter @saarthi/content test`

## Hindi needing content-team review
All Hindi here is an engineering draft. Review every file:
- scenarios/s01-strong-password.json
- scenarios/s06-bank-otp.json
- scenarios/s07-phishing-email.json
- tasks/files.create-folder.json
- tasks/files.rename-file.json
- tasks/files.delete-file.json

Also check the Windows 11 Hindi UI labels (दस्तावेज़, नया, फ़ोल्डर, नाम, नाम बदलें, मिटाएँ) against a real Hindi Windows 11.
