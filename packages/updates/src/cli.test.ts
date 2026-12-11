import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, test } from "vitest";
import type { UpdateSource } from "@saarthi/core";
import { base64ToBytes } from "./crypto";
import { UpdateManager } from "./manager";
import { MemoryPackStore } from "./memory";
import { CONTENT_PACK_ID, standardTargets } from "./test-helpers";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const script = join(repoRoot, "scripts/pack.mjs");
const tempDirectory = mkdtempSync(join(tmpdir(), "saarthi-pack-"));
afterAll(() => rmSync(tempDirectory, { recursive: true, force: true }));

const run = (...args: string[]) => execFileSync("node", [script, ...args], { encoding: "utf8" });

/** Small fs-backed UpdateSource: every subfolder of `root` is a pack. */
function fsSource(root: string): UpdateSource {
  return {
    kind: "usb",
    label: "fs",
    async listPacks() { return readdirSync(root).filter((entry) => statSync(join(root, entry)).isDirectory()); },
    async readFile(packRef, relativePath) { return new Uint8Array(readFileSync(join(root, packRef, ...relativePath.split("/")))); },
  };
}

describe("pack.mjs CLI <-> runtime", () => {
  const input = join(tempDirectory, "in");
  mkdirSync(join(input, "scenarios"), { recursive: true });
  mkdirSync(join(input, "tasks"), { recursive: true });
  writeFileSync(join(input, "scenarios/one.json"), '{"id":"one"}');
  writeFileSync(join(input, "tasks/t.json"), '{"id":"t"}');
  writeFileSync(join(input, "ignored.txt"), "not included");

  const out = run("keygen", "--out", join(tempDirectory, "keys/dev"));
  const keyId = /keyId: ([0-9a-f]{16})/.exec(out)?.[1] ?? "";
  const publicKey = base64ToBytes(readFileSync(join(tempDirectory, "keys/dev.pub"), "utf8"));
  const packs = join(tempDirectory, "dist/packs");
  run("build", "--kind", "content", "--id", "saarthi-content", "--version", "1.1.0", "--min-app", "0.1.0",
    "--in", input, "--include", "scenarios,tasks", "--key", join(tempDirectory, "keys/dev.key"), "--out", packs);

  const updateManager = (store: MemoryPackStore, key = publicKey) =>
    new UpdateManager({ trustedKeys: [{ keyId, publicKey: key }], targets: standardTargets(store, "saarthi-app-windows11-x64"), policy: () => ({ onlineUpdatesEnabled: false }), appVersion: "0.1.0" });

  test("keygen prints a 16-hex keyId used in the manifest", () => {
    expect(keyId).toHaveLength(16);
    expect(JSON.parse(readFileSync(join(packs, "saarthi-content-1.1.0/manifest.json"), "utf8")).keyId).toBe(keyId);
  });

  test("CLI verify passes on the fresh pack", () => {
    expect(run("verify", join(packs, "saarthi-content-1.1.0"), "--pub", join(tempDirectory, "keys/dev.pub"))).toMatch(/^OK/);
  });

  test("runtime installs the CLI-built pack", async () => {
    const store = new MemoryPackStore({ content: "1.0.0", app: "0.1.0" });
    const outcomes = await updateManager(store).updateAll([fsSource(packs)]);
    expect(outcomes).toEqual([{ status: "installed", kind: "content", version: "1.1.0" }]);
    expect([...store.contentFiles.keys()].sort()).toEqual(["scenarios/one.json", "tasks/t.json"]);
  });

  test("runtime rejects a pack signed by a different key", async () => {
    const other = join(tempDirectory, "keys/other");
    run("keygen", "--out", other);
    const store = new MemoryPackStore({ content: "1.0.0", app: "0.1.0" });
    const otherPub = base64ToBytes(readFileSync(`${other}.pub`, "utf8"));
    const result = await updateManager(store, otherPub).check([fsSource(packs)]);
    expect(result.best[CONTENT_PACK_ID]).toBeUndefined();
  });

  test("CLI builds an app pack that the runtime schedules", async () => {
    const installer = join(tempDirectory, "setup.exe");
    writeFileSync(installer, "fake-installer");
    run("build", "--kind", "app", "--id", "saarthi-app-windows11-x64", "--version", "0.2.0", "--min-app", "0.1.0",
      "--in", input, "--include", "tasks", "--installer", installer, "--key", join(tempDirectory, "keys/dev.key"), "--out", join(tempDirectory, "apppacks"));
    const store = new MemoryPackStore({ content: "1.0.0", app: "0.1.0" });
    expect(await updateManager(store).updateAll([fsSource(join(tempDirectory, "apppacks"))])).toEqual([{ status: "installed", kind: "app", version: "0.2.0" }]);
    expect(store.scheduledApps[0]?.installer).toBe("installer/setup.exe");
  });

  test("tampered file: CLI verify exits 1 and runtime refuses", async () => {
    const packDirectory = join(packs, "saarthi-content-1.1.0");
    writeFileSync(join(packDirectory, "files/tasks/t.json"), '{"id":"evil"}');
    const result = spawnSync("node", [script, "verify", packDirectory, "--pub", join(tempDirectory, "keys/dev.pub")], { encoding: "utf8" });
    expect(result.status).toBe(1);
    const store = new MemoryPackStore({ content: "1.0.0", app: "0.1.0" });
    expect((await updateManager(store).updateAll([fsSource(packs)]))[0]?.status).toBe("failed");
    expect((await store.versions()).content).toBe("1.0.0");
  });
});
