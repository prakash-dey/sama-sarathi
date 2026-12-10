import type { PackFile, PackManifest } from "@saarthi/core";
import { parseSemver } from "./semver";

export type ManifestResult = { ok: true; manifest: PackManifest } | { ok: false; reason: string };

const fail = (reason: string): ManifestResult => ({ ok: false, reason });
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function isSafePath(p: string): boolean {
  if (p.length === 0 || p.startsWith("/") || p.includes("\\") || p.includes("\0")) return false;
  return p.split("/").every((seg) => seg !== "" && seg !== "." && seg !== "..");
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
  for (const f of raw.files) {
    if (!isObj(f)) return fail("file entry must be an object");
    const { path, sha256, size } = f;
    if (typeof path !== "string" || !isSafePath(path)) return fail(`unsafe file path: ${String(path)}`);
    if (seen.has(path)) return fail(`duplicate file path: ${path}`);
    seen.add(path);
    if (typeof sha256 !== "string" || !/^[0-9a-f]{64}$/.test(sha256)) return fail(`invalid sha256 for ${path}`);
    if (typeof size !== "number" || !Number.isInteger(size) || size < 0) return fail(`invalid size for ${path}`);
    files.push({ path, sha256, size });
  }
  const manifest: PackManifest = { format: 1, kind, id, version, minAppVersion, keyId, createdAt, files };
  if (raw.notes !== undefined) {
    const n = raw.notes;
    if (!isObj(n) || typeof n.en !== "string" || typeof n.hi !== "string") return fail("invalid notes");
    manifest.notes = { en: n.en, hi: n.hi };
  }
  if (kind === "app") {
    if (typeof raw.installer !== "string" || !seen.has(raw.installer)) return fail("app pack needs an installer listed in files");
    manifest.installer = raw.installer;
  } else if (raw.installer !== undefined) {
    return fail("installer is only allowed for app packs");
  }
  return { ok: true, manifest };
}
