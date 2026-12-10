import { beforeAll, describe, expect, it } from "vitest";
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

function setup(opts: { online?: boolean; content?: string; app?: string } = {}) {
  const store = new MemoryPackStore({ content: opts.content ?? "1.0.0", app: opts.app ?? "0.2.0" });
  const policy = { onlineUpdatesEnabled: opts.online ?? false };
  const mgr = new UpdateManager({ trustedKeys: [key.trusted, key2.trusted], store, policy: () => policy, appVersion: opts.app ?? "0.2.0" });
  return { store, mgr, policy, usb: new MemorySource("usb", "USB") };
}

describe("UpdateManager", () => {
  it("installs a valid content pack, bumps version, sets previousContent", async () => {
    const { store, mgr, usb } = setup();
    await addPack(usb, { key, version: "1.1.0" });
    const out = await mgr.updateAll([usb]);
    expect(out).toEqual([{ status: "installed", kind: "content", version: "1.1.0" }]);
    expect(await store.versions()).toMatchObject({ content: "1.1.0", previousContent: "1.0.0" });
    expect([...store.contentFiles.keys()].sort()).toEqual(["a.json", "dir/b.json"]);
  });

  it("reports up-to-date when nothing newer", async () => {
    const { mgr, usb } = setup();
    await addPack(usb, { key, version: "1.0.0" });
    expect(await mgr.updateAll([usb])).toEqual([{ status: "up-to-date" }]);
  });

  it("picks the highest eligible version", async () => {
    const { mgr, usb } = setup();
    await addPack(usb, { key, version: "1.2.0" });
    await addPack(usb, { key, version: "1.10.0" });
    await addPack(usb, { key, version: "1.9.0" });
    const r = await mgr.check([usb]);
    expect(r.content?.manifest.version).toBe("1.10.0");
    expect(r.checks).toHaveLength(3);
  });

  it("rolls back content", async () => {
    const { store, mgr, usb } = setup();
    await addPack(usb, { key, version: "1.1.0" });
    await mgr.updateAll([usb]);
    expect(await mgr.rollbackContent()).toEqual({ status: "installed", kind: "content", version: "1.0.0" });
    expect(await store.versions()).toEqual({ app: "0.2.0", content: "1.0.0" });
    expect((await mgr.rollbackContent()).status).toBe("failed");
  });

  it("tampered file: fails, staging discarded, version unchanged", async () => {
    const { store, mgr, usb } = setup();
    const ref = await addPack(usb, { key, version: "1.1.0" });
    usb.packs.get(ref)?.set("files/dir/b.json", new TextEncoder().encode('{"b":9}'));
    const check = await mgr.check([usb]);
    expect(check.content).toBeDefined();
    if (!check.content) return;
    const out = await mgr.install(check.content);
    expect(out.status).toBe("failed");
    expect(store.staging).toBeNull();
    expect(store.discardCount).toBe(1);
    expect((await store.versions()).content).toBe("1.0.0");
    expect(store.contentFiles.size).toBe(0);
  });

  it("tampered file with different size fails too", async () => {
    const { store, mgr, usb } = setup();
    const ref = await addPack(usb, { key, version: "1.1.0" });
    usb.packs.get(ref)?.set("files/a.json", new TextEncoder().encode("short"));
    const out = await mgr.updateAll([usb]);
    expect(out[0]?.status).toBe("failed");
    expect((await store.versions()).content).toBe("1.0.0");
  });

  it("tampered manifest fails signature", async () => {
    const { mgr, usb } = setup();
    const ref = await addPack(usb, { key, version: "1.1.0" });
    const bytes = usb.packs.get(ref)?.get("manifest.json");
    if (!bytes) throw new Error("setup");
    const edited = new TextEncoder().encode(new TextDecoder().decode(bytes).replace("1.1.0", "9.9.9"));
    usb.packs.get(ref)?.set("manifest.json", edited);
    const r = await mgr.check([usb]);
    expect(r.content).toBeUndefined();
    const c = r.checks[0];
    expect(c?.ok).toBe(false);
    expect(!c?.ok && c?.reason).toMatch(/signature/);
  });

  it("unknown keyId is rejected", async () => {
    const { usb } = setup();
    const ref = await addPack(usb, { key: stranger, version: "1.1.0" });
    const c = await verifyPack(usb, ref, [key.trusted]);
    expect(c.ok).toBe(false);
    expect(!c.ok && c.reason).toMatch(/unknown signing key/);
  });

  it("known keyId but wrong key material is rejected", async () => {
    const { usb } = setup();
    const impostor = { ...stranger, keyId: "key-1" };
    const ref = await addPack(usb, { key: impostor, version: "1.1.0" });
    const c = await verifyPack(usb, ref, [key.trusted]);
    expect(!c.ok && c.reason).toMatch(/signature/);
  });

  it("second trusted key (rotation) works", async () => {
    const { store, mgr, usb } = setup();
    await addPack(usb, { key: key2, version: "1.1.0" });
    expect((await mgr.updateAll([usb]))[0]?.status).toBe("installed");
    expect((await store.versions()).content).toBe("1.1.0");
  });

  it("missing signature file fails cleanly", async () => {
    const { mgr, usb } = setup();
    const ref = await addPack(usb, { key, version: "1.1.0" });
    usb.packs.get(ref)?.delete("manifest.sig");
    const r = await mgr.check([usb]);
    expect(r.checks[0]?.ok).toBe(false);
  });

  it("refuses downgrade and equal version at install", async () => {
    const { store, mgr, usb } = setup();
    const ok = await mgr.check([usb]);
    expect(ok.content).toBeUndefined();
    for (const v of ["0.9.0", "1.0.0"]) {
      const ref = await addPack(usb, { key, version: v, packRef: `p-${v}` });
      const c = await verifyPack(usb, ref, [key.trusted]);
      if (!c.ok) throw new Error("setup");
      expect((await mgr.install(c)).status).toBe("failed");
    }
    expect((await store.versions()).content).toBe("1.0.0");
    expect((await mgr.check([usb])).content).toBeUndefined();
  });

  it("skips packs whose minAppVersion is too high", async () => {
    const { mgr, usb } = setup();
    await addPack(usb, { key, version: "1.1.0", minAppVersion: "0.3.0" });
    await addPack(usb, { key, version: "1.0.5", minAppVersion: "0.2.0" });
    const r = await mgr.check([usb]);
    expect(r.content?.manifest.version).toBe("1.0.5");
  });

  it("never touches an online source when disabled; uses it when enabled", async () => {
    const { mgr, usb, policy } = setup({ online: false });
    const online = new MemorySource("online", "Online");
    await addPack(online, { key, version: "2.0.0" });
    await addPack(usb, { key, version: "1.1.0" });
    const r = await mgr.check([online, usb]);
    expect(online.listCalls).toBe(0);
    expect(online.readCalls).toBe(0);
    expect(r.content?.manifest.version).toBe("1.1.0");
    policy.onlineUpdatesEnabled = true;
    const r2 = await mgr.check([online, usb]);
    expect(online.listCalls).toBe(1);
    expect(r2.content?.manifest.version).toBe("2.0.0");
  });

  it("install refuses an online candidate if policy was switched off", async () => {
    const { mgr, policy, store } = setup({ online: true });
    const online = new MemorySource("online", "Online");
    await addPack(online, { key, version: "2.0.0" });
    const r = await mgr.check([online]);
    policy.onlineUpdatesEnabled = false;
    if (!r.content) throw new Error("setup");
    const reads = online.readCalls;
    expect((await mgr.install(r.content)).status).toBe("failed");
    expect(online.readCalls).toBe(reads);
    expect((await store.versions()).content).toBe("1.0.0");
  });

  it("app pack schedules install with the manifest", async () => {
    const { store, mgr, usb } = setup();
    await addPack(usb, { key, kind: "app", version: "0.3.0", minAppVersion: "0.2.0" });
    const out = await mgr.updateAll([usb]);
    expect(out).toEqual([{ status: "installed", kind: "app", version: "0.3.0" }]);
    expect(store.scheduledApps).toHaveLength(1);
    expect(store.scheduledApps[0]).toMatchObject({ kind: "app", installer: "setup.exe", version: "0.3.0" });
    expect(store.stagedApps.get("0.3.0")?.has("setup.exe")).toBe(true);
  });

  it("updateAll installs content before app", async () => {
    const { mgr, usb } = setup();
    await addPack(usb, { key, kind: "app", version: "0.3.0" });
    await addPack(usb, { key, version: "1.1.0" });
    const out = await mgr.updateAll([usb]);
    expect(out.map((o) => (o.status === "installed" ? o.kind : o.status))).toEqual(["content", "app"]);
  });

  it("a source that throws on listPacks is ignored", async () => {
    const { mgr, usb } = setup();
    const broken = new MemorySource("usb", "broken");
    broken.listPacks = () => Promise.reject(new Error("unplugged"));
    await addPack(usb, { key, version: "1.1.0" });
    expect((await mgr.check([broken, usb])).content?.manifest.version).toBe("1.1.0");
  });

  it("malformed manifest in pack yields failed check", async () => {
    const { mgr, usb } = setup();
    await addPack(usb, { key, version: "1.1.0", tweak: (m) => { m.files = [{ path: "../x", sha256: "0".repeat(64), size: 1 }]; } });
    await addPack(usb, { key, version: "1.2.0", packRef: "b", tweak: (m) => { m.files = [{ path: "a", sha256: "bad", size: 1 }]; } });
    await addPack(usb, { key, kind: "app", version: "0.3.0", packRef: "c", tweak: (m) => { delete m.installer; } });
    const r = await mgr.check([usb]);
    expect(r.checks.every((c) => !c.ok)).toBe(true);
    expect(r.content).toBeUndefined();
    expect(r.app).toBeUndefined();
  });
});
