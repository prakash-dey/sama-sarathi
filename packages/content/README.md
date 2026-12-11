# @saarthi/content

Data, not code: scenarios and tasks as JSON, plus a hand-written validator (no dependencies).

## Layout
- `scenarios/sNN-name.json` — a `Scenario` (see `@saarthi/core` types). File name = `id`.
- `tasks/category.name.json` — a `TaskDef`. File name = `id`.
- `quiz/pre-post.json` — the 10-question pre/post `Quiz` (3 basics, 3 online safety, 3 AI, 1 mixed; 3 options, one correct).
- `tasks/practice-support.json` — `{ "supportedInPractice": [task ids] }`: tasks the in-app practice desktop can run.
- `lexicon/` — language data for the task guide and the task matcher.
- `src/validate.ts` — `loadScenario` / `loadTask` / `loadQuiz` / `loadPracticeSupport` / lexicon loaders; throw one error listing ALL problems.
- `src/screens.ts` — the per-app shape of `node.screen` (mirrors `docs/SCREENS.md`).
- `src/index.ts` — exports `scenarios` (sorted by number), `tasks`, `quiz`, `practiceSupport` and the lexicons.

## Add a scenario
1. Create `scenarios/sNN-short-name.json` (id must match `^s\d{2}-[a-z0-9-]+$`, `number` must equal NN).
2. Use phases in order: setup, action, ruko (`ruko: true` choice), explain, practise (choice, no ruko), done (`end`).
3. 2-3 options per choice, at least one `safe: true`, each with short `feedback`. Every text needs `en` AND `hi`.
4. Every `screen` follows the scenario app's shape in `docs/SCREENS.md`. Learner-read text is a plain string only for
   numbers, URLs and brand-like names; otherwise `{ en, hi }`. Only a `desktop` scenario (the capstone) may set `screen.app`.
5. Every choice node needs a `hint`; every option needs `feedback`. Learner-directed Hindi is gender-neutral.
6. Import it in `src/index.ts` and add it to the `scenarios` list.

## Add a task
1. Create `tasks/category.name.json` (id must match `^[a-z]+\.[a-z0-9-]+$`).
2. Put the platform-neutral `say`/`check` on the step; Windows labels and targets go in `platforms.windows11`
   (`target: null` means nothing to point at). Every supported OS needs an entry on every step.
3. `${var}` may only be used after an earlier step captured it with `captureAs`.
4. At least 4 aliases per language, including romanised Hindi ("file kaise banaye"). A test checks that every alias
   finds its own task first with no tie, so reword an alias that collides with another task.
5. `setting` checks only support `audio.volume`, `audio.muted`, `wifi.connected`. Use `askLearner` only when nothing can be
   checked. Risky tasks (delete, install, sign in, change password) need `risky.tip`.
6. Only use app ids from `crates/saarthi-system/data/windows11-apps.json` (a test enforces this).
7. Import it in `src/index.ts` and add it to the `tasks` list. If the practice desktop can run it, add its id to
   `tasks/practice-support.json`.

## Validate
- `pnpm validate:content` (from repo root) — checks every JSON file, exits 1 on any problem.
- `pnpm --filter @saarthi/content test`

## Hindi needing content-team review
All Hindi here is an engineering draft. Review every file:
- scenarios/s01-strong-password.json
- scenarios/s02-lock-shared-laptop.json
- scenarios/s03-free-app-download.json
- scenarios/s04-pen-drive.json
- scenarios/s05-fake-virus-popup.json
- scenarios/s06-bank-otp.json
- scenarios/s07-phishing-email.json
- scenarios/s08-fake-job-fee.json
- scenarios/s09-upi-collect-refund.json
- scenarios/s10-photos-location.json
- scenarios/s11-stranger-details.json
- scenarios/s12-what-ai-is.json
- scenarios/s13-ai-wrong-answer.json
- scenarios/s14-private-data-chatbot.json
- scenarios/s15-deepfake-relative.json
- scenarios/s16-ai-cv-honest.json
- scenarios/s17-capstone-mixed-day.json
- tasks/apps.install-from-store.json
- tasks/apps.open-calculator.json
- tasks/apps.open-paint.json
- tasks/documents.open-notepad.json
- tasks/documents.open-saved-document.json
- tasks/documents.open-word.json
- tasks/documents.print-document.json
- tasks/documents.save-word-document.json
- tasks/documents.write-note-save.json
- tasks/files.copy-file.json
- tasks/files.create-folder.json
- tasks/files.delete-file.json
- tasks/files.move-file.json
- tasks/files.open-documents-folder.json
- tasks/files.open-downloads-folder.json
- tasks/files.rename-file.json
- tasks/files.restore-deleted-file.json
- tasks/internet.bookmark-page.json
- tasks/internet.check-padlock.json
- tasks/internet.download-file.json
- tasks/internet.open-browser.json
- tasks/internet.open-new-tab.json
- tasks/internet.open-website.json
- tasks/internet.search-web.json
- tasks/internet.sign-in-account.json
- tasks/settings.change-password.json
- tasks/settings.connect-wifi.json
- tasks/settings.mute-sound.json
- tasks/settings.unmute-sound.json
- tasks/settings.volume-up.json
- quiz/pre-post.json

Also check the Windows 11 Hindi UI labels (दस्तावेज़, नया, फ़ोल्डर, नाम, नाम बदलें, मिटाएँ, रीसायकल बिन, वॉल्यूम, म्यूट करें, नेटवर्क, इस रूप में सहेजें, प्रिंट, पसंदीदा, पुनर्स्थापित करें) against a real Hindi Windows 11.
