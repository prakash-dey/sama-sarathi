import { invoke } from "@tauri-apps/api/core";
import { COMMANDS } from "./bridge-names";
import type { ActiveContentFiles, ContentFeed } from "./ports";

/** Reads the active installed content pack through the shell (JSON files only, size-capped there). */
export class TauriContentFeed implements ContentFeed {
  readActive(): Promise<ActiveContentFiles | null> {
    return invoke<ActiveContentFiles | null>(COMMANDS.contentReadActive);
  }
}
