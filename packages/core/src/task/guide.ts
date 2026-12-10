/**
 * Task guide reducer. Pure: time only enters via events/args, no I/O.
 *
 * "Ever failed" bookkeeping: TaskRunState has no total-failure counter, so every
 * help moment (explicit hint, stuck help, off-track detection) increments
 * `hintsUsed` as well as `failuresThisStep`. `unaided` is therefore simply
 * `hintsUsed === 0`.
 */
import {
  STUCK_AFTER_MS,
  type CheckSpec,
  type LocalizedText,
  type OsId,
  type TaskDef,
  type TaskEffect,
  type TaskEvent,
  type TaskRunState,
  type UiTarget,
} from "../types";

type Vars = Record<string, string>;

/** Private ${var} substitution (unknown vars are left untouched). */
function fill(text: LocalizedText, vars: Vars): LocalizedText {
  const sub = (s: string): string =>
    s.replace(/\$\{([A-Za-z0-9_]+)\}/g, (m, k: string) => (k in vars ? (vars[k] ?? m) : m));
  return { en: sub(text.en), hi: sub(text.hi) };
}

export function resolveStep(
  task: TaskDef,
  os: OsId,
  stepIndex: number,
): { say: LocalizedText; target: UiTarget | null; check: CheckSpec; hint?: LocalizedText } {
  const step = task.steps[stepIndex];
  if (!step) throw new Error(`Task ${task.id} has no step ${stepIndex}`);
  const p = step.platforms[os];
  const out: { say: LocalizedText; target: UiTarget | null; check: CheckSpec; hint?: LocalizedText } = {
    say: p?.say ?? step.say,
    target: p?.target ?? null,
    check: p?.check ?? step.check,
  };
  if (step.hint) out.hint = step.hint;
  return out;
}

function enterStep(
  task: TaskDef,
  base: TaskRunState,
  stepIndex: number,
  at: number,
): { state: TaskRunState; effects: TaskEffect[] } {
  if (stepIndex >= task.steps.length) {
    const state: TaskRunState = { ...base, stepIndex, status: "completed", lastActivityAt: at };
    return {
      state,
      effects: [
        { type: "speak", text: fill(task.done, state.vars) },
        { type: "point", target: null },
        {
          type: "completed",
          result: { taskId: task.id, unaided: state.hintsUsed === 0, vars: state.vars, cancelled: false },
        },
      ],
    };
  }
  const state: TaskRunState = {
    ...base,
    status: "running",
    stepIndex,
    stepStartedAt: at,
    lastActivityAt: at,
    failuresThisStep: 0,
  };
  const r = resolveStep(task, state.os, stepIndex);
  return {
    state,
    effects: [
      { type: "speak", text: fill(r.say, state.vars) },
      { type: "point", target: r.target },
      runCheck(state, r.check),
    ],
  };
}

function runCheck(state: TaskRunState, check: CheckSpec): TaskEffect {
  return {
    type: "runCheck",
    check,
    ctx: { vars: state.vars, stepStartedAt: state.stepStartedAt, lang: "en" },
  };
}

export function startTask(
  task: TaskDef,
  os: OsId,
  now: number,
): { state: TaskRunState; effects: TaskEffect[] } {
  const base: TaskRunState = {
    taskId: task.id,
    os,
    stepIndex: 0,
    vars: {},
    stepStartedAt: now,
    lastActivityAt: now,
    failuresThisStep: 0,
    hintsUsed: 0,
    status: "running",
  };
  if (task.risky) {
    return {
      state: { ...base, status: "confirming-risk" },
      effects: [{ type: "speak", text: task.risky.tip }],
    };
  }
  return enterStep(task, base, 0, now);
}

function cancelled(task: TaskDef, state: TaskRunState): { state: TaskRunState; effects: TaskEffect[] } {
  return {
    state: { ...state, status: "cancelled" },
    effects: [
      { type: "point", target: null },
      { type: "completed", result: { taskId: task.id, unaided: false, vars: state.vars, cancelled: true } },
    ],
  };
}

