import { describe, expect, test } from "vitest";
import { STUCK_AFTER_MS, type TaskDef, type TaskEffect,
  type TaskEvent, type TaskRunState } from "../types";
import { testGuideLexicon } from "../test-fixtures";
import { resolveStep, startTask, stepTask } from "./guide";

const START_TIME = 1_000_000;
const localized = (en: string, hi: string = en) => ({ en, hi });

export const folderTask: TaskDef = {
  id: "files.create-folder",
  category: "files",
  title: localized("Create a folder", "फ़ोल्डर बनाएं"),
  aliases: { en: ["create a folder"], hi: ["फ़ोल्डर बनाएं"] },
  done: localized("Done! Your folder ${folderName} is ready.", "हो गया! आपका फ़ोल्डर ${folderName} तैयार है।"),
  supportedOs: ["windows11"],
  steps: [
    {
      id: "open",
      say: localized("Open the file manager.", "फ़ाइल मैनेजर खोलें।"),
      check: { kind: "appActive", app: "file-explorer" },
      platforms: {
        windows11: {
          say: localized("Open File Explorer.", "फ़ाइल एक्सप्लोरर खोलें।"),
          target: { role: "button", name: localized("File Explorer", "फ़ाइल एक्सप्लोरर") },
        },
      },
    },
    {
      id: "docs",
      say: localized("Go to Documents.", "डॉक्यूमेंट्स में जाएं।"),
      check: { kind: "folderShowing", app: "file-explorer", folder: "documents" },
      platforms: { windows11: { target: { role: "treeitem", name: localized("Documents", "दस्तावेज़") } } },
    },
    {
      id: "new",
      say: localized("Click New.", "नया दबाएं।"),
      hint: localized("Look for the New button at the top.", "ऊपर नया बटन देखें।"),
      check: { kind: "uiVisible", target: { role: "menuitem", name: localized("New", "नया") } },
      platforms: { windows11: { target: { role: "button", name: localized("New", "नया") } } },
    },
    {
      id: "create",
      say: localized("Make the folder and name it.", "फ़ोल्डर बनाएं और नाम दें।"),
      check: { kind: "created", in: "documents", itemType: "folder", captureAs: "folderName" },
      platforms: { windows11: { target: { role: "menuitem", name: localized("Folder", "फ़ोल्डर") } } },
    },
    {
      id: "confirm",
      say: localized("Do you see ${folderName}?", "क्या ${folderName} दिख रहा है?"),
      check: { kind: "askLearner" },
      platforms: {},
    },
  ],
};

const pass = (at: number, captured?: Record<string, string>): TaskEvent => ({
  type: "checkResult",
  at,
  result: captured ? { status: "pass", captured } : { status: "pass" },
});

function advanceTo(state: TaskRunState, upTo: number): { state: TaskRunState; effects: TaskEffect[] } {
  let current = state;
  let effects: TaskEffect[] = [];
  for (let index = current.stepIndex; index < upTo; index++) {
    const result = stepTask(folderTask, current, pass(START_TIME + 1000 * (index + 1), index === 3 ? { folderName: "Photos" } : undefined), testGuideLexicon);
    current = result.state;
    effects = result.effects;
  }
  return { state: current, effects };
}

describe("resolveStep", () => {
  test("platform detail overrides neutral step", () => {
    const result = resolveStep(folderTask, "windows11", 0);
    expect(result.say.en).toBe("Open File Explorer.");
    expect(result.target?.role).toBe("button");
  });
  test("falls back to neutral when no override", () => {
    const result = resolveStep(folderTask, "windows11", 1);
    expect(result.say.en).toBe("Go to Documents.");
    const linuxStep = resolveStep(folderTask, "linux", 0);
    expect(linuxStep.say.en).toBe("Open the file manager.");
    expect(linuxStep.target).toBeNull();
    expect(resolveStep(folderTask, "windows11", 2).hint?.en).toContain("New button");
  });
});

