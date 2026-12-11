import { describe, expect, it } from "vitest";
import { MASCOT_MOODS, resolveMascotMood, scenarioMood, taskMood } from "./mascot-mood";

const QUIET = { screenMood: null, listening: false, speaking: false } as const;

describe("resolveMascotMood", () => {
  it("is idle when nothing happens and speaking while the voice plays", () => {
    expect(resolveMascotMood(QUIET)).toBe("idle");
    expect(resolveMascotMood({ ...QUIET, speaking: true })).toBe("speaking");
  });
  it("listens while the talk button is held, even over a screen mood", () => {
    expect(resolveMascotMood({ ...QUIET, listening: true, speaking: true })).toBe("listening");
    expect(resolveMascotMood({ screenMood: "concerned", listening: true, speaking: false })).toBe("listening");
  });
  it("lets the screen's mood beat plain speaking, so face and words agree", () => {
    expect(resolveMascotMood({ screenMood: "concerned", listening: false, speaking: true })).toBe("concerned");
  });
  it("keeps sleeping while watching is paused", () => {
    expect(resolveMascotMood({ screenMood: "sleeping", listening: true, speaking: true })).toBe("sleeping");
  });
  it("knows exactly seven moods", () => {
    expect([...MASCOT_MOODS]).toEqual(["idle", "listening", "thinking", "speaking", "celebrating", "concerned", "sleeping"]);
  });
});

describe("scenarioMood", () => {
  const base = { ruko: false, finished: false, badgeEarned: false, lastAnswerUnsafe: false, choosing: false };
  it("is concerned at Ruko and after an unsafe answer until the next choice", () => {
    expect(scenarioMood({ ...base, ruko: true })).toBe("concerned");
    expect(scenarioMood({ ...base, lastAnswerUnsafe: true })).toBe("concerned");
    expect(scenarioMood({ ...base, lastAnswerUnsafe: true, choosing: true })).toBeNull();
  });
  it("celebrates a badge and is concerned about a missed one", () => {
    expect(scenarioMood({ ...base, finished: true, badgeEarned: true })).toBe("celebrating");
    expect(scenarioMood({ ...base, finished: true })).toBe("concerned");
  });
  it("has no opinion otherwise", () => {
    expect(scenarioMood(base)).toBeNull();
  });
});

describe("taskMood", () => {
  const base = { paused: false, confirmingRisk: false, finishedOk: false, checking: false };
  it("maps each task state to a face", () => {
    expect(taskMood({ ...base, paused: true, checking: true })).toBe("sleeping");
    expect(taskMood({ ...base, confirmingRisk: true })).toBe("concerned");
    expect(taskMood({ ...base, finishedOk: true })).toBe("celebrating");
    expect(taskMood({ ...base, checking: true })).toBe("thinking");
    expect(taskMood(base)).toBeNull();
  });
});