/** Offer help: counts as a hint + failure so `unaided` becomes false. */
function help(
  task: TaskDef,
  state: TaskRunState,
  at: number,
): { state: TaskRunState; effects: TaskEffect[] } {
  const r = resolveStep(task, state.os, state.stepIndex);
  const next: TaskRunState = {
    ...state,
    hintsUsed: state.hintsUsed + 1,
    failuresThisStep: state.failuresThisStep + 1,
    lastActivityAt: at,
  };
  return {
    state: next,
    effects: [
      { type: "speak", text: fill(r.hint ?? r.say, next.vars) },
      { type: "point", target: r.target },
    ],
  };
}


const PLACE: Record<string, LocalizedText> = {
  documents: { en: "Documents", hi: "डॉक्यूमेंट्स" },
  desktop: { en: "Desktop", hi: "डेस्कटॉप" },
  downloads: { en: "Downloads", hi: "डाउनलोड्स" },
  pictures: { en: "Pictures", hi: "पिक्चर्स" },
  home: { en: "your home folder", hi: "होम फ़ोल्डर" },
  other: { en: "another place", hi: "किसी और जगह" },
};

function place(k: string): LocalizedText {
  return PLACE[k] ?? PLACE["other"] ?? { en: k, hi: k };
}

export function stepTask(
  task: TaskDef,
  state: TaskRunState,
  ev: TaskEvent,
): { state: TaskRunState; effects: TaskEffect[] } {
  if (state.status === "completed" || state.status === "cancelled") return { state, effects: [] };

  if (state.status === "confirming-risk") {
    if (ev.type === "confirmRisk") {
      return ev.proceed ? enterStep(task, state, 0, ev.at) : cancelled(task, state);
    }
    if (ev.type === "cancel") return cancelled(task, state);
    return { state, effects: [] };
  }

  // status === "running"
  switch (ev.type) {
    case "confirmRisk":
      return { state, effects: [] };
    case "cancel":
      return cancelled(task, state);
    case "hint":
      return help(task, state, ev.at);
    case "tick": {
      const r = resolveStep(task, state.os, state.stepIndex);
      if (ev.now - state.lastActivityAt >= STUCK_AFTER_MS) {
        const h = help(task, state, ev.now);
        return { state: h.state, effects: [...h.effects, runCheck(h.state, r.check)] };
      }
      return { state, effects: [runCheck(state, r.check)] };
    }
    case "checkResult": {
      const r = resolveStep(task, state.os, state.stepIndex);
      const status = ev.result.status;
      if (status === "pass") {
        const vars = { ...state.vars, ...(ev.result.captured ?? {}) };
        return enterStep(task, { ...state, vars, lastActivityAt: ev.at }, state.stepIndex + 1, ev.at);
      }
      if (status === "unknown" && r.check.kind === "askLearner") return { state, effects: [] };
      // fail, or unknown for a system check: not a mistake, just not done yet.
      return { state, effects: [runCheck(state, r.check)] };
    }
    case "system": {
      const e = ev.event;
      const touched: TaskRunState = { ...state, lastActivityAt: e.at };
      const r = resolveStep(task, state.os, state.stepIndex);
      if (
        e.type === "fs" &&
        e.change === "created" &&
        r.check.kind === "created" &&
        r.check.itemType === e.itemType &&
        r.check.in !== e.in
      ) {
        const wrong = place(e.in);
        const right = place(r.check.in);
        const noun = e.itemType === "folder" ? { en: "folder", hi: "फ़ोल्डर" } : { en: "file", hi: "फ़ाइल" };
        const next: TaskRunState = {
          ...touched,
          failuresThisStep: touched.failuresThisStep + 1,
          hintsUsed: touched.hintsUsed + 1,
        };
        return {
          state: next,
          effects: [
            {
              type: "offTrack",
              observed: `${e.itemType} "${e.name}" created in ${e.in}`,
              say: {
                en: `Your ${noun.en} "${e.name}" was made in ${wrong.en} instead of ${right.en}. Let's move it — or try again in ${right.en}.`,
                hi: `आपका ${noun.hi} "${e.name}" ${right.hi} की जगह ${wrong.hi} में बन गया है। चलिए इसे ${right.hi} में ले चलें, या ${right.hi} में फिर से बनाइए।`,
              },
            },
          ],
        };
      }
      return { state: touched, effects: [] };
    }
  }
}