describe("startTask", () => {
  test("starts running at step 0 and emits speak, point, runCheck", () => {
    const { state, effects } = startTask(folderTask, "windows11", START_TIME);
    expect(state).toMatchObject({ status: "running", stepIndex: 0, stepStartedAt: START_TIME, hintsUsed: 0 });
    expect(effects.map((effect) => effect.type)).toEqual(["speak", "point", "runCheck"]);
    const checkEffect = effects[2];
    if (checkEffect?.type !== "runCheck") throw new Error("expected runCheck");
    expect(checkEffect.ctx).toEqual({ vars: {}, stepStartedAt: START_TIME, lang: "en" });
  });

  test("happy path completes, uses captured var, unaided", () => {
    let current = startTask(folderTask, "windows11", START_TIME).state;
    const firstResult = stepTask(folderTask, current, pass(START_TIME + 1000), testGuideLexicon);
    expect(firstResult.state.stepIndex).toBe(1);
    expect(firstResult.state.stepStartedAt).toBe(START_TIME + 1000);
    current = advanceTo(firstResult.state, 4).state;
    expect(current.vars.folderName).toBe("Photos");
    const result = stepTask(folderTask, current, pass(START_TIME + 9000), testGuideLexicon);
    expect(result.state.status).toBe("completed");
    const speak = result.effects[0];
    if (speak?.type !== "speak") throw new Error("expected speak");
    expect(speak.text.en).toBe("Done! Your folder Photos is ready.");
    expect(speak.text.hi).toContain("Photos");
    const done = result.effects[2];
    expect(done).toEqual({
      type: "completed",
      result: { taskId: folderTask.id, unaided: true, vars: { folderName: "Photos" }, cancelled: false },
    });
  });

  test("fills vars in say text on entering a step", () => {
    const state = advanceTo(startTask(folderTask, "windows11", START_TIME).state, 4).state;
    const result = stepTask(folderTask, state, pass(START_TIME + 5000, undefined), testGuideLexicon);
    // s is at step 4 (askLearner), whose say mentions ${folderName}
    void result;
    const entered = advanceTo(startTask(folderTask, "windows11", START_TIME).state, 3);
    const speak = stepTask(folderTask, entered.state, pass(START_TIME + 4000, { folderName: "Trips" }), testGuideLexicon).effects[0];
    if (speak?.type !== "speak") throw new Error("expected speak");
    expect(speak.text.en).toBe("Do you see Trips?");
  });
});

describe("startTask resume", () => {
  const riskyTask: TaskDef = { ...folderTask, risky: { tip: localized("Careful.") } };

  test("enters the saved step and speaks it", () => {
    const { state, effects } = startTask(folderTask, "windows11", START_TIME, 2);
    expect(state).toMatchObject({ status: "running", stepIndex: 2 });
    expect(effects.map((effect) => effect.type)).toEqual(["speak", "point", "runCheck"]);
    expect(effects[0]).toMatchObject({ type: "speak", text: { en: "Click New." } });
  });

  test("clamps the start step into the valid range", () => {
    expect(startTask(folderTask, "windows11", START_TIME, 99).state.stepIndex).toBe(folderTask.steps.length - 1);
    expect(startTask(folderTask, "windows11", START_TIME, -3).state.stepIndex).toBe(0);
    expect(startTask(folderTask, "windows11", START_TIME, Number.NaN).state.stepIndex).toBe(0);
  });

  test("a risky task confirms first, then enters the saved step", () => {
    const started = startTask(riskyTask, "windows11", START_TIME, 2);
    expect(started.state.status).toBe("confirming-risk");
    const confirmed = stepTask(riskyTask, started.state, { type: "confirmRisk", proceed: true, at: START_TIME + 500 }, testGuideLexicon);
    expect(confirmed.state).toMatchObject({ status: "running", stepIndex: 2 });
  });
});

