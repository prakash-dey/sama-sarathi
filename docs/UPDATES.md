# Updates: operator guide

Content and app updates ship as **signed packs** (format: `packages/core/src/update-types.ts`).
A pack is a folder: `manifest.json`, `manifest.sig`, `files/...`. It can be copied to a USB drive as is.

## 1. Generate a signing key (once)

    node scripts/pack.mjs keygen --out keys/prod

Writes `keys/prod.key` (private, PEM) and `keys/prod.pub` (public, base64) and prints the **keyId**.
Keep the private key offline (encrypted drive, not on a shared machine). `keys/` and `*.key` are
gitignored; never commit them. The public key and keyId are pinned into the app as a `TrustedKey`.

## 2. Build and sign a content pack

    node scripts/pack.mjs build --kind content --id saarthi-content --version 1.1.0 --min-app 0.1.0 \
      --in packages/content --include scenarios,tasks --key keys/prod.key --out dist/packs \
      [--notes-en "..." --notes-hi "..."]

Output: `dist/packs/saarthi-content-1.1.0/`. For an app update use `--kind app --installer <file>`
(the installer is added under `installer/`). Check it before shipping:

    node scripts/pack.mjs verify dist/packs/saarthi-content-1.1.0 --pub keys/prod.pub

Exits 1 if the signature or any file hash/size is wrong.

## 3. Deliver

Copy the pack folder (the whole `saarthi-content-1.1.0` folder) to the USB drive, plug it into the
learner's PC and use the facilitator "Check for updates" action. Online delivery uses the same folder
layout, only when the facilitator has switched on online updates.

## What the app checks

- `manifest.json` is structurally valid (safe file paths, sha256, sizes, semver, installer rules).
- `manifest.sig` is a valid Ed25519 signature over the exact manifest bytes, by a pinned key (`keyId`).
- The version is higher than what is installed (no downgrade, no re-install) and `minAppVersion` <= app version.
- At install, every file's size and SHA-256 must match; files go to staging and are committed atomically.
  Any mismatch discards staging and leaves the installed version untouched.
- Online sources are never contacted unless online updates are enabled.

## Pack ids and where each pack goes

`UpdateManager` is given a list of **targets**: `{ packId, kind, store }`. Selection is per pack id, so the best
candidate is picked for each target separately:

| Pack id | Kind | Installed into |
|---------|------|----------------|
| `saarthi-content` | content | main pack store (the lessons) |
| `saarthi-voice` | content | voice pack store (own `FsPackStore`, provided by the speech work as `runtime.voicePackStore`) |
| `saarthi-app-windows11-x64` (`runtime.appPackId`) | app | main store, `scheduleAppInstall` |

A verified pack whose id matches no target is listed in `checks` and in `skipped` as "not for this app" and can never
be installed (this also covers an app pack built for another platform). Versions are compared with the target's own
store, so the voice pack's version is independent of the lessons'.

The facilitator's **Updates** screen shows one status per pack: newer (installable), already installed, older,
bad signature, unknown signing key, damaged, needs a newer app, not for this app. Install shows "installing" while files
are copied; content (lessons) is reloaded without a restart; an app pack is installed on the next restart. "Go back to the
previous lessons" rolls back one step. Online sources are not implemented yet: with online updates switched on the screen
says so and USB still works.

## Development key (debug builds only)

For testing packs without the production key: create a pair with
`node scripts/pack.mjs keygen --out apps/desktop/dev-keys/dev` and keep `apps/desktop/dev-keys/dev.pub`
(base64, gitignored). A **debug** build of the shell (`pnpm tauri dev`) returns that public key from the
`app_dev_trusted_key` command and the app trusts it in addition to `trusted-keys.ts`. The command is compiled to always
answer "none" when `debug_assertions` is off, so a release build can never trust a dev key, whatever files exist.

## Rollback

The previous content version is kept. `UpdateManager.rollbackContent()` re-activates it (one step only).
Rollback is the only way to go to a lower version. App installers are not rolled back by the app.

## Rotating keys

1. Generate a new key pair. 2. Ship an app release (or the next app pack, signed with the old key) whose
trusted-key list contains both old and new keys. 3. Once all PCs have it, sign packs with the new key.
4. A later app release may drop the old key. A pack signed by a key the app does not trust is rejected as
"unknown signing key". If a key is compromised, ship an app release without it (installed by USB).

## Runtime content

After a content pack is installed the app reads it (no restart): the shell command `content_read_active` returns the
`.json` files of the active content version (capped at 16 MB), and `src/native/content-source.ts` validates them with the
`@saarthi/content` loaders. Layout under the pack's `files/`: `scenarios/*.json`, `tasks/*.json`,
`lexicon/guide.json`, `lexicon/matcher.json`, `quiz.json`. A part the pack does not carry (for example lexicons in a pack
built with `--include scenarios,tasks`) comes from the content built into the app. If any file is invalid the whole
pack is ignored, the built-in content is used and Saarthi says so once.

## Left for the shell (Rust, not part of the TS package)

- `UsbSource`: detect a mounted drive and implement `listPacks`/`readFile` over its pack folders.
- `OnlineSource`: download packs (only when `onlineUpdatesEnabled`) and expose them as an `UpdateSource`.
- `PackStore`: atomic staging/commit of content in the app data dir, `previousContent` retention, rollback.
- App installer: `scheduleAppInstall(manifest)` persists the staged installer; run it on next restart.
- Embedding the trusted public keys in the app build.
