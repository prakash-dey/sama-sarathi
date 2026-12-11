import type { InstalledVersions, PackManifest, PackStore } from "@saarthi/core";
import { invoke } from "@tauri-apps/api/core";
import { COMMANDS, RELATIVE_PATH_HEADER, VOICE_PACK_COMMANDS } from "./bridge-names";

/** The commands one pack store root is reached through. */
export interface PackCommandNames {
  versions: string;
  beginStaging: string;
  writeStaged: string;
  commitContent: string;
  discardStaging: string;
  rollbackContent: string;
  /** Absent for stores that never carry an app installer (voice packs). */
  scheduleAppInstall?: string;
}

const CONTENT_PACK_COMMANDS: PackCommandNames = {
  versions: COMMANDS.packsVersions,
  beginStaging: COMMANDS.packsBeginStaging,
  writeStaged: COMMANDS.packsWriteStaged,
  commitContent: COMMANDS.packsCommitContent,
  discardStaging: COMMANDS.packsDiscardStaging,
  rollbackContent: COMMANDS.packsRollbackContent,
  scheduleAppInstall: COMMANDS.packsScheduleAppInstall,
};

const VOICE_PACK_COMMAND_NAMES: PackCommandNames = VOICE_PACK_COMMANDS;

/** PackStore over the atomic, directory-rename pack store in the Rust shell. */
export class TauriPackStore implements PackStore {
  constructor(private readonly commands: PackCommandNames = CONTENT_PACK_COMMANDS) {}

  /** The store for the "saarthi-voice" pack (models for speech), kept apart from content. */
  static forVoicePacks(): TauriPackStore {
    return new TauriPackStore(VOICE_PACK_COMMAND_NAMES);
  }

  versions(): Promise<InstalledVersions> {
    return invoke<InstalledVersions>(this.commands.versions);
  }

  beginStaging(manifest: PackManifest): Promise<void> {
    return invoke<void>(this.commands.beginStaging, { manifest });
  }

  /** File bytes go as the raw request body (no JSON number arrays); the path rides in a header. */
  writeStaged(relPath: string, bytes: Uint8Array): Promise<void> {
    return invoke<void>(this.commands.writeStaged, bytes, { headers: { [RELATIVE_PATH_HEADER]: encodeURIComponent(relPath) } });
  }

  commitContent(): Promise<void> {
    return invoke<void>(this.commands.commitContent);
  }

  discardStaging(): Promise<void> {
    return invoke<void>(this.commands.discardStaging);
  }

  rollbackContent(): Promise<void> {
    return invoke<void>(this.commands.rollbackContent);
  }

  scheduleAppInstall(manifest: PackManifest): Promise<void> {
    if (!this.commands.scheduleAppInstall) return Promise.reject(new Error("this pack store has no app installer"));
    return invoke<void>(this.commands.scheduleAppInstall, { manifest });
  }
}
