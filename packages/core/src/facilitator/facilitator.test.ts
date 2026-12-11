import { describe, expect, test } from "vitest";
import type { LearnerProfile, MemoryItem, MemoryRecord, ScenarioResult } from "../types";
import { buildAnonymisedExport, buildNamesFile } from "./export";
import { learnerOverview, stuckPoints } from "./overview";

let counter = 0;
function record(learnerId: string, at: string, item: MemoryItem): MemoryRecord {
  return { id: `r${counter++}`, learnerId, at, item };
}
function result(overrides: Partial<ScenarioResult>): MemoryItem {
  return {
    kind: "scenario",
    result: { scenarioId: "s01", attempt: 1, practisePassed: false, firstTrySafe: 0, firstTryTotal: 0, hintsUsed: 0, skipped: false, ...overrides },
  };
}
function profile(overrides: Partial<LearnerProfile> = {}): LearnerProfile {
  return {
    id: "l1",
    name: "Asha",
    avatar: "cat",
    prefs: { lang: "hi", voiceRate: 1, textScale: 1, audio: true, highContrast: false },
    createdAt: "2026-03-15T08:00:00.000Z",
    code: "L-AAAA",
    allowFacilitatorDetail: false,
    ...overrides,
  };
}
const taskDone = (taskId: string, unaided: boolean): MemoryItem => ({ kind: "taskDone", taskId, vars: {}, unaided });
const help = (taskId: string, stepIndex: number): MemoryItem => ({ kind: "stepHelp", taskId, stepIndex, reason: "hint" });

const asha = [
  record("l1", "2026-03-16T10:00:00Z", result({ scenarioId: "s01", attempt: 1, practisePassed: true, firstTrySafe: 3, firstTryTotal: 4 })),
  record("l1", "2026-03-17T10:00:00Z", result({ scenarioId: "s06", attempt: 1, practisePassed: false, firstTrySafe: 1, firstTryTotal: 4 })),
  record("l1", "2026-03-18T10:00:00Z", result({ scenarioId: "s06", attempt: 2, practisePassed: true, firstTrySafe: 4, firstTryTotal: 4 })),
  record("l1", "2026-03-19T10:00:00Z", result({ scenarioId: "s07", attempt: 1, skipped: true, firstTrySafe: 0, firstTryTotal: 2 })),
  record("l1", "2026-03-20T10:00:00Z", { kind: "quiz", quizId: "pre", score: 4, total: 10, answers: [] }),
  record("l1", "2026-03-25T10:00:00Z", { kind: "quiz", quizId: "post", score: 8, total: 10, answers: [] }),
  record("l1", "2026-03-21T10:00:00Z", taskDone("files.create-folder", true)),
  record("l1", "2026-03-22T10:00:00Z", taskDone("files.create-folder", true)),
  record("l1", "2026-03-23T10:00:00Z", taskDone("files.create-folder", true)),
  record("l1", "2026-03-24T10:00:00Z", taskDone("files.rename-file", false)),
  record("l1", "2026-03-24T11:00:00Z", help("files.rename-file", 2)),
  record("l1", "2026-03-24T12:00:00Z", { kind: "question", text: "how do I print", matchedTaskId: undefined }),
];

