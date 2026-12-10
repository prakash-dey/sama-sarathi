import type { PackCheck, PackKind, PackStore, TrustedKey, UpdateOutcome, UpdatePolicy, UpdateSource } from "@saarthi/core";
import { sha256Hex } from "./crypto";
import { compareSemver } from "./semver";
import { verifyPack } from "./verify";

export interface UpdateManagerOptions {
  trustedKeys: TrustedKey[];
  store: PackStore;
  policy: () => UpdatePolicy;
  appVersion: string;
}

type OkCheck = PackCheck & { ok: true };

export class UpdateManager {
  constructor(private readonly options: UpdateManagerOptions) {}

  async check(sources: UpdateSource[]): Promise<{ checks: PackCheck[]; content?: OkCheck; app?: OkCheck }> {
    const allowOnline = this.options.policy().onlineUpdatesEnabled;
    const installed = await this.options.store.versions();
    const checks: PackCheck[] = [];
    for (const source of sources) {
      if (source.kind === "online" && !allowOnline) continue;
      let packRefs: string[];
      try {
        packRefs = await source.listPacks();
      } catch {
        continue; // unreadable source (e.g. USB removed): nothing to offer
      }
      for (const packRef of packRefs) checks.push(await verifyPack(source, packRef, this.options.trustedKeys));
    }
    const best: Partial<Record<PackKind, OkCheck>> = {};
    for (const check of checks) {
      if (!check.ok) continue;
      const manifest = check.manifest;
      const current = manifest.kind === "content" ? installed.content : installed.app;
      if (compareSemver(manifest.version, current) <= 0) continue;
      if (compareSemver(manifest.minAppVersion, this.options.appVersion) > 0) continue;
      const previous = best[manifest.kind];
      if (!previous || compareSemver(manifest.version, previous.manifest.version) > 0) best[manifest.kind] = check;
    }
    const result: { checks: PackCheck[]; content?: OkCheck; app?: OkCheck } = { checks };
    if (best.content) result.content = best.content;
    if (best.app) result.app = best.app;
    return result;
  }

  async install(candidate: OkCheck): Promise<UpdateOutcome> {
    const { store, trustedKeys, policy } = this.options;
    const { source, packRef } = candidate;
    if (source.kind === "online" && !policy().onlineUpdatesEnabled) {
      return { status: "failed", reason: "online updates are disabled" };
    }
    // Re-verify: never trust a check object that may be stale or forged.
    const fresh = await verifyPack(source, packRef, trustedKeys);
    if (!fresh.ok) return { status: "failed", reason: fresh.reason };
    const manifest = fresh.manifest;
    const installed = await store.versions();
    const current = manifest.kind === "content" ? installed.content : installed.app;
    if (compareSemver(manifest.version, current) <= 0) {
      return { status: "failed", reason: `version ${manifest.version} is not newer than installed ${current}` };
    }
    if (compareSemver(manifest.minAppVersion, this.options.appVersion) > 0) {
      return { status: "failed", reason: `pack needs app ${manifest.minAppVersion} or newer` };
    }
    let staging = false;
    try {
      await store.beginStaging(manifest);
      staging = true;
      for (const file of manifest.files) {
        const bytes = await source.readFile(packRef, `files/${file.path}`);
        if (bytes.length !== file.size) throw new Error(`size mismatch: ${file.path}`);
        if ((await sha256Hex(bytes)) !== file.sha256) throw new Error(`checksum mismatch: ${file.path}`);
        await store.writeStaged(file.path, bytes);
      }
      if (manifest.kind === "content") {
        await store.commitContent();
      } else {
        // The store takes ownership of the staged installer files here (the shell needs them on restart).
        await store.scheduleAppInstall(manifest);
      }
      staging = false;
      return { status: "installed", kind: manifest.kind, version: manifest.version };
    } catch (error) {
      if (staging) {
        try {
          await store.discardStaging();
        } catch {
          /* best effort */
        }
      }
      return { status: "failed", reason: error instanceof Error ? error.message : String(error) };
    }
  }

  async updateAll(sources: UpdateSource[]): Promise<UpdateOutcome[]> {
    const { content, app } = await this.check(sources);
    const outcomes: UpdateOutcome[] = [];
    if (content) outcomes.push(await this.install(content));
    if (app) outcomes.push(await this.install(app));
    if (outcomes.length === 0) outcomes.push({ status: "up-to-date" });
    return outcomes;
  }

  async rollbackContent(): Promise<UpdateOutcome> {
    const store = this.options.store;
    const versions = await store.versions();
    if (!versions.previousContent) return { status: "failed", reason: "no previous content version to roll back to" };
    try {
      await store.rollbackContent();
      const after = await store.versions();
      return { status: "installed", kind: "content", version: after.content };
    } catch (error) {
      return { status: "failed", reason: error instanceof Error ? error.message : String(error) };
    }
  }
}
