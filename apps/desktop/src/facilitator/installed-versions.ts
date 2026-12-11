import type { InstalledVersions } from "@saarthi/core";
import { BROWSER_APP_VERSION } from "../config";
import type { ContentBundle } from "../content-bundle";
import type { NativeRuntime } from "../native/ports";

/** Versions to show and to write into exports. The browser build has no installer, so it reports "web". */
export async function installedVersions(runtime: Pick<NativeRuntime, "packStore">, content: Pick<ContentBundle, "version">): Promise<InstalledVersions> {
  if (runtime.packStore) return runtime.packStore.versions();
  return { app: BROWSER_APP_VERSION, content: content.version };
}
