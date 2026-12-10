import { LEARNED_AFTER_UNAIDED } from "../types";
import type { MemoryRecord, Scenario, SkillSummary } from "../types";

function byAtAsc(a: MemoryRecord, b: MemoryRecord): number {
  return a.at < b.at ? -1 : a.at > b.at ? 1 : 0;
}

export function summariseSkills(records: MemoryRecord[]): SkillSummary[] {
  const byTask = new Map<string, boolean[]>();
  for (const r of [...records].sort(byAtAsc)) {
    if (r.item.kind !== "taskDone") continue;
    const list = byTask.get(r.item.taskId) ?? [];
    list.push(r.item.unaided);
    byTask.set(r.item.taskId, list);
  }
  const out: SkillSummary[] = [];
  for (const [taskId, runs] of byTask) {
    let streak = 0;
    for (let i = runs.length - 1; i >= 0 && runs[i] === true; i--) streak++;
    out.push({
      taskId,
      timesDone: runs.length,
      unaidedStreak: streak,
      learned: streak >= LEARNED_AFTER_UNAIDED,
    });
  }
  return out.sort((a, b) => (a.taskId < b.taskId ? -1 : a.taskId > b.taskId ? 1 : 0));
}

export function lastUnfinished(
  records: MemoryRecord[],
): { taskId: string; stepIndex: number } | null {
  let latest: { at: string; taskId: string; stepIndex: number } | null = null;
  for (const r of records) {
    const it = r.item;
    if (it.kind !== "lastSession" || it.taskId === undefined || it.stepIndex === undefined) continue;
    if (latest === null || r.at >= latest.at) {
      latest = { at: r.at, taskId: it.taskId, stepIndex: it.stepIndex };
    }
  }
  if (latest === null) return null;
  const found = latest;
  const finished = records.some(
    (r) => r.item.kind === "taskDone" && r.item.taskId === found.taskId && r.at >= found.at,
  );
  return finished ? null : { taskId: found.taskId, stepIndex: found.stepIndex };
}

export function scenarioProgress(records: MemoryRecord[]): {
  completed: string[];
  passed: string[];
} {
  const completed = new Set<string>();
  const passed = new Set<string>();
  for (const r of records) {
    if (r.item.kind !== "scenario") continue;
    const res = r.item.result;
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
  const target = scenarios.find((s) => s.id === scenarioId);
  if (!target) return false;
  if (target.number <= 1) return true;
  const prev = scenarios.find((s) => s.number === target.number - 1);
  return prev !== undefined && passedIds.includes(prev.id);
}

export function forgetOlderThan(records: MemoryRecord[], now: Date, days: number): MemoryRecord[] {
  const cutoff = now.getTime() - days * 24 * 60 * 60 * 1000;
  const out: MemoryRecord[] = [];
  for (const r of records) {
    if (Date.parse(r.at) >= cutoff) {
      out.push(r);
      continue;
    }
    const it = r.item;
    if (it.kind === "taskDone") {
      out.push({ ...r, item: { ...it, vars: {} } });
    } else if (it.kind === "scenario" || it.kind === "quiz") {
      out.push(r);
    }
  }
  return out;
}
