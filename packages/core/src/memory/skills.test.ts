import { describe, expect, test } from "vitest";
import type { MemoryItem, MemoryRecord, ScenarioResult } from "../types";
import {
  forgetOlderThan,
  isScenarioUnlocked,
  lastUnfinished,
  scenarioProgress,
  summariseSkills,
} from "./skills";

let counter = 0;
function makeRecord(at: string, item: MemoryItem): MemoryRecord {
  return { id: `r${counter++}`, learnerId: "L", at, item };
}
const done = (taskId: string, unaided: boolean): MemoryItem => ({
  kind: "taskDone",
  taskId,
  vars: {},
  unaided,
});
function makeResult(scenarioId: string, overrides: Partial<ScenarioResult> = {}): ScenarioResult {
  return {
    scenarioId,
    attempt: 1,
    practisePassed: false,
    firstTrySafe: 0,
    firstTryTotal: 0,
    hintsUsed: 0,
    skipped: false,
    ...overrides,
  };
}

describe("summariseSkills", () => {
  test("returns empty for no records", () => {
    expect(summariseSkills([])).toEqual([]);
  });
  test("counts trailing unaided streak ordered by time, not array order", () => {
    const records = [
      makeRecord("2026-01-03", done("b", true)),
      makeRecord("2026-01-01", done("b", true)),
      makeRecord("2026-01-02", done("b", false)),
      makeRecord("2026-01-04", done("b", true)),
    ];
    // chronological: true,false,true,true -> streak 2
    expect(summariseSkills(records)).toEqual([
      { taskId: "b", timesDone: 4, unaidedStreak: 2, learned: false },
    ]);
  });
  test("marks learned at 3 unaided in a row and sorts by taskId", () => {
    const records = [
      makeRecord("2026-01-01", done("z", true)),
      makeRecord("2026-01-02", done("a", true)),
      makeRecord("2026-01-03", done("a", true)),
      makeRecord("2026-01-04", done("a", true)),
      makeRecord("2026-01-05", { kind: "question", text: "q" }),
    ];
    const out = summariseSkills(records);
    expect(out.map((skill) => skill.taskId)).toEqual(["a", "z"]);
    expect(out[0]).toEqual({ taskId: "a", timesDone: 3, unaidedStreak: 3, learned: true });
    expect(out[1]?.learned).toBe(false);
  });
  test("a trailing aided run resets the streak to 0", () => {
    const records = [
      makeRecord("2026-01-01", done("a", true)),
      makeRecord("2026-01-02", done("a", true)),
      makeRecord("2026-01-03", done("a", true)),
      makeRecord("2026-01-04", done("a", false)),
    ];
    expect(summariseSkills(records)[0]).toMatchObject({ unaidedStreak: 0, learned: false });
  });
});

describe("lastUnfinished", () => {
  test("null when nothing", () => {
    expect(lastUnfinished([])).toBeNull();
  });
  test("returns the latest lastSession with task and step", () => {
    const records = [
      makeRecord("2026-01-01", { kind: "lastSession", taskId: "a", stepIndex: 1 }),
      makeRecord("2026-01-03", { kind: "lastSession", taskId: "b", stepIndex: 4 }),
      makeRecord("2026-01-02", { kind: "lastSession", taskId: "c", stepIndex: 2 }),
      makeRecord("2026-01-04", { kind: "lastSession", scenarioId: "s1" }),
    ];
    expect(lastUnfinished(records)).toEqual({ taskId: "b", stepIndex: 4 });
  });
  test("null if the task was finished at or after that session", () => {
    const at = "2026-01-03";
    expect(
      lastUnfinished([
        makeRecord(at, { kind: "lastSession", taskId: "b", stepIndex: 4 }),
        makeRecord(at, done("b", true)),
      ]),
    ).toBeNull();
  });
  test("still returned if the taskDone was earlier", () => {
    expect(
      lastUnfinished([
        makeRecord("2026-01-01", done("b", true)),
        makeRecord("2026-01-02", { kind: "lastSession", taskId: "b", stepIndex: 0 }),
      ]),
    ).toEqual({ taskId: "b", stepIndex: 0 });
  });
});

