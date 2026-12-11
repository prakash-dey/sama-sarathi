import type { InstalledVersions, PackManifest, PackStore } from "@saarthi/core";
import { invoke } from "@tauri-apps/api/core";
import { COMMANDS, RELATIVE_PATH_HEADER } from "./bridge-names";

/** PackStore over the atomic, directory-rename pack store in the Rust shell. */
export class TauriPackStore implements PackStore {
  versions(): Promise<InstalledVersions> {
    return invoke<InstalledVersions>(COMMANDS.packsVersions);
  }

  beginStaging(manifest: PackManifest): Promise<void> {
    return invoke<void>(COMMANDS.packsBeginStaging, { manifest });
  }

  /** File bytes go as the raw request body (no JSON number arrays); the path rides in a header. */
  writeStaged(relPath: string, bytes: Uint8Array): Promise<void> {
    return invoke<void>(COMMANDS.packsWriteStaged, bytes, { headers: { [RELATIVE_PATH_HEADER]: encodeURIComponent(relPath) } });
  }

  commitContent(): Promise<void> {
    return invoke<void>(COMMANDS.packsCommitContent);
  }

  discardStaging(): Promise<void> {
    return invoke<void>(COMMANDS.packsDiscardStaging);
  }

  rollbackContent(): Promise<void> {
    return invoke<void>(COMMANDS.packsRollbackContent);
  }

  scheduleAppInstall(manifest: PackManifest): Promise<void> {
    return invoke<void>(COMMANDS.packsScheduleAppInstall, { manifest });
  }
}
