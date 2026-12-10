import { describe, expect, it } from "vitest";
import { STUCK_AFTER_MS, type TaskDef, type TaskEffect,
  type TaskEvent, type TaskRunState } from "../types";
import { resolveStep, startTask, stepTask } from "./guide";

const T0 = 1_000_000;
const lt = (en: string, hi: string = en) => ({ en, hi });

export const folderTask: TaskDef = {
  id: "files.create-folder",
  category: "files",
  title: lt("Create a folder", "फ़ोल्डर बनाएं"),
  aliases: { en: ["create a folder"], hi: ["फ़ोल्डर बनाएं"] },
  done: lt("Done! Your folder ${folderName} is ready.", "हो गया! आपका फ़ोल्डर ${folderName} तैयार है।"),
  supportedOs: ["windows11"],
  steps: [
    {
      id: "open",
      say: lt("Open the file manager.", "फ़ाइल मैनेजर खोलें।"),
      check: { kind: "appActive", app: "file-explorer" },
      platforms: {
        windows11: {
          say: lt("Open File Explorer.", "फ़ाइल एक्सप्लोरर खोलें।"),
          target: { role: "button", name: lt("File Explorer", "फ़ाइल एक्सप्लोरर") },
        },
      },
    },
    {
      id: "docs",
      say: lt("Go to Documents.", "डॉक्यूमेंट्स में जाएं।"),
      check: { kind: "folderShowing", app: "file-explorer", folder: "documents" },
      platforms: { windows11: { target: { role: "treeitem", name: lt("Documents", "दस्तावेज़") } } },
    },
    {
      id: "new",
      say: lt("Click New.", "नया दबाएं।"),
      hint: lt("Look for the New button at the top.", "ऊपर नया बटन देखें।"),
      check: { kind: "uiVisible", target: { role: "menuitem", name: lt("New", "नया") } },
      platforms: { windows11: { target: { role: "button", name: lt("New", "नया") } } },
    },
    {
      id: "create",
      say: lt("Make the folder and name it.", "फ़ोल्डर बनाएं और नाम दें।"),
      check: { kind: "created", in: "documents", itemType: "folder", captureAs: "folderName" },
      platforms: { windows11: { target: { role: "menuitem", name: lt("Folder", "फ़ोल्डर") } } },
    },
    {
      id: "confirm",
      say: lt("Do you see ${folderName}?", "क्या ${folderName} दिख रहा है?"),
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
  let s = state;
  let effects: TaskEffect[] = [];
  for (let i = s.stepIndex; i < upTo; i++) {
    const r = stepTask(folderTask, s, pass(T0 + 1000 * (i + 1), i === 3 ? { folderName: "Photos" } : undefined));
    s = r.state;
    effects = r.effects;
  }
  return { state: s, effects };
}

describe("resolveStep", () => {
  it("platform detail overrides neutral step", () => {
    const r = resolveStep(folderTask, "windows11", 0);
    expect(r.say.en).toBe("Open File Explorer.");
    expect(r.target?.role).toBe("button");
  });
  it("falls back to neutral when no override", () => {
    const r = resolveStep(folderTask, "windows11", 1);
    expect(r.say.en).toBe("Go to Documents.");
    const l = resolveStep(folderTask, "linux", 0);
    expect(l.say.en).toBe("Open the file manager.");
    expect(l.target).toBeNull();
    expect(resolveStep(folderTask, "windows11", 2).hint?.en).toContain("New button");
  });
});

describe("startTask", () => {
  it("starts running at step 0 and emits speak, point, runCheck", () => {
    const { state, effects } = startTask(folderTask, "windows11", T0);
    expect(state).toMatchObject({ status: "running", stepIndex: 0, stepStartedAt: T0, hintsUsed: 0 });
    expect(effects.map((e) => e.type)).toEqual(["speak", "point", "runCheck"]);
    const rc = effects[2];
    if (rc?.type !== "runCheck") throw new Error("expected runCheck");
    expect(rc.ctx).toEqual({ vars: {}, stepStartedAt: T0, lang: "en" });
  });

  it("happy path completes, uses captured var, unaided", () => {
    let s = startTask(folderTask, "windows11", T0).state;
    const r1 = stepTask(folderTask, s, pass(T0 + 1000));
    expect(r1.state.stepIndex).toBe(1);
    expect(r1.state.stepStartedAt).toBe(T0 + 1000);
    s = advanceTo(r1.state, 4).state;
    expect(s.vars.folderName).toBe("Photos");
    const r = stepTask(folderTask, s, pass(T0 + 9000));
    expect(r.state.status).toBe("completed");
    const speak = r.effects[0];
    if (speak?.type !== "speak") throw new Error("expected speak");
    expect(speak.text.en).toBe("Done! Your folder Photos is ready.");
    expect(speak.text.hi).toContain("Photos");
    const done = r.effects[2];
    expect(done).toEqual({
      type: "completed",
      result: { taskId: folderTask.id, unaided: true, vars: { folderName: "Photos" }, cancelled: false },
    });
  });

  it("fills vars in say text on entering a step", () => {
    const s = advanceTo(startTask(folderTask, "windows11", T0).state, 4).state;
    const r = stepTask(folderTask, s, pass(T0 + 5000, undefined));
    // s is at step 4 (askLearner), whose say mentions ${folderName}
    void r;
    const entered = advanceTo(startTask(folderTask, "windows11", T0).state, 3);
    const speak = stepTask(folderTask, entered.state, pass(T0 + 4000, { folderName: "Trips" })).effects[0];
    if (speak?.type !== "speak") throw new Error("expected speak");
    expect(speak.text.en).toBe("Do you see Trips?");
  });
});

describe("check results", () => {
  it("fail just re-runs the check without speaking or counting", () => {
    const s = startTask(folderTask, "windows11", T0).state;
    const r = stepTask(folderTask, s, { type: "checkResult", at: T0 + 1, result: { status: "fail" } });
    expect(r.state).toEqual(s);
    expect(r.effects.map((e) => e.type)).toEqual(["runCheck"]);
  });
  it("unknown on askLearner does nothing; on other kinds re-runs", () => {
    const s0 = startTask(folderTask, "windows11", T0).state;
    const r0 = stepTask(folderTask, s0, { type: "checkResult", at: T0 + 1, result: { status: "unknown" } });
    expect(r0.effects.map((e) => e.type)).toEqual(["runCheck"]);
    const s4 = advanceTo(s0, 4).state;
    const r4 = stepTask(folderTask, s4, { type: "checkResult", at: T0 + 1, result: { status: "unknown" } });
    expect(r4.effects).toEqual([]);
    expect(r4.state).toEqual(s4);
  });
});

describe("risky tasks", () => {
  const risky: TaskDef = { ...folderTask, risky: { tip: lt("Careful!", "सावधान!") } };
  it("confirming-risk speaks tip only", () => {
    const { state, effects } = startTask(risky, "windows11", T0);
    expect(state.status).toBe("confirming-risk");
    expect(effects).toEqual([{ type: "speak", text: lt("Careful!", "सावधान!") }]);
  });
  it("proceed begins step 0", () => {
    const s = startTask(risky, "windows11", T0).state;
    const r = stepTask(risky, s, { type: "confirmRisk", proceed: true, at: T0 + 3000 });
    expect(r.state).toMatchObject({ status: "running", stepIndex: 0, stepStartedAt: T0 + 3000, lastActivityAt: T0 + 3000 });
    expect(r.effects.map((e) => e.type)).toEqual(["speak", "point", "runCheck"]);
  });
  it("decline cancels", () => {
    const s = startTask(risky, "windows11", T0).state;
    const r = stepTask(risky, s, { type: "confirmRisk", proceed: false, at: T0 + 3000 });
    expect(r.state.status).toBe("cancelled");
    expect(r.effects.at(-1)).toEqual({
      type: "completed",
      result: { taskId: risky.id, unaided: false, vars: {}, cancelled: true },
    });
  });
});

describe("off-track", () => {
  it("flags a folder created in the wrong place", () => {
    const s = advanceTo(startTask(folderTask, "windows11", T0).state, 3).state;
    const r = stepTask(folderTask, s, {
      type: "system",
      event: { type: "fs", change: "created", itemType: "folder", in: "desktop", name: "X", at: T0 + 5000 },
    });
    expect(r.state.failuresThisStep).toBe(1);
    expect(r.state.hintsUsed).toBe(1);
    expect(r.state.lastActivityAt).toBe(T0 + 5000);
    const e = r.effects[0];
    if (e?.type !== "offTrack") throw new Error("expected offTrack");
    expect(e.observed).toBe('folder "X" created in desktop');
    expect(e.say.en).toBe(
      'Your folder "X" was made in Desktop instead of Documents. Let\'s move it — or try again in Documents.',
    );
    expect(e.say.hi).toContain("X");
  });
  it("ignores correct-folder creation but updates activity; no unaided afterwards", () => {
    const s = advanceTo(startTask(folderTask, "windows11", T0).state, 3).state;
    const r = stepTask(folderTask, s, {
      type: "system",
      event: { type: "fs", change: "created", itemType: "folder", in: "documents", name: "X", at: T0 + 5000 },
    });
    expect(r.effects).toEqual([]);
    expect(r.state.lastActivityAt).toBe(T0 + 5000);
    const wrong = stepTask(folderTask, s, {
      type: "system",
      event: { type: "fs", change: "created", itemType: "folder", in: "other", name: "Y", at: T0 + 5000 },
    });
    const fin = advanceTo(wrong.state, 5).state;
    expect(fin.status).toBe("completed");
  });
  it("unaided is false after off-track", () => {
    let s = advanceTo(startTask(folderTask, "windows11", T0).state, 3).state;
    s = stepTask(folderTask, s, {
      type: "system",
      event: { type: "fs", change: "created", itemType: "folder", in: "desktop", name: "X", at: T0 + 5000 },
    }).state;
    s = advanceTo(s, 4).state;
    const r = stepTask(folderTask, s, pass(T0 + 9000));
    expect(r.effects.at(-1)).toMatchObject({ type: "completed", result: { unaided: false } });
  });
});

describe("stuck, hint, tick", () => {
  it("tick before 20 s only re-runs the check", () => {
    const s = advanceTo(startTask(folderTask, "windows11", T0).state, 2).state;
    const t = s.lastActivityAt;
    const r = stepTask(folderTask, s, { type: "tick", now: t + STUCK_AFTER_MS - 1 });
    expect(r.state).toEqual(s);
    expect(r.effects.map((e) => e.type)).toEqual(["runCheck"]);
  });
  it("tick at 20 s speaks the hint, points, counts, then re-runs", () => {
    const s = advanceTo(startTask(folderTask, "windows11", T0).state, 2).state;
    const now = s.lastActivityAt + STUCK_AFTER_MS;
    const r = stepTask(folderTask, s, { type: "tick", now });
    expect(r.state).toMatchObject({ hintsUsed: 1, failuresThisStep: 1, lastActivityAt: now });
    expect(r.effects.map((e) => e.type)).toEqual(["speak", "point", "runCheck"]);
    const sp = r.effects[0];
    if (sp?.type !== "speak") throw new Error("expected speak");
    expect(sp.text.en).toBe("Look for the New button at the top.");
    // not again immediately
    const r2 = stepTask(folderTask, r.state, { type: "tick", now: now + 1000 });
    expect(r2.state.hintsUsed).toBe(1);
  });
  it("stuck without a hint repeats the say text", () => {
    const s = startTask(folderTask, "windows11", T0).state;
    const r = stepTask(folderTask, s, { type: "tick", now: T0 + STUCK_AFTER_MS });
    const sp = r.effects[0];
    if (sp?.type !== "speak") throw new Error("expected speak");
    expect(sp.text.en).toBe("Open File Explorer.");
  });
  it("hint event counts and speaks", () => {
    const s = advanceTo(startTask(folderTask, "windows11", T0).state, 2).state;
    const r = stepTask(folderTask, s, { type: "hint", at: T0 + 7000 });
    expect(r.state).toMatchObject({ hintsUsed: 1, failuresThisStep: 1, lastActivityAt: T0 + 7000 });
    expect(r.effects.map((e) => e.type)).toEqual(["speak", "point"]);
  });
  it("cancel while running", () => {
    const s = startTask(folderTask, "windows11", T0).state;
    const r = stepTask(folderTask, s, { type: "cancel" });
    expect(r.state.status).toBe("cancelled");
    expect(r.effects).toEqual([
      { type: "point", target: null },
      { type: "completed", result: { taskId: folderTask.id, unaided: false, vars: {}, cancelled: true } },
    ]);
  });
});

describe("terminal states", () => {
  it("ignore all events", () => {
    const cancelled = stepTask(folderTask, startTask(folderTask, "windows11", T0).state, { type: "cancel" }).state;
    const completed = advanceTo(startTask(folderTask, "windows11", T0).state, 5).state;
    expect(completed.status).toBe("completed");
    for (const s of [cancelled, completed]) {
      const evs: TaskEvent[] = [
        { type: "tick", now: T0 + 999_999 },
        { type: "hint", at: T0 },
        { type: "cancel" },
        pass(T0),
      ];
      for (const ev of evs) {
        const r = stepTask(folderTask, s, ev);
        expect(r.state).toBe(s);
        expect(r.effects).toEqual([]);
      }
    }
  });
});
