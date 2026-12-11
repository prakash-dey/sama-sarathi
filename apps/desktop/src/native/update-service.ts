import type { PackCheck } from "@saarthi/core";
import { UpdateManager } from "@saarthi/updates";
import { TRUSTED_KEYS } from "../trusted-keys";
import type { NativeRuntime } from "./ports";

export interface UsbUpdateCheck {
  checks: PackCheck[];
  /** Pass a passing check to `manager.install` to apply it. */
  manager: UpdateManager;
}

let configuredRuntime: NativeRuntime | null = null;

/** Called once at startup. In the browser build there is no pack store, so updates stay off. */
export function configureUpdates(runtime: NativeRuntime): void {
  configuredRuntime = runtime.packStore ? runtime : null;
  if (configuredRuntime && TRUSTED_KEYS.length === 0) {
    console.warn("No trusted update keys are configured: every update pack will be refused (see src/trusted-keys.ts).");
  }
}

/**
 * Look for signed packs on USB drives. Exported for the facilitator screen (M5); no UI uses it yet.
 * Returns null when updates are unavailable (browser build). With no trusted keys every pack fails verification.
 */
export async function checkForUsbUpdates(): Promise<UsbUpdateCheck | null> {
  const runtime = configuredRuntime;
  if (!runtime?.packStore) return null;
  const installed = await runtime.packStore.versions();
  const manager = new UpdateManager({
    trustedKeys: TRUSTED_KEYS,
    store: runtime.packStore,
    // Online updates are a facilitator setting that does not exist yet (M5): USB only.
    policy: () => ({ onlineUpdatesEnabled: false }),
    appVersion: installed.app,
  });
  const result = await manager.check(await runtime.updateSources());
  return { checks: result.checks, manager };
}
