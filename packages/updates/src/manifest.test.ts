import { describe, expect, it } from "vitest";
import { parseManifest } from "./manifest";

const H = "a".repeat(64);
const base = () => ({
  format: 1, kind: "content", id: "saarthi-content", version: "1.0.0", minAppVersion: "0.1.0", keyId: "k1",
  createdAt: "2026-01-01T00:00:00Z", files: [{ path: "a/b.json", sha256: H, size: 3 }],
});
const parse = (o: unknown) => parseManifest(new TextEncoder().encode(JSON.stringify(o)));
const withFile = (f: unknown) => ({ ...base(), files: [f] });

describe("parseManifest", () => {
  it("accepts a valid content manifest", () => {
    expect(parse(base()).ok).toBe(true);
  });
  it("accepts a valid app manifest and notes", () => {
    const m = { ...base(), kind: "app", installer: "a/b.json", notes: { en: "x", hi: "y" } };
    const r = parse(m);
    expect(r.ok && r.manifest.installer).toBe("a/b.json");
  });
  it("rejects non-JSON and non-objects", () => {
    expect(parseManifest(new TextEncoder().encode("nope")).ok).toBe(false);
    expect(parse([1]).ok).toBe(false);
    expect(parseManifest(new Uint8Array([0xff, 0xfe])).ok).toBe(false);
  });
  it.each([
    ["format", { ...base(), format: 2 }],
    ["kind", { ...base(), kind: "other" }],
    ["id uppercase", { ...base(), id: "Bad_Id" }],
    ["version", { ...base(), version: "1.0" }],
    ["minAppVersion", { ...base(), minAppVersion: "x" }],
    ["empty keyId", { ...base(), keyId: "" }],
    ["empty files", { ...base(), files: [] }],
    ["path traversal", withFile({ path: "../x", sha256: H, size: 1 })],
    ["mid traversal", withFile({ path: "a/../x", sha256: H, size: 1 })],
    ["absolute", withFile({ path: "/etc/x", sha256: H, size: 1 })],
    ["backslash", withFile({ path: "a\\b", sha256: H, size: 1 })],
    ["empty segment", withFile({ path: "a//b", sha256: H, size: 1 })],
    ["bad sha", withFile({ path: "a", sha256: "xyz", size: 1 })],
    ["upper sha", withFile({ path: "a", sha256: "A".repeat(64), size: 1 })],
    ["negative size", withFile({ path: "a", sha256: H, size: -1 })],
    ["fractional size", withFile({ path: "a", sha256: H, size: 1.5 })],
    ["duplicate", { ...base(), files: [{ path: "a", sha256: H, size: 1 }, { path: "a", sha256: H, size: 1 }] }],
    ["app without installer", { ...base(), kind: "app" }],
    ["app installer not in files", { ...base(), kind: "app", installer: "zzz" }],
    ["content with installer", { ...base(), installer: "a/b.json" }],
    ["bad notes", { ...base(), notes: { en: 1 } }],
  ])("rejects %s", (_n, m) => {
    expect(parse(m).ok).toBe(false);
  });
});
