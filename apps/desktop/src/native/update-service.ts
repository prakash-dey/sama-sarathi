import type { InstalledVersions, PackCheck, PackStore, TrustedKey, UpdateOutcome } from "@saarthi/core";
import { classifyChecks, UpdateManager, type PackReport, type UpdateTarget } from "@saarthi/updates";
import { CONTENT_PACK_ID, VOICE_PACK_ID } from "../config";
import { TRUSTED_KEYS } from "../trusted-keys";
import type { NativeRuntime } from "./ports";

export interface UpdateScan {
  manager: UpdateManager;
  installed: InstalledVersions;
  /** Installed voice pack version, when the shell has a voice pack store. */
  voiceVersion?: string;
  /** One entry per pack found, with a status the facilitator screen can explain. */
  reports: PackReport[];
  checks: PackCheck[];
}

/** Pinned production keys, plus the developer's own key in debug builds (the shell returns none in release). */
export async function trustedKeysFor(runtime: Pick<NativeRuntime, "devTrustedKeys">): Promise<TrustedKey[]> {
  return [...TRUSTED_KEYS, ...(await runtime.devTrustedKeys())];
}

/** True when packs can be installed at all (not in the browser build). */
export function updatesAvailable(runtime: Pick<NativeRuntime, "packStore">): boolean {
  return runtime.packStore !== null;
}

/**
 * Look for signed packs on USB drives (and online sources when the facilitator allowed it).
 * Returns null in the browser build, where nothing can be installed.
 */
/** Lessons and the app go through the main store; the voice pack has its own store when the shell provides one. */
export function updateTargets(runtime: Pick<NativeRuntime, "appPackId" | "voicePackStore">, packStore: PackStore): UpdateTarget[] {
  const targets: UpdateTarget[] = [
    { packId: CONTENT_PACK_ID, kind: "content", store: packStore },
    { packId: runtime.appPackId, kind: "app", store: packStore },
  ];
  if (runtime.voicePackStore) targets.push({ packId: VOICE_PACK_ID, kind: "content", store: runtime.voicePackStore });
  return targets;
}

async function createManager(runtime: NativeRuntime, packStore: PackStore, installed: InstalledVersions, onlineUpdatesEnabled: boolean): Promise<UpdateManager> {
  return new UpdateManager({
    trustedKeys: await trustedKeysFor(runtime),
    policy: () => ({ onlineUpdatesEnabled }),
    appVersion: installed.app,
    targets: updateTargets(runtime, packStore),
  });
}

export async function scanForUpdates(runtime: NativeRuntime, onlineUpdatesEnabled: boolean): Promise<UpdateScan | null> {
  const { packStore } = runtime;
  if (!packStore) return null;
  const installed = await packStore.versions();
  const manager = await createManager(runtime, packStore, installed, onlineUpdatesEnabled);
  const report = await manager.check(await runtime.updateSources());
  const voiceVersion = runtime.voicePackStore ? (await runtime.voicePackStore.versions()).content : undefined;
  const installedByPackId: Record<string, string> = { [CONTENT_PACK_ID]: installed.content, [runtime.appPackId]: installed.app };
  if (voiceVersion !== undefined) installedByPackId[VOICE_PACK_ID] = voiceVersion;
  const reports = classifyChecks(report.checks, { installedByPackId, appVersion: installed.app, skipped: report.skipped });
  return { manager, installed, ...(voiceVersion !== undefined ? { voiceVersion } : {}), reports, checks: report.checks };
}

/** Installs one pack from a scan. Only packs the scan marked installable are accepted. */
export async function installFromScan(scan: UpdateScan, packRef: string): Promise<UpdateOutcome> {
  const report = scan.reports.find((candidate) => candidate.packRef === packRef);
  const check = scan.checks.find((candidate) => candidate.packRef === packRef);
  if (!report?.installable || !check?.ok) return { status: "failed", reason: "this pack cannot be installed" };
  return scan.manager.install(check);
}

/** Re-activates the previous content version (one step). */
export async function rollBackContent(runtime: NativeRuntime, packId: string = CONTENT_PACK_ID): Promise<UpdateOutcome> {
  const { packStore } = runtime;
  if (!packStore) return { status: "failed", reason: "updates are not available here" };
  const manager = await createManager(runtime, packStore, await packStore.versions(), false);
  return manager.rollbackContent(packId);
}
