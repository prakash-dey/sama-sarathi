import type { LearnerProfile, MemoryRecord } from "@saarthi/core";
import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_PREFS } from "../config";
import { getActiveLearnerId, hashPin, LocalLearnerStore, setActiveLearnerId } from "./store";

const profile = (id: string, name: string): LearnerProfile => ({
  id,
  name,
  avatar: "owl",
  prefs: DEFAULT_PREFS,
  createdAt: "2026-01-01T00:00:00.000Z",
  code: `L-${id}`,
  allowFacilitatorDetail: false,
});
const record = (id: string, learnerId: string): MemoryRecord => ({
  id,
  learnerId,
  at: "2026-01-02T00:00:00.000Z",
  item: { kind: "question", text: "how to copy" },
});

describe("LocalLearnerStore", () => {
  beforeEach(() => window.localStorage.clear());

  it("round-trips profiles and memory, keyed per learner", async () => {
    const store = new LocalLearnerStore();
    await store.saveProfile(profile("a", "Asha"));
    await store.saveProfile(profile("b", "Bela"));
    await store.saveProfile({ ...profile("a", "Asha"), name: "Asha D" });
    await store.appendMemory(record("m1", "a"));
    await store.appendMemory(record("m2", "b"));
    expect((await store.listProfiles()).map((entry) => entry.name)).toEqual(["Asha D", "Bela"]);
    expect(await store.listMemory("a")).toEqual([record("m1", "a")]);
    await store.deleteMemory("a", "m1");
    expect(await store.listMemory("a")).toEqual([]);
    expect(await store.listMemory("b")).toHaveLength(1);
    await store.deleteAllMemory("b");
    expect(await store.listMemory("b")).toEqual([]);
  });

  it("deleteProfile removes the profile and all its memory", async () => {
    const store = new LocalLearnerStore();
    await store.saveProfile(profile("a", "Asha"));
    await store.appendMemory(record("m1", "a"));
    setActiveLearnerId("a");
    await store.deleteProfile("a");
    expect(await store.listProfiles()).toEqual([]);
    expect(await store.listMemory("a")).toEqual([]);
    expect(window.localStorage.getItem("saarthi:v1:memory:a")).toBeNull();
    expect(getActiveLearnerId()).toBeNull();
  });

  it("hashes a PIN to SHA-256 hex and never returns the PIN", async () => {
    const hash = await hashPin("1234");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain("1234");
    expect(await hashPin("1234")).toBe(hash);
    expect(await hashPin("4321")).not.toBe(hash);
  });
});