describe("buildAnonymisedExport", () => {
  test("uses codes not names and computes the metrics", () => {
    const exported = buildAnonymisedExport({ centreName: "Pune Centre" }, [profile()], { l1: asha }, { app: "0.1.0", content: "1.0.0" }, new Date("2026-04-01T00:00:00Z"));
    expect(exported).toMatchObject({ format: 1, centreName: "Pune Centre", exportedAt: "2026-04-01T00:00:00.000Z", appVersion: "0.1.0", contentVersion: "1.0.0" });
    expect(exported.learners).toEqual([
      {
        code: "L-AAAA",
        createdMonth: "2026-03",
        scenariosPassed: 2,
        scenariosCompleted: 2,
        firstAttemptSafeRate: 4 / 8,
        repeatAttemptSafeRate: 1,
        preQuizScore: 4,
        postQuizScore: 8,
        quizTotal: 10,
        tasksDone: 2,
        tasksLearned: 1,
        stepHelpCount: 1,
      },
    ]);
    expect(JSON.stringify(exported)).not.toContain("Asha");
    expect(JSON.stringify(exported)).not.toContain("how do I print");
  });

  test("a learner with no activity has null rates and zero counts", () => {
    const exported = buildAnonymisedExport({ centreName: "C" }, [profile({ id: "l2", code: "L-BBBB" })], {}, { app: "a", content: "c" }, new Date(0));
    expect(exported.learners[0]).toMatchObject({ firstAttemptSafeRate: null, repeatAttemptSafeRate: null, preQuizScore: null, postQuizScore: null, quizTotal: 0, tasksDone: 0, stepHelpCount: 0 });
  });

  test("learners are ordered by code", () => {
    const exported = buildAnonymisedExport({ centreName: "C" }, [profile({ id: "b", code: "L-ZZZZ" }), profile({ id: "a", code: "L-AAAA" })], {}, { app: "a", content: "c" }, new Date(0));
    expect(exported.learners.map((learner) => learner.code)).toEqual(["L-AAAA", "L-ZZZZ"]);
  });
});

describe("stuckPoints", () => {
  test("counts per task step across learners, most first", () => {
    const memory = [
      record("l1", "t", help("a", 1)),
      record("l2", "t", help("b", 0)),
      record("l2", "t", help("a", 1)),
      record("l3", "t", help("a", 1)),
      record("l3", "t", help("a", 0)),
      record("l3", "t", taskDone("a", true)),
    ];
    expect(stuckPoints(memory)).toEqual([
      { taskId: "a", stepIndex: 1, count: 3 },
      { taskId: "a", stepIndex: 0, count: 1 },
      { taskId: "b", stepIndex: 0, count: 1 },
    ]);
  });
});

describe("learnerOverview", () => {
  test("shows progress and skills but no detail without permission", () => {
    const overview = learnerOverview(profile(), asha);
    expect(overview).toMatchObject({ name: "Asha", code: "L-AAAA", scenariosPassed: 2, preQuiz: { score: 4, total: 10 }, postQuiz: { score: 8, total: 10 }, tasksLearned: 1, lastActiveAt: "2026-03-25T10:00:00Z", guardianConsentRecorded: false });
    expect(overview.skills.map((skill) => skill.taskId)).toEqual(["files.create-folder", "files.rename-file"]);
    expect(overview.detail).toBeUndefined();
  });

  test("includes questions and stuck points when the learner allows it", () => {
    const overview = learnerOverview(profile({ allowFacilitatorDetail: true, consent: { guardianConsentRecorded: true, recordedAt: "2026-03-01" } }), asha);
    expect(overview.guardianConsentRecorded).toBe(true);
    expect(overview.detail?.questions).toEqual([{ text: "how do I print", at: "2026-03-24T12:00:00Z" }]);
    expect(overview.detail?.stuckPoints).toEqual([{ taskId: "files.rename-file", stepIndex: 2, count: 1 }]);
  });

  test("a new learner has no last-active time", () => {
    expect(learnerOverview(profile(), []).lastActiveAt).toBeNull();
  });
});

describe("buildNamesFile", () => {
  test("lists only learners whose consent is recorded", () => {
    const consented = profile({ id: "a", name: "Asha", code: "L-AAAA", consent: { guardianConsentRecorded: true, recordedAt: "2026-03-01" } });
    const declined = profile({ id: "b", name: "Bela", code: "L-BBBB", consent: { guardianConsentRecorded: false, recordedAt: "2026-03-01" } });
    const none = profile({ id: "c", name: "Chitra", code: "L-CCCC" });
    const file = buildNamesFile({ centreName: "Pune" }, [none, declined, consented], new Date("2026-04-01T00:00:00Z"));
    expect(file).toEqual({ format: 1, centreName: "Pune", exportedAt: "2026-04-01T00:00:00.000Z", learners: [{ code: "L-AAAA", name: "Asha" }] });
  });
});