describe("check results", () => {
  test("fail just re-runs the check without speaking or counting", () => {
    const state = startTask(folderTask, "windows11", START_TIME).state;
    const result = stepTask(folderTask, state, { type: "checkResult", at: START_TIME + 1, result: { status: "fail" } }, testGuideLexicon);
    expect(result.state).toEqual(state);
    expect(result.effects.map((effect) => effect.type)).toEqual(["runCheck"]);
  });
  test("unknown on askLearner does nothing; on other kinds re-runs", () => {
    const initialState = startTask(folderTask, "windows11", START_TIME).state;
    const initialResult = stepTask(folderTask, initialState, { type: "checkResult", at: START_TIME + 1, result: { status: "unknown" } }, testGuideLexicon);
    expect(initialResult.effects.map((effect) => effect.type)).toEqual(["runCheck"]);
    const lastStepState = advanceTo(initialState, 4).state;
    const lastStepResult = stepTask(folderTask, lastStepState, { type: "checkResult", at: START_TIME + 1, result: { status: "unknown" } }, testGuideLexicon);
    expect(lastStepResult.effects).toEqual([]);
    expect(lastStepResult.state).toEqual(lastStepState);
  });
});

describe("risky tasks", () => {
  const risky: TaskDef = { ...folderTask, risky: { tip: localized("Careful!", "सावधान!") } };
  test("confirming-risk speaks tip only", () => {
    const { state, effects } = startTask(risky, "windows11", START_TIME);
    expect(state.status).toBe("confirming-risk");
    expect(effects).toEqual([{ type: "speak", text: localized("Careful!", "सावधान!") }]);
  });
  test("proceed begins step 0", () => {
    const state = startTask(risky, "windows11", START_TIME).state;
    const result = stepTask(risky, state, { type: "confirmRisk", proceed: true, at: START_TIME + 3000 }, testGuideLexicon);
    expect(result.state).toMatchObject({ status: "running", stepIndex: 0, stepStartedAt: START_TIME + 3000, lastActivityAt: START_TIME + 3000 });
    expect(result.effects.map((effect) => effect.type)).toEqual(["speak", "point", "runCheck"]);
  });
  test("decline cancels", () => {
    const state = startTask(risky, "windows11", START_TIME).state;
    const result = stepTask(risky, state, { type: "confirmRisk", proceed: false, at: START_TIME + 3000 }, testGuideLexicon);
    expect(result.state.status).toBe("cancelled");
    expect(result.effects.at(-1)).toEqual({
      type: "completed",
      result: { taskId: risky.id, unaided: false, vars: {}, cancelled: true },
    });
  });
});

describe("off-track", () => {
  test("flags a folder created in the wrong place", () => {
    const state = advanceTo(startTask(folderTask, "windows11", START_TIME).state, 3).state;
    const result = stepTask(folderTask, state, {
      type: "system",
      event: { type: "fs", change: "created", itemType: "folder", in: "desktop", name: "X", at: START_TIME + 5000 },
    }, testGuideLexicon);
    expect(result.state.failuresThisStep).toBe(1);
    expect(result.state.hintsUsed).toBe(1);
    expect(result.state.lastActivityAt).toBe(START_TIME + 5000);
    const effect = result.effects[0];
    if (effect?.type !== "offTrack") throw new Error("expected offTrack");
    expect(effect.observed).toBe('folder "X" created in desktop');
    expect(effect.say.en).toBe(
      'Your folder "X" was made in Desktop instead of Documents. Let\'s move it — or try again in Documents.',
    );
    expect(effect.say.hi).toContain("X");
  });
  test("ignores correct-folder creation but updates activity; no unaided afterwards", () => {
    const state = advanceTo(startTask(folderTask, "windows11", START_TIME).state, 3).state;
    const result = stepTask(folderTask, state, {
      type: "system",
      event: { type: "fs", change: "created", itemType: "folder", in: "documents", name: "X", at: START_TIME + 5000 },
    }, testGuideLexicon);
    expect(result.effects).toEqual([]);
    expect(result.state.lastActivityAt).toBe(START_TIME + 5000);
    const wrong = stepTask(folderTask, state, {
      type: "system",
      event: { type: "fs", change: "created", itemType: "folder", in: "other", name: "Y", at: START_TIME + 5000 },
    }, testGuideLexicon);
    const finalState = advanceTo(wrong.state, 5).state;
    expect(finalState.status).toBe("completed");
  });
  test("unaided is false after off-track", () => {
    let current = advanceTo(startTask(folderTask, "windows11", START_TIME).state, 3).state;
    current = stepTask(folderTask, current, {
      type: "system",
      event: { type: "fs", change: "created", itemType: "folder", in: "desktop", name: "X", at: START_TIME + 5000 },
    }, testGuideLexicon).state;
    current = advanceTo(current, 4).state;
    const result = stepTask(folderTask, current, pass(START_TIME + 9000), testGuideLexicon);
    expect(result.effects.at(-1)).toMatchObject({ type: "completed", result: { unaided: false } });
  });
});

