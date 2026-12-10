import type { PackFile, PackManifest } from "@saarthi/core";
import { parseSemver } from "./semver";

export type ManifestResult = { ok: true; manifest: PackManifest } | { ok: false; reason: string };

const fail = (reason: string): ManifestResult => ({ ok: false, reason });
const isObj = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

export function isSafePath(path: string): boolean {
  if (path.length === 0 || path.startsWith("/") || path.includes("\\") || path.includes("\0")) return false;
  return path.split("/").every((seg) => seg !== "" && seg !== "." && seg !== "..");
}


export function parseManifest(bytes: Uint8Array): ManifestResult {
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return fail("manifest is not valid UTF-8 JSON");
  }
  if (!isObj(raw)) return fail("manifest must be a JSON object");
  if (raw.format !== 1) return fail("unsupported manifest format");
  const kind = raw.kind;
  if (kind !== "content" && kind !== "app") return fail("kind must be 'content' or 'app'");
  const { id, version, minAppVersion, keyId, createdAt } = raw;
  if (typeof id !== "string" || !/^[a-z0-9-]+$/.test(id)) return fail("invalid id");
  if (typeof version !== "string" || !parseSemver(version)) return fail("invalid version");
  if (typeof minAppVersion !== "string" || !parseSemver(minAppVersion)) return fail("invalid minAppVersion");
  if (typeof keyId !== "string" || keyId.length === 0) return fail("invalid keyId");
  if (typeof createdAt !== "string" || createdAt.length === 0) return fail("invalid createdAt");
  if (!Array.isArray(raw.files) || raw.files.length === 0) return fail("files must be a non-empty array");
  const files: PackFile[] = [];
  const seen = new Set<string>();
  for (const file of raw.files) {
    if (!isObj(file)) return fail("file entry must be an object");
    const { path, sha256, size } = file;
    if (typeof path !== "string" || !isSafePath(path)) return fail(`unsafe file path: ${String(path)}`);
    if (seen.has(path)) return fail(`duplicate file path: ${path}`);
    seen.add(path);
    if (typeof sha256 !== "string" || !/^[0-9a-f]{64}$/.test(sha256)) return fail(`invalid sha256 for ${path}`);
    if (typeof size !== "number" || !Number.isInteger(size) || size < 0) return fail(`invalid size for ${path}`);
    files.push({ path, sha256, size });
  }
  const manifest: PackManifest = { format: 1, kind, id, version, minAppVersion, keyId, createdAt, files };
  if (raw.notes !== undefined) {
    const notes = raw.notes;
    if (!isObj(notes) || typeof notes.en !== "string" || typeof notes.hi !== "string") return fail("invalid notes");
    manifest.notes = { en: notes.en, hi: notes.hi };
  }
  if (kind === "app") {
    if (typeof raw.installer !== "string" || !seen.has(raw.installer)) return fail("app pack needs an installer listed in files");
    manifest.installer = raw.installer;
  } else if (raw.installer !== undefined) {
    return fail("installer is only allowed for app packs");
  }
  return { ok: true, manifest };
}
