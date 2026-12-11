import type { PackCheck } from "@saarthi/core";
import type { SkippedPack } from "./manager";
import { compareSemver } from "./semver";
import { REASON_BAD_SIGNATURE, REASON_BAD_SIGNATURE_ENCODING, REASON_UNKNOWN_KEY } from "./verify";

/** One clear status per pack found, for the facilitator's update screen. */
export type PackStatus =
  | "newer"
  | "current"
  | "older"
  | "bad-signature"
  | "unknown-key"
  | "invalid"
  | "needs-newer-app"
  | "not-for-this-app";

export interface PackReport {
  packRef: string;
  status: PackStatus;
  kind?: "content" | "app";
  /** Manifest id, e.g. "saarthi-content" or "saarthi-voice". */
  packId?: string;
  version?: string;
  /** The check, when it can be installed (status "newer"). */
  installable: boolean;
  /** Technical detail for the log or a "details" line; never the only explanation. */
  detail?: string;
}

export interface ClassifyContext {
  /** Installed version per pack id (lessons, voice and app each have their own). */
  installedByPackId: Record<string, string>;
  appVersion: string;
  skipped: SkippedPack[];
}

function failureStatus(reason: string): PackStatus {
  if (reason.startsWith(REASON_BAD_SIGNATURE) || reason.startsWith(REASON_BAD_SIGNATURE_ENCODING)) return "bad-signature";
  if (reason.startsWith(REASON_UNKNOWN_KEY)) return "unknown-key";
  return "invalid";
}

/** Same eligibility rules as `UpdateManager.check`, but keeps every pack and says why it is not offered. */
export function classifyChecks(checks: PackCheck[], context: ClassifyContext): PackReport[] {
  const skippedRefs = new Map(context.skipped.map((skipped) => [skipped.packRef, skipped.reason]));
  return checks.map((check): PackReport => {
    if (!check.ok) return { packRef: check.packRef, status: failureStatus(check.reason), installable: false, detail: check.reason };
    const { manifest, packRef } = check;
    const base = { packRef, kind: manifest.kind, packId: manifest.id, version: manifest.version, installable: false };
    const skipReason = skippedRefs.get(packRef);
    if (skipReason !== undefined) return { ...base, status: "not-for-this-app", detail: skipReason };
    const installedVersion = context.installedByPackId[manifest.id];
    if (installedVersion === undefined) return { ...base, status: "not-for-this-app", detail: manifest.id };
    const order = compareSemver(manifest.version, installedVersion);
    if (order < 0) return { ...base, status: "older" };
    if (order === 0) return { ...base, status: "current" };
    if (compareSemver(manifest.minAppVersion, context.appVersion) > 0) {
      return { ...base, status: "needs-newer-app", detail: manifest.minAppVersion };
    }
    return { ...base, status: "newer", installable: true };
  });
}
