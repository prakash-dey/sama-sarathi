import { learnerOverview, stuckPoints, type LearnerOverview, type LearnerProfile, type MemoryRecord, type StuckPoint } from "@saarthi/core";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useApp } from "../app-context";

export interface CentreData {
  loaded: boolean;
  profiles: LearnerProfile[];
  memoryByLearner: Record<string, MemoryRecord[]>;
  overviews: LearnerOverview[];
  /** Help-needed counts across all learners (anonymous: no learner is named). */
  stuck: StuckPoint[];
  reload(): Promise<void>;
}

/** All learners and their memory, loaded for the facilitator's screens. */
export function useCentreData(): CentreData {
  const { store } = useApp();
  const [loaded, setLoaded] = useState(false);
  const [profiles, setProfiles] = useState<LearnerProfile[]>([]);
  const [memoryByLearner, setMemoryByLearner] = useState<Record<string, MemoryRecord[]>>({});

  const reload = useCallback(async () => {
    const stored = await store.listProfiles();
    const memory: Record<string, MemoryRecord[]> = {};
    for (const profile of stored) memory[profile.id] = await store.listMemory(profile.id);
    setProfiles(stored);
    setMemoryByLearner(memory);
    setLoaded(true);
  }, [store]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const overviews = useMemo(() => profiles.map((profile) => learnerOverview(profile, memoryByLearner[profile.id] ?? [])), [profiles, memoryByLearner]);
  const stuck = useMemo(() => stuckPoints(Object.values(memoryByLearner).flat()), [memoryByLearner]);
  return { loaded, profiles, memoryByLearner, overviews, stuck, reload };
}
