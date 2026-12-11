import type { LearnerProfile, LearnerStore, MemoryRecord } from "@saarthi/core";
import { invoke } from "@tauri-apps/api/core";
import { migrateProfiles, type StoredProfile } from "../services/store";
import { COMMANDS } from "./bridge-names";

/** LearnerStore over the encrypted SQLite store in the Rust shell. */
export class TauriLearnerStore implements LearnerStore {
  async listProfiles(): Promise<LearnerProfile[]> {
    const { profiles, migrated } = migrateProfiles(await invoke<StoredProfile[]>(COMMANDS.storeListProfiles));
    for (const profile of migrated) await this.saveProfile(profile);
    return profiles;
  }

  saveProfile(profile: LearnerProfile): Promise<void> {
    return invoke<void>(COMMANDS.storeSaveProfile, { profile });
  }

  deleteProfile(learnerId: string): Promise<void> {
    return invoke<void>(COMMANDS.storeDeleteProfile, { learnerId });
  }

  appendMemory(record: MemoryRecord): Promise<void> {
    return invoke<void>(COMMANDS.storeAppendMemory, { record });
  }

  listMemory(learnerId: string): Promise<MemoryRecord[]> {
    return invoke<MemoryRecord[]>(COMMANDS.storeListMemory, { learnerId });
  }

  deleteMemory(learnerId: string, recordId: string): Promise<void> {
    return invoke<void>(COMMANDS.storeDeleteMemory, { learnerId, recordId });
  }

  deleteAllMemory(learnerId: string): Promise<void> {
    return invoke<void>(COMMANDS.storeDeleteAllMemory, { learnerId });
  }
}
