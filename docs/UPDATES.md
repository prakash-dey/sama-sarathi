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

## Rollback

The previous content version is kept. `UpdateManager.rollbackContent()` re-activates it (one step only).
Rollback is the only way to go to a lower version. App installers are not rolled back by the app.

## Rotating keys

1. Generate a new key pair. 2. Ship an app release (or the next app pack, signed with the old key) whose
trusted-key list contains both old and new keys. 3. Once all PCs have it, sign packs with the new key.
4. A later app release may drop the old key. A pack signed by a key the app does not trust is rejected as
"unknown signing key". If a key is compromised, ship an app release without it (installed by USB).

## Left for the shell (Rust, not part of the TS package)

- `UsbSource`: detect a mounted drive and implement `listPacks`/`readFile` over its pack folders.
- `OnlineSource`: download packs (only when `onlineUpdatesEnabled`) and expose them as an `UpdateSource`.
- `PackStore`: atomic staging/commit of content in the app data dir, `previousContent` retention, rollback.
- App installer: `scheduleAppInstall(manifest)` persists the staged installer; run it on next restart.
- Embedding the trusted public keys in the app build.
