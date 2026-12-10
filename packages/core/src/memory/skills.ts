import { compareText } from "../compare";
import { LEARNED_AFTER_UNAIDED } from "../types";
import type { MemoryRecord, Scenario, SkillSummary } from "../types";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function byAtAsc(earlier: MemoryRecord, later: MemoryRecord): number {
  return compareText(earlier.at, later.at);
}

export function summariseSkills(records: MemoryRecord[]): SkillSummary[] {
  const byTask = new Map<string, boolean[]>();
  for (const record of [...records].sort(byAtAsc)) {
    if (record.item.kind !== "taskDone") continue;
    const list = byTask.get(record.item.taskId) ?? [];
    list.push(record.item.unaided);
    byTask.set(record.item.taskId, list);
  }
  const out: SkillSummary[] = [];
  for (const [taskId, runs] of byTask) {
    let streak = 0;
    for (let index = runs.length - 1; index >= 0 && runs[index] === true; index--) streak++;
    out.push({
      taskId,
      timesDone: runs.length,
      unaidedStreak: streak,
      learned: streak >= LEARNED_AFTER_UNAIDED,
    });
  }
  return out.sort((first, second) => compareText(first.taskId, second.taskId));
}

export function lastUnfinished(
  records: MemoryRecord[],
): { taskId: string; stepIndex: number } | null {
  let latest: { at: string; taskId: string; stepIndex: number } | null = null;
  for (const record of records) {
    const item = record.item;
    if (item.kind !== "lastSession" || item.taskId === undefined || item.stepIndex === undefined) continue;
    if (latest === null || record.at >= latest.at) {
      latest = { at: record.at, taskId: item.taskId, stepIndex: item.stepIndex };
    }
  }
  if (latest === null) return null;
  const found = latest;
  const finished = records.some(
    (record) => record.item.kind === "taskDone" && record.item.taskId === found.taskId && record.at >= found.at,
  );
  return finished ? null : { taskId: found.taskId, stepIndex: found.stepIndex };
}

export function scenarioProgress(records: MemoryRecord[]): {
  completed: string[];
  passed: string[];
} {
  const completed = new Set<string>();
  const passed = new Set<string>();
  for (const record of records) {
    if (record.item.kind !== "scenario") continue;
    const res = record.item.result;
    if (!res.skipped) completed.add(res.scenarioId);
    if (res.practisePassed) passed.add(res.scenarioId);
  }
  return { completed: [...completed], passed: [...passed] };
}

export function isScenarioUnlocked(
  scenarios: Pick<Scenario, "id" | "number">[],
  passedIds: string[],
  scenarioId: string,
): boolean {
  const target = scenarios.find((scenario) => scenario.id === scenarioId);
  if (!target) return false;
  if (target.number <= 1) return true;
  const prev = scenarios.find((scenario) => scenario.number === target.number - 1);
  return prev !== undefined && passedIds.includes(prev.id);
}

export function forgetOlderThan(records: MemoryRecord[], now: Date, days: number): MemoryRecord[] {
  const cutoff = now.getTime() - days * MS_PER_DAY;
  const out: MemoryRecord[] = [];
  for (const record of records) {
    if (Date.parse(record.at) >= cutoff) {
      out.push(record);
      continue;
    }
    const item = record.item;
    if (item.kind === "taskDone") {
      out.push({ ...record, item: { ...item, vars: {} } });
    } else if (item.kind === "scenario" || item.kind === "quiz") {
      out.push(record);
    }
  }
  return out;
}
