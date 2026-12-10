import { beforeAll, describe, expect, test } from "vitest";
import { UpdateManager } from "./manager";
import { MemoryPackStore, MemorySource } from "./memory";
import { verifyPack } from "./verify";
import { addPack, makeKey, type TestKey } from "./test-helpers";

let key: TestKey;
let key2: TestKey;
let stranger: TestKey;
beforeAll(async () => {
  key = await makeKey("key-1");
  key2 = await makeKey("key-2");
  stranger = await makeKey("key-x");
});

function setup(options: { online?: boolean; content?: string; app?: string } = {}) {
  const store = new MemoryPackStore({ content: options.content ?? "1.0.0", app: options.app ?? "0.2.0" });
  const policy = { onlineUpdatesEnabled: options.online ?? false };
  const updateManager = new UpdateManager({ trustedKeys: [key.trusted, key2.trusted], store, policy: () => policy, appVersion: options.app ?? "0.2.0" });
  return { store, updateManager, policy, usb: new MemorySource("usb", "USB") };
}

describe("UpdateManager", () => {
  test("installs a valid content pack, bumps version, sets previousContent", async () => {
    const { store, updateManager, usb } = setup();
    await addPack(usb, { key, version: "1.1.0" });
    const out = await updateManager.updateAll([usb]);
    expect(out).toEqual([{ status: "installed", kind: "content", version: "1.1.0" }]);
    expect(await store.versions()).toMatchObject({ content: "1.1.0", previousContent: "1.0.0" });
    expect([...store.contentFiles.keys()].sort()).toEqual(["a.json", "dir/b.json"]);
  });

  test("reports up-to-date when nothing newer", async () => {
    const { updateManager, usb } = setup();
    await addPack(usb, { key, version: "1.0.0" });
    expect(await updateManager.updateAll([usb])).toEqual([{ status: "up-to-date" }]);
  });

  test("picks the highest eligible version", async () => {
    const { updateManager, usb } = setup();
    await addPack(usb, { key, version: "1.2.0" });
    await addPack(usb, { key, version: "1.10.0" });
    await addPack(usb, { key, version: "1.9.0" });
    const report = await updateManager.check([usb]);
    expect(report.content?.manifest.version).toBe("1.10.0");
    expect(report.checks).toHaveLength(3);
  });

  test("rolls back content", async () => {
    const { store, updateManager, usb } = setup();
    await addPack(usb, { key, version: "1.1.0" });
    await updateManager.updateAll([usb]);
    expect(await updateManager.rollbackContent()).toEqual({ status: "installed", kind: "content", version: "1.0.0" });
    expect(await store.versions()).toEqual({ app: "0.2.0", content: "1.0.0" });
    expect((await updateManager.rollbackContent()).status).toBe("failed");
  });

  test("tampered file: fails, staging discarded, version unchanged", async () => {
    const { store, updateManager, usb } = setup();
    const packRef = await addPack(usb, { key, version: "1.1.0" });
    usb.packs.get(packRef)?.set("files/dir/b.json", new TextEncoder().encode('{"b":9}'));
    const check = await updateManager.check([usb]);
    expect(check.content).toBeDefined();
    if (!check.content) return;
    const out = await updateManager.install(check.content);
    expect(out.status).toBe("failed");
    expect(store.staging).toBeNull();
    expect(store.discardCount).toBe(1);
    expect((await store.versions()).content).toBe("1.0.0");
    expect(store.contentFiles.size).toBe(0);
  });

  test("tampered file with different size fails too", async () => {
    const { store, updateManager, usb } = setup();
    const packRef = await addPack(usb, { key, version: "1.1.0" });
    usb.packs.get(packRef)?.set("files/a.json", new TextEncoder().encode("short"));
    const out = await updateManager.updateAll([usb]);
    expect(out[0]?.status).toBe("failed");
    expect((await store.versions()).content).toBe("1.0.0");
  });

  test("tampered manifest fails signature", async () => {
    const { updateManager, usb } = setup();
    const packRef = await addPack(usb, { key, version: "1.1.0" });
    const bytes = usb.packs.get(packRef)?.get("manifest.json");
    if (!bytes) throw new Error("setup");
    const edited = new TextEncoder().encode(new TextDecoder().decode(bytes).replace("1.1.0", "9.9.9"));
    usb.packs.get(packRef)?.set("manifest.json", edited);
    const report = await updateManager.check([usb]);
    expect(report.content).toBeUndefined();
    const firstCheck = report.checks[0];
    expect(firstCheck?.ok).toBe(false);
    expect(!firstCheck?.ok && firstCheck?.reason).toMatch(/signature/);
  });

  test("unknown keyId is rejected", async () => {
    const { usb } = setup();
    const packRef = await addPack(usb, { key: stranger, version: "1.1.0" });
    const check = await verifyPack(usb, packRef, [key.trusted]);
    expect(check.ok).toBe(false);
    expect(!check.ok && check.reason).toMatch(/unknown signing key/);
  });

  test("known keyId but wrong key material is rejected", async () => {
    const { usb } = setup();
    const impostor = { ...stranger, keyId: "key-1" };
    const packRef = await addPack(usb, { key: impostor, version: "1.1.0" });
    const check = await verifyPack(usb, packRef, [key.trusted]);
    expect(!check.ok && check.reason).toMatch(/signature/);
  });

  test("second trusted key (rotation) works", async () => {
    const { store, updateManager, usb } = setup();
    await addPack(usb, { key: key2, version: "1.1.0" });
    expect((await updateManager.updateAll([usb]))[0]?.status).toBe("installed");
    expect((await store.versions()).content).toBe("1.1.0");
  });

  test("missing signature file fails cleanly", async () => {
    const { updateManager, usb } = setup();
    const packRef = await addPack(usb, { key, version: "1.1.0" });
    usb.packs.get(packRef)?.delete("manifest.sig");
    const report = await updateManager.check([usb]);
    expect(report.checks[0]?.ok).toBe(false);
  });

  test("refuses downgrade and equal version at install", async () => {
    const { store, updateManager, usb } = setup();
    const ok = await updateManager.check([usb]);
    expect(ok.content).toBeUndefined();
    for (const version of ["0.9.0", "1.0.0"]) {
      const packRef = await addPack(usb, { key, version, packRef: `p-${version}` });
      const check = await verifyPack(usb, packRef, [key.trusted]);
      if (!check.ok) throw new Error("setup");
      expect((await updateManager.install(check)).status).toBe("failed");
    }
    expect((await store.versions()).content).toBe("1.0.0");
    expect((await updateManager.check([usb])).content).toBeUndefined();
  });

  test("skips packs whose minAppVersion is too high", async () => {
    const { updateManager, usb } = setup();
    await addPack(usb, { key, version: "1.1.0", minAppVersion: "0.3.0" });
    await addPack(usb, { key, version: "1.0.5", minAppVersion: "0.2.0" });
    const report = await updateManager.check([usb]);
    expect(report.content?.manifest.version).toBe("1.0.5");
  });

  test("never touches an online source when disabled; uses it when enabled", async () => {
    const { updateManager, usb, policy } = setup({ online: false });
    const online = new MemorySource("online", "Online");
    await addPack(online, { key, version: "2.0.0" });
    await addPack(usb, { key, version: "1.1.0" });
    const report = await updateManager.check([online, usb]);
    expect(online.listCalls).toBe(0);
    expect(online.readCalls).toBe(0);
    expect(report.content?.manifest.version).toBe("1.1.0");
    policy.onlineUpdatesEnabled = true;
    const secondReport = await updateManager.check([online, usb]);
    expect(online.listCalls).toBe(1);
    expect(secondReport.content?.manifest.version).toBe("2.0.0");
  });

  test("install refuses an online candidate if policy was switched off", async () => {
    const { updateManager, policy, store } = setup({ online: true });
    const online = new MemorySource("online", "Online");
    await addPack(online, { key, version: "2.0.0" });
    const report = await updateManager.check([online]);
    policy.onlineUpdatesEnabled = false;
    if (!report.content) throw new Error("setup");
    const reads = online.readCalls;
    expect((await updateManager.install(report.content)).status).toBe("failed");
    expect(online.readCalls).toBe(reads);
    expect((await store.versions()).content).toBe("1.0.0");
  });

  test("app pack schedules install with the manifest", async () => {
    const { store, updateManager, usb } = setup();
    await addPack(usb, { key, kind: "app", version: "0.3.0", minAppVersion: "0.2.0" });
    const out = await updateManager.updateAll([usb]);
    expect(out).toEqual([{ status: "installed", kind: "app", version: "0.3.0" }]);
    expect(store.scheduledApps).toHaveLength(1);
    expect(store.scheduledApps[0]).toMatchObject({ kind: "app", installer: "setup.exe", version: "0.3.0" });
    expect(store.stagedApps.get("0.3.0")?.has("setup.exe")).toBe(true);
  });

  test("updateAll installs content before app", async () => {
    const { updateManager, usb } = setup();
    await addPack(usb, { key, kind: "app", version: "0.3.0" });
    await addPack(usb, { key, version: "1.1.0" });
    const out = await updateManager.updateAll([usb]);
    expect(out.map((outcome) => (outcome.status === "installed" ? outcome.kind : outcome.status))).toEqual(["content", "app"]);
  });

  test("a source that throws on listPacks is ignored", async () => {
    const { updateManager, usb } = setup();
    const broken = new MemorySource("usb", "broken");
    broken.listPacks = () => Promise.reject(new Error("unplugged"));
    await addPack(usb, { key, version: "1.1.0" });
    expect((await updateManager.check([broken, usb])).content?.manifest.version).toBe("1.1.0");
  });

  test("malformed manifest in pack yields failed check", async () => {
    const { updateManager, usb } = setup();
    await addPack(usb, { key, version: "1.1.0", tweak: (manifest) => { manifest.files = [{ path: "../x", sha256: "0".repeat(64), size: 1 }]; } });
    await addPack(usb, { key, version: "1.2.0", packRef: "b", tweak: (manifest) => { manifest.files = [{ path: "a", sha256: "bad", size: 1 }]; } });
    await addPack(usb, { key, kind: "app", version: "0.3.0", packRef: "c", tweak: (manifest) => { delete manifest.installer; } });
    const report = await updateManager.check([usb]);
    expect(report.checks.every((check) => !check.ok)).toBe(true);
    expect(report.content).toBeUndefined();
    expect(report.app).toBeUndefined();
  });
});
