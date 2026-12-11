import { beforeAll, describe, expect, test } from "vitest";
import { classifyChecks } from "./classify";
import { UpdateManager } from "./manager";
import { MemoryPackStore, MemorySource } from "./memory";
import { addPack, makeKey, standardTargets, type TestKey } from "./test-helpers";

let key: TestKey;
let stranger: TestKey;
beforeAll(async () => {
  key = await makeKey("key-1");
  stranger = await makeKey("key-x");
});

describe("classifyChecks", () => {
  test("gives each pack one clear status", async () => {
    const store = new MemoryPackStore({ content: "1.5.0", app: "0.2.0" });
    const manager = new UpdateManager({ trustedKeys: [key.trusted], targets: standardTargets(store, "saarthi-app-windows11-x64"), policy: () => ({ onlineUpdatesEnabled: false }), appVersion: "0.2.0" });
    const usb = new MemorySource("usb", "USB");
    await addPack(usb, { key, version: "1.6.0", packRef: "newer" });
    await addPack(usb, { key, version: "1.5.0", packRef: "current" });
    await addPack(usb, { key, version: "1.4.0", packRef: "older" });
    await addPack(usb, { key: stranger, version: "1.7.0", packRef: "stranger" });
    await addPack(usb, { key, version: "1.8.0", minAppVersion: "9.0.0", packRef: "needs-app" });
    await addPack(usb, { key, kind: "app", version: "0.3.0", packRef: "other-platform" });
    await addPack(usb, { key, version: "1.9.0", packRef: "tampered" });
    usb.packs.get("tampered")?.set("manifest.sig", new TextEncoder().encode(btoa("x".repeat(64))));
    usb.packs.set("broken", new Map());
    const report = await manager.check([usb]);
    const statuses = Object.fromEntries(classifyChecks(report.checks, { installedByPackId: { "saarthi-content": "1.5.0", "saarthi-app-windows11-x64": "0.2.0" }, appVersion: "0.2.0", skipped: report.skipped }).map((entry) => [entry.packRef, entry.status]));
    expect(statuses).toEqual({
      newer: "newer",
      current: "current",
      older: "older",
      stranger: "unknown-key",
      "needs-app": "needs-newer-app",
      "other-platform": "not-for-this-app",
      tampered: "bad-signature",
      broken: "invalid",
    });
  });
});
