import type { LearnerStore, TrustedKey } from "@saarthi/core";
import { MemoryPackStore, MemorySource } from "@saarthi/updates";
import { describe, expect, it } from "vitest";
import { installFromScan, rollBackContent, scanForUpdates, trustedKeysFor } from "./update-service";
import { createBrowserRuntime } from "./runtime";
import type { NativeRuntime } from "./ports";
import { signedContentPack } from "./test-packs";

function runtimeWith(store: MemoryPackStore, source: MemorySource, devKeys: TrustedKey[]): NativeRuntime {
  const base = createBrowserRuntime({} as LearnerStore);
  return { ...base, packStore: store, updateSources: async () => [source], devTrustedKeys: async () => devKeys };
}

describe("update service", () => {
  it("refuses a pack signed by an unknown key when no dev key is trusted", async () => {
    const source = new MemorySource("usb", "USB");
    const key = await signedContentPack(source, "content-1.1.0", "1.1.0");
    const scan = await scanForUpdates(runtimeWith(new MemoryPackStore({ app: "0.1.0", content: "0.0.0" }), source, []), false);
    expect(scan?.reports.map((report) => report.status)).toEqual(["unknown-key"]);
    expect(await trustedKeysFor({ devTrustedKeys: async () => [key] })).toContainEqual(key);
  });

  it("offers and installs a pack signed by the dev key", async () => {
    const source = new MemorySource("usb", "USB");
    const key = await signedContentPack(source, "content-1.1.0", "1.1.0");
    const store = new MemoryPackStore({ app: "0.1.0", content: "0.0.0" });
    const scan = await scanForUpdates(runtimeWith(store, source, [key]), false);
    expect(scan?.reports).toMatchObject([{ status: "newer", installable: true, version: "1.1.0" }]);
    if (!scan) throw new Error("scan expected");
    expect(await installFromScan(scan, "content-1.1.0")).toEqual({ status: "installed", kind: "content", version: "1.1.0" });
    expect((await store.versions()).content).toBe("1.1.0");
  });

  it("returns null in the browser build and refuses packs the scan did not offer", async () => {
    expect(await scanForUpdates(createBrowserRuntime({} as LearnerStore), false)).toBeNull();
    const source = new MemorySource("usb", "USB");
    await signedContentPack(source, "content-1.1.0", "1.1.0");
    const scan = await scanForUpdates(runtimeWith(new MemoryPackStore({ app: "0.1.0", content: "0.0.0" }), source, []), false);
    if (!scan) throw new Error("scan expected");
    expect((await installFromScan(scan, "content-1.1.0")).status).toBe("failed");
  });

  it("rolls content back to the previous version", async () => {
    const source = new MemorySource("usb", "USB");
    const key = await signedContentPack(source, "content-1.1.0", "1.1.0");
    const store = new MemoryPackStore({ app: "0.1.0", content: "1.0.0" });
    const runtime = runtimeWith(store, source, [key]);
    const scan = await scanForUpdates(runtime, false);
    if (!scan) throw new Error("scan expected");
    await installFromScan(scan, "content-1.1.0");
    expect(await rollBackContent(runtime)).toEqual({ status: "installed", kind: "content", version: "1.0.0" });
    expect((await rollBackContent(runtime)).status).toBe("failed");
  });
});