describe("scenarioProgress", () => {
  test("separates completed and passed, ignoring skipped for completed", () => {
    const records = [
      makeRecord("2026-01-01", { kind: "scenario", result: makeResult("s1", { practisePassed: true }) }),
      makeRecord("2026-01-02", { kind: "scenario", result: makeResult("s2") }),
      makeRecord("2026-01-03", { kind: "scenario", result: makeResult("s3", { skipped: true }) }),
      makeRecord("2026-01-04", { kind: "scenario", result: makeResult("s1") }),
    ];
    const progress = scenarioProgress(records);
    expect(progress.completed.sort()).toEqual(["s1", "s2"]);
    expect(progress.passed).toEqual(["s1"]);
  });
});

describe("isScenarioUnlocked", () => {
  const list = [
    { id: "s1", number: 1 },
    { id: "s2", number: 2 },
    { id: "s3", number: 3 },
  ];
  test("number 1 always unlocked", () => {
    expect(isScenarioUnlocked(list, [], "s1")).toBe(true);
  });
  test("n unlocked iff n-1 passed", () => {
    expect(isScenarioUnlocked(list, [], "s2")).toBe(false);
    expect(isScenarioUnlocked(list, ["s1"], "s2")).toBe(true);
    expect(isScenarioUnlocked(list, ["s1"], "s3")).toBe(false);
    expect(isScenarioUnlocked(list, ["s2"], "s3")).toBe(true);
  });
  test("unknown scenario is locked", () => {
    expect(isScenarioUnlocked(list, ["s1"], "nope")).toBe(false);
  });
});

describe("forgetOlderThan", () => {
  const now = new Date("2026-06-01T00:00:00Z");
  test("keeps recent records and old skill inputs, drops old transient ones", () => {
    const old = "2026-01-01T00:00:00Z";
    const fresh = "2026-05-30T00:00:00Z";
    const records = [
      makeRecord(old, { kind: "question", text: "q" }),
      makeRecord(old, { kind: "struggle", taskId: "a", stepId: "s" }),
      makeRecord(old, { kind: "lastSession", taskId: "a", stepIndex: 1 }),
      makeRecord(old, { kind: "taskDone", taskId: "a", vars: { name: "secret" }, unaided: true }),
      makeRecord(old, { kind: "scenario", result: makeResult("s1") }),
      makeRecord(old, { kind: "quiz", quizId: "pre", score: 1, total: 2, answers: [] }),
      makeRecord(fresh, { kind: "question", text: "q2" }),
    ];
    const kept = forgetOlderThan(records, now, 30).map((record) => record.item.kind);
    expect(kept).toEqual(["taskDone", "scenario", "quiz", "question"]);
  });
  test("strips vars from old taskDone without mutating input; keeps recent vars", () => {
    const oldRec = makeRecord("2026-01-01T00:00:00Z", {
      kind: "taskDone",
      taskId: "a",
      vars: { name: "secret" },
      unaided: true,
    });
    const freshRec = makeRecord("2026-05-30T00:00:00Z", {
      kind: "taskDone",
      taskId: "a",
      vars: { name: "keep" },
      unaided: false,
    });
    const kept = forgetOlderThan([oldRec, freshRec], now, 30);
    expect(kept[0]?.item).toEqual({ kind: "taskDone", taskId: "a", vars: {}, unaided: true });
    expect(kept[0]).not.toBe(oldRec);
    expect(kept[1]).toBe(freshRec);
    expect(oldRec.item).toMatchObject({ vars: { name: "secret" } });
  });
  test("does not mutate the input", () => {
    const records = [makeRecord("2020-01-01T00:00:00Z", { kind: "question", text: "q" })];
    forgetOlderThan(records, now, 1);
    expect(records).toHaveLength(1);
  });
});
