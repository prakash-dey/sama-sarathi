import type { InstalledVersions, PackCheck, PackKind, PackManifest, PackStore, TrustedKey, UpdateOutcome, UpdatePolicy, UpdateSource } from "@saarthi/core";
import { sha256Hex } from "./crypto";
import { compareSemver } from "./semver";
import { verifyPack } from "./verify";

/** One kind of pack the app accepts, and where it is installed. */
export interface UpdateTarget {
  /** Manifest `id` this target accepts, e.g. "saarthi-content", "saarthi-voice", "saarthi-app-windows11-x64". */
  packId: string;
  kind: PackKind;
  /** Content targets install into their own store (the voice pack has a separate one); app targets hand the installer to it. */
  store: PackStore;
}

export interface UpdateManagerOptions {
  trustedKeys: TrustedKey[];
  policy: () => UpdatePolicy;
  appVersion: string;
  /** Pack ids this app installs. A verified pack whose id is not listed is reported as not for this app. */
  targets: UpdateTarget[];
}

/** A verified pack that must not be offered, and why. */
export interface SkippedPack {
  packRef: string;
  reason: string;
}

export interface CheckReport {
  checks: PackCheck[];
  /** Best installable candidate per target, by pack id. */
  best: Record<string, OkCheck>;
  skipped: SkippedPack[];
}

type OkCheck = PackCheck & { ok: true };

/** The installed version this target is compared against. */
function installedVersionFor(target: UpdateTarget, installed: InstalledVersions): string {
  return target.kind === "content" ? installed.content : installed.app;
}

export class UpdateManager {
  constructor(private readonly options: UpdateManagerOptions) {}

  private targetFor(manifest: PackManifest): UpdateTarget | undefined {
    return this.options.targets.find((target) => target.packId === manifest.id && target.kind === manifest.kind);
  }

  async check(sources: UpdateSource[]): Promise<CheckReport> {
    const allowOnline = this.options.policy().onlineUpdatesEnabled;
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
    const best: Record<string, OkCheck> = {};
    const skipped: SkippedPack[] = [];
    for (const check of checks) {
      if (!check.ok) continue;
      const manifest = check.manifest;
      const target = this.targetFor(manifest);
      if (!target) {
        skipped.push({ packRef: check.packRef, reason: `pack ${manifest.id} is not for this app` });
        continue;
      }
      const installed = await target.store.versions();
      if (compareSemver(manifest.version, installedVersionFor(target, installed)) <= 0) continue;
      if (compareSemver(manifest.minAppVersion, this.options.appVersion) > 0) continue;
      const previous = best[target.packId];
      if (!previous || compareSemver(manifest.version, previous.manifest.version) > 0) best[target.packId] = check;
    }
    return { checks, best, skipped };
  }

  async install(candidate: OkCheck): Promise<UpdateOutcome> {
    const { trustedKeys, policy } = this.options;
    const { source, packRef } = candidate;
    if (source.kind === "online" && !policy().onlineUpdatesEnabled) {
      return { status: "failed", reason: "online updates are disabled" };
    }
    // Re-verify: never trust a check object that may be stale or forged.
    const fresh = await verifyPack(source, packRef, trustedKeys);
    if (!fresh.ok) return { status: "failed", reason: fresh.reason };
    const manifest = fresh.manifest;
    const target = this.targetFor(manifest);
    if (!target) return { status: "failed", reason: `pack ${manifest.id} is not for this app` };
    const { store } = target;
    const installed = await store.versions();
    const current = installedVersionFor(target, installed);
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
    const { best } = await this.check(sources);
    const outcomes: UpdateOutcome[] = [];
    // Content and voice before the app, so a failing app step does not block lessons.
    const ordered = this.options.targets.filter((target) => best[target.packId]).sort((first, second) => Number(first.kind === "app") - Number(second.kind === "app"));
    for (const target of ordered) {
      const candidate = best[target.packId];
      if (candidate) outcomes.push(await this.install(candidate));
    }
    if (outcomes.length === 0) outcomes.push({ status: "up-to-date" });
    return outcomes;
  }

  /** Roll one content target back one step; defaults to the first content target (the lessons). */
  async rollbackContent(packId?: string): Promise<UpdateOutcome> {
    const target = this.options.targets.find((candidate) => candidate.kind === "content" && (packId === undefined || candidate.packId === packId));
    if (!target) return { status: "failed", reason: "no such content pack" };
    const { store } = target;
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
