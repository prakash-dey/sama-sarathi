import { describe, expect, test } from "vitest";
import { parseManifest } from "./manifest";

const HASH = "a".repeat(64);
const base = () => ({
  format: 1, kind: "content", id: "saarthi-content", version: "1.0.0", minAppVersion: "0.1.0", keyId: "k1",
  createdAt: "2026-01-01T00:00:00Z", files: [{ path: "a/b.json", sha256: HASH, size: 3 }],
});
const parse = (input: unknown) => parseManifest(new TextEncoder().encode(JSON.stringify(input)));
const withFile = (file: unknown) => ({ ...base(), files: [file] });

describe("parseManifest", () => {
  test("accepts a valid content manifest", () => {
    expect(parse(base()).ok).toBe(true);
  });
  test("accepts a valid app manifest and notes", () => {
    const manifest = { ...base(), kind: "app", installer: "a/b.json", notes: { en: "x", hi: "y" } };
    const result = parse(manifest);
    expect(result.ok && result.manifest.installer).toBe("a/b.json");
  });
  test("keeps Hinglish notes when present", () => {
    const result = parse({ ...base(), notes: { en: "x", hi: "y", hinglish: "z" } });
    expect(result.ok && result.manifest.notes).toEqual({ en: "x", hi: "y", hinglish: "z" });
  });

  test("rejects non-JSON and non-objects", () => {
    expect(parseManifest(new TextEncoder().encode("nope")).ok).toBe(false);
    expect(parse([1]).ok).toBe(false);
    expect(parseManifest(new Uint8Array([0xff, 0xfe])).ok).toBe(false);
  });
  test.each([
    ["format", { ...base(), format: 2 }],
    ["kind", { ...base(), kind: "other" }],
    ["id uppercase", { ...base(), id: "Bad_Id" }],
    ["version", { ...base(), version: "1.0" }],
    ["minAppVersion", { ...base(), minAppVersion: "x" }],
    ["empty keyId", { ...base(), keyId: "" }],
    ["empty files", { ...base(), files: [] }],
    ["path traversal", withFile({ path: "../x", sha256: HASH, size: 1 })],
    ["mid traversal", withFile({ path: "a/../x", sha256: HASH, size: 1 })],
    ["absolute", withFile({ path: "/etc/x", sha256: HASH, size: 1 })],
    ["backslash", withFile({ path: "a\\b", sha256: HASH, size: 1 })],
    ["empty segment", withFile({ path: "a//b", sha256: HASH, size: 1 })],
    ["bad sha", withFile({ path: "a", sha256: "xyz", size: 1 })],
    ["upper sha", withFile({ path: "a", sha256: "A".repeat(64), size: 1 })],
    ["negative size", withFile({ path: "a", sha256: HASH, size: -1 })],
    ["fractional size", withFile({ path: "a", sha256: HASH, size: 1.5 })],
    ["duplicate", { ...base(), files: [{ path: "a", sha256: HASH, size: 1 }, { path: "a", sha256: HASH, size: 1 }] }],
    ["app without installer", { ...base(), kind: "app" }],
    ["app installer not in files", { ...base(), kind: "app", installer: "zzz" }],
    ["content with installer", { ...base(), installer: "a/b.json" }],
    ["bad notes", { ...base(), notes: { en: 1 } }],
    ["bad hinglish notes", { ...base(), notes: { en: "x", hi: "y", hinglish: 2 } }],
  ])("rejects %s", (_label, manifest) => {
    expect(parse(manifest).ok).toBe(false);
  });
});
