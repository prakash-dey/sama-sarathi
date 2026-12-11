import type { PackFile, PackManifest } from "@saarthi/core";
import { parseSemver } from "./semver";

export type ManifestResult = { ok: true; manifest: PackManifest } | { ok: false; reason: string };

const fail = (reason: string): ManifestResult => ({ ok: false, reason });
const isJsonObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

export function isSafePath(path: string): boolean {
  if (path.length === 0 || path.startsWith("/") || path.includes("\\") || path.includes("\0")) return false;
  return path.split("/").every((segment) => segment !== "" && segment !== "." && segment !== "..");
}


export function parseManifest(bytes: Uint8Array): ManifestResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return fail("manifest is not valid UTF-8 JSON");
  }
  if (!isJsonObject(parsed)) return fail("manifest must be a JSON object");
  if (parsed.format !== 1) return fail("unsupported manifest format");
  const kind = parsed.kind;
  if (kind !== "content" && kind !== "app") return fail("kind must be 'content' or 'app'");
  const { id, version, minAppVersion, keyId, createdAt } = parsed;
  if (typeof id !== "string" || !/^[a-z0-9-]+$/.test(id)) return fail("invalid id");
  if (typeof version !== "string" || !parseSemver(version)) return fail("invalid version");
  if (typeof minAppVersion !== "string" || !parseSemver(minAppVersion)) return fail("invalid minAppVersion");
  if (typeof keyId !== "string" || keyId.length === 0) return fail("invalid keyId");
  if (typeof createdAt !== "string" || createdAt.length === 0) return fail("invalid createdAt");
  if (!Array.isArray(parsed.files) || parsed.files.length === 0) return fail("files must be a non-empty array");
  const files: PackFile[] = [];
  const seen = new Set<string>();
  for (const file of parsed.files) {
    if (!isJsonObject(file)) return fail("file entry must be an object");
    const { path, sha256, size } = file;
    if (typeof path !== "string" || !isSafePath(path)) return fail(`unsafe file path: ${String(path)}`);
    if (seen.has(path)) return fail(`duplicate file path: ${path}`);
    seen.add(path);
    if (typeof sha256 !== "string" || !/^[0-9a-f]{64}$/.test(sha256)) return fail(`invalid sha256 for ${path}`);
    if (typeof size !== "number" || !Number.isInteger(size) || size < 0) return fail(`invalid size for ${path}`);
    files.push({ path, sha256, size });
  }
  const manifest: PackManifest = { format: 1, kind, id, version, minAppVersion, keyId, createdAt, files };
  if (parsed.notes !== undefined) {
    const notes = parsed.notes;
    if (!isJsonObject(notes) || typeof notes.en !== "string" || typeof notes.hi !== "string") return fail("invalid notes");
    if (notes.hinglish !== undefined && typeof notes.hinglish !== "string") return fail("invalid notes");
    manifest.notes = { en: notes.en, hi: notes.hi };
    if (typeof notes.hinglish === "string") manifest.notes.hinglish = notes.hinglish;
  }
  if (kind === "app") {
    if (typeof parsed.installer !== "string" || !seen.has(parsed.installer)) return fail("app pack needs an installer listed in files");
    manifest.installer = parsed.installer;
  } else if (parsed.installer !== undefined) {
    return fail("installer is only allowed for app packs");
  }
  return { ok: true, manifest };
}
