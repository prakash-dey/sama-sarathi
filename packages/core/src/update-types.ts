/**
 * Update contracts (PRD F21 + NFR "Updates": by USB or optional download, signed to prevent tampering).
 *
 * OWNED BY THE ARCHITECT/REVIEWER. Same change rules as types.ts.
 *
 * One signed pack format carries both content updates and app updates:
 *
 *   <pack-dir>/
 *     manifest.json      PackManifest, UTF-8 JSON
 *     manifest.sig       base64 Ed25519 signature over the exact bytes of manifest.json
 *     files/<path>       payload files listed in the manifest
 *
 * Trust chain: manifest.sig → manifest.json (pinned public keys in the app) → sha256 of every file.
 * A pack is a plain folder so facilitators can copy it to/from a USB drive with no tools.
 */

import type { LocalizedText } from "./types";

export type PackKind = "content" | "app";

export interface PackFile {
  /** POSIX relative path under files/. No "..", no leading "/". */
  path: string;
  /** Lowercase hex SHA-256 of the file bytes. */
  sha256: string;
  size: number;
}

export interface PackManifest {
  format: 1;
  kind: PackKind;
  /** "saarthi-content" or "saarthi-app-windows11-x64" etc. */
  id: string;
  /** Semver "MAJOR.MINOR.PATCH". */
  version: string;
  /** Lowest app version that can use this pack. */
  minAppVersion: string;
  /** Signing key id; must be one of the app's trusted keys. */
  keyId: string;
  createdAt: string;
  files: PackFile[];
  /** Shown to the facilitator before installing. */
  notes?: LocalizedText;
  /** For kind "app": the installer file (one of files[].path) the shell should run. */
  installer?: string;
}

export interface TrustedKey {
  keyId: string;
  /** Raw 32-byte Ed25519 public key. */
  publicKey: Uint8Array;
}

export type UpdateSourceKind = "usb" | "online";

/** Where packs come from. USB = a mounted drive folder; online = shell-side downloader (Rust). */
export interface UpdateSource {
  readonly kind: UpdateSourceKind;
  readonly label: string;
  /** Opaque refs to packs available at this source. */
  listPacks(): Promise<string[]>;
  readFile(packRef: string, relPath: string): Promise<Uint8Array>;
}

/** What is installed right now. Persisted by the PackStore. */
export interface InstalledVersions {
  app: string;
  content: string;
  /** Kept for one-step rollback. */
  previousContent?: string;
}

/**
 * Storage port for installed packs. Desktop impl (Rust) writes to the app data dir;
 * tests use an in-memory impl. commit() must be atomic: a power cut leaves either the
 * old or the new version active, never a mix (PRD NFR "No data loss on sudden power cut").
 */
export interface PackStore {
  versions(): Promise<InstalledVersions>;
  beginStaging(manifest: PackManifest): Promise<void>;
  writeStaged(relPath: string, bytes: Uint8Array): Promise<void>;
  /** Atomically activate the staged content pack; old one becomes previousContent. */
  commitContent(): Promise<void>;
  discardStaging(): Promise<void>;
  /** Re-activate previousContent. */
  rollbackContent(): Promise<void>;
  /**
   * Hand a verified app installer to the shell; the shell runs it on next restart.
   * Takes ownership of the staged files: they must NOT be cleaned up before that restart.
   */
  scheduleAppInstall(manifest: PackManifest): Promise<void>;
}

export interface UpdatePolicy {
  /** Facilitator setting; online sources are ignored unless true (PRD: no network by default). */
  onlineUpdatesEnabled: boolean;
}

export type PackCheck =
  | { ok: true; manifest: PackManifest; source: UpdateSource; packRef: string }
  | { ok: false; source: UpdateSource; packRef: string; reason: string };

export type UpdateOutcome =
  | { status: "up-to-date" }
  | { status: "installed"; kind: PackKind; version: string }
  | { status: "failed"; reason: string };
