/**
 * Task guide reducer. Pure: time only enters via events/args, no I/O.
 *
 * "Ever failed" bookkeeping: TaskRunState has no total-failure counter, so every
 * help moment (explicit hint, stuck help, off-track detection) increments
 * `hintsUsed` as well as `failuresThisStep`. `unaided` is therefore simply
 * `hintsUsed === 0`.
 */
import { fill, fillLocalized, localize } from "../i18n";
import {
  STUCK_AFTER_MS,
  type CheckSpec,
  type GuideLexicon,
  type KnownFolder,
  type Lang,
  type LocalizedText,
  type OsId,
  type TaskDef,
  type TaskEffect,
  type TaskEvent,
  type TaskRunState,
  type UiTarget,
} from "../types";

export function resolveStep(
  task: TaskDef,
  os: OsId,
  stepIndex: number,
): { say: LocalizedText; target: UiTarget | null; check: CheckSpec; hint?: LocalizedText } {
  const step = task.steps[stepIndex];
  if (!step) throw new Error(`Task ${task.id} has no step ${stepIndex}`);
  const platformStep = step.platforms[os];
  const resolved: { say: LocalizedText; target: UiTarget | null; check: CheckSpec; hint?: LocalizedText } = {
    say: platformStep?.say ?? step.say,
    target: platformStep?.target ?? null,
    check: platformStep?.check ?? step.check,
  };
  if (step.hint) resolved.hint = step.hint;
  return resolved;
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
        { type: "speak", text: fillLocalized(task.done, state.vars) },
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
  const resolved = resolveStep(task, state.os, stepIndex);
  return {
    state,
    effects: [
      { type: "speak", text: fillLocalized(resolved.say, state.vars) },
      { type: "point", target: resolved.target },
      runCheck(state, resolved.check),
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

/** Saved steps can be stale (the task was edited by a content update), so keep the index inside the task. */
function clampStepIndex(task: TaskDef, stepIndex: number): number {
  if (!Number.isFinite(stepIndex)) return 0;
  return Math.min(Math.max(Math.trunc(stepIndex), 0), task.steps.length - 1);
}

/** `startStepIndex` resumes a saved task; a risky task still asks for confirmation before entering it. */
export function startTask(
  task: TaskDef,
  os: OsId,
  now: number,
  startStepIndex = 0,
): { state: TaskRunState; effects: TaskEffect[] } {
  const firstStep = clampStepIndex(task, startStepIndex);
  const base: TaskRunState = {
    taskId: task.id,
    os,
    stepIndex: firstStep,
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
  return enterStep(task, base, firstStep, now);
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
  const resolved = resolveStep(task, state.os, state.stepIndex);
  const next: TaskRunState = {
    ...state,
    hintsUsed: state.hintsUsed + 1,
    failuresThisStep: state.failuresThisStep + 1,
    lastActivityAt: at,
  };
  return {
    state: next,
    effects: [
      { type: "speak", text: fillLocalized(resolved.hint ?? resolved.say, next.vars) },
      { type: "point", target: resolved.target },
    ],
  };
}


/** Unknown folders arrive as "other", which the lexicon describes generically. */
function placeName(lexicon: GuideLexicon, folder: KnownFolder | "other"): LocalizedText {
  return lexicon.places[folder];
}

/** Spoken when the learner created the right kind of item in the wrong folder. Each language is filled with its own words. */
function offTrackSpeech(
  lexicon: GuideLexicon,
  created: { itemType: "file" | "folder"; name: string; wrongFolder: KnownFolder | "other"; rightFolder: KnownFolder | "other" },
): LocalizedText {
  const wrongPlace = placeName(lexicon, created.wrongFolder);
  const rightPlace = placeName(lexicon, created.rightFolder);
  const itemType = lexicon.itemTypes[created.itemType];
  const perLanguage = (lang: Lang): string =>
    fill(localize(lexicon.offTrackCreated, lang), {
      itemType: localize(itemType, lang),
      name: created.name,
      wrongPlace: localize(wrongPlace, lang),
      rightPlace: localize(rightPlace, lang),
    });
  return { en: perLanguage("en"), hi: perLanguage("hi"), hinglish: perLanguage("hinglish") };
}

export function stepTask(
  task: TaskDef,
  state: TaskRunState,
  event: TaskEvent,
  lexicon: GuideLexicon,
): { state: TaskRunState; effects: TaskEffect[] } {
  if (state.status === "completed" || state.status === "cancelled") return { state, effects: [] };

  if (state.status === "confirming-risk") {
    if (event.type === "confirmRisk") {
      return event.proceed ? enterStep(task, state, state.stepIndex, event.at) : cancelled(task, state);
    }
    if (event.type === "cancel") return cancelled(task, state);
    return { state, effects: [] };
  }

  // status === "running"
  switch (event.type) {
    case "confirmRisk":
      return { state, effects: [] };
    case "cancel":
      return cancelled(task, state);
    case "hint":
      return help(task, state, event.at);
    case "tick": {
      const resolved = resolveStep(task, state.os, state.stepIndex);
      if (event.now - state.lastActivityAt >= STUCK_AFTER_MS) {
        const helped = help(task, state, event.now);
        return { state: helped.state, effects: [...helped.effects, runCheck(helped.state, resolved.check)] };
      }
      return { state, effects: [runCheck(state, resolved.check)] };
    }
    case "checkResult": {
      const resolved = resolveStep(task, state.os, state.stepIndex);
      const status = event.result.status;
      if (status === "pass") {
        const vars = { ...state.vars, ...(event.result.captured ?? {}) };
        return enterStep(task, { ...state, vars, lastActivityAt: event.at }, state.stepIndex + 1, event.at);
      }
      if (status === "unknown" && resolved.check.kind === "askLearner") return { state, effects: [] };
      // fail, or unknown for a system check: not a mistake, just not done yet.
      return { state, effects: [runCheck(state, resolved.check)] };
    }
    case "system": {
      const observed = event.event;
      const touched: TaskRunState = { ...state, lastActivityAt: observed.at };
      const resolved = resolveStep(task, state.os, state.stepIndex);
      if (
        observed.type === "fs" &&
        observed.change === "created" &&
        resolved.check.kind === "created" &&
        resolved.check.itemType === observed.itemType &&
        resolved.check.in !== observed.in
      ) {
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
              observed: `${observed.itemType} "${observed.name}" created in ${observed.in}`,
              say: offTrackSpeech(lexicon, {
                itemType: observed.itemType,
                name: observed.name,
                wrongFolder: observed.in,
                rightFolder: resolved.check.in,
              }),
            },
          ],
        };
      }
      return { state: touched, effects: [] };
    }
  }
}