describe("stuck, hint, tick", () => {
  test("tick before 20 s only re-runs the check", () => {
    const state = advanceTo(startTask(folderTask, "windows11", START_TIME).state, 2).state;
    const activityAt = state.lastActivityAt;
    const result = stepTask(folderTask, state, { type: "tick", now: activityAt + STUCK_AFTER_MS - 1 }, testGuideLexicon);
    expect(result.state).toEqual(state);
    expect(result.effects.map((effect) => effect.type)).toEqual(["runCheck"]);
  });
  test("tick at 20 s speaks the hint, points, counts, then re-runs", () => {
    const state = advanceTo(startTask(folderTask, "windows11", START_TIME).state, 2).state;
    const now = state.lastActivityAt + STUCK_AFTER_MS;
    const result = stepTask(folderTask, state, { type: "tick", now }, testGuideLexicon);
    expect(result.state).toMatchObject({ hintsUsed: 1, failuresThisStep: 1, lastActivityAt: now });
    expect(result.effects.map((effect) => effect.type)).toEqual(["speak", "point", "runCheck"]);
    const speakEffect = result.effects[0];
    if (speakEffect?.type !== "speak") throw new Error("expected speak");
    expect(speakEffect.text.en).toBe("Look for the New button at the top.");
    // not again immediately
    const secondResult = stepTask(folderTask, result.state, { type: "tick", now: now + 1000 }, testGuideLexicon);
    expect(secondResult.state.hintsUsed).toBe(1);
  });
  test("stuck without a hint repeats the say text", () => {
    const state = startTask(folderTask, "windows11", START_TIME).state;
    const result = stepTask(folderTask, state, { type: "tick", now: START_TIME + STUCK_AFTER_MS }, testGuideLexicon);
    const speakEffect = result.effects[0];
    if (speakEffect?.type !== "speak") throw new Error("expected speak");
    expect(speakEffect.text.en).toBe("Open File Explorer.");
  });
  test("hint event counts and speaks", () => {
    const state = advanceTo(startTask(folderTask, "windows11", START_TIME).state, 2).state;
    const result = stepTask(folderTask, state, { type: "hint", at: START_TIME + 7000 }, testGuideLexicon);
    expect(result.state).toMatchObject({ hintsUsed: 1, failuresThisStep: 1, lastActivityAt: START_TIME + 7000 });
    expect(result.effects.map((effect) => effect.type)).toEqual(["speak", "point"]);
  });
  test("cancel while running", () => {
    const state = startTask(folderTask, "windows11", START_TIME).state;
    const result = stepTask(folderTask, state, { type: "cancel" }, testGuideLexicon);
    expect(result.state.status).toBe("cancelled");
    expect(result.effects).toEqual([
      { type: "point", target: null },
      { type: "completed", result: { taskId: folderTask.id, unaided: false, vars: {}, cancelled: true } },
    ]);
  });
});

describe("terminal states", () => {
  test("ignore all events", () => {
    const cancelled = stepTask(folderTask, startTask(folderTask, "windows11", START_TIME).state, { type: "cancel" }, testGuideLexicon).state;
    const completed = advanceTo(startTask(folderTask, "windows11", START_TIME).state, 5).state;
    expect(completed.status).toBe("completed");
    for (const finalState of [cancelled, completed]) {
      const events: TaskEvent[] = [
        { type: "tick", now: START_TIME + 999_999 },
        { type: "hint", at: START_TIME },
        { type: "cancel" },
        pass(START_TIME),
      ];
      for (const event of events) {
        const result = stepTask(folderTask, finalState, event, testGuideLexicon);
        expect(result.state).toBe(finalState);
        expect(result.effects).toEqual([]);
      }
    }
  });
});
