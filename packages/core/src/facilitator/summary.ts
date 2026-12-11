import { compareText } from "../compare";
import type { MemoryRecord, ScenarioResult, SkillSummary } from "../types";

export interface QuizScore {
  score: number;
  total: number;
}

/** Scenario results from the memory records, skipped runs excluded (a skip says nothing about safe choices). */
function scenarioResults(memory: MemoryRecord[]): ScenarioResult[] {
  const results: ScenarioResult[] = [];
  for (const record of memory) {
    if (record.item.kind === "scenario" && !record.item.result.skipped) results.push(record.item.result);
  }
  return results;
}

function rate(safe: number, total: number): number | null {
  return total === 0 ? null : safe / total;
}

/** Safe-choice rates: the first attempt of each scenario vs later attempts (PRD metric). */
export function safeChoiceRates(memory: MemoryRecord[]): { firstAttempt: number | null; repeatAttempt: number | null } {
  const totals = { first: { safe: 0, total: 0 }, repeat: { safe: 0, total: 0 } };
  for (const result of scenarioResults(memory)) {
    const bucket = result.attempt <= 1 ? totals.first : totals.repeat;
    bucket.safe += result.firstTrySafe;
    bucket.total += result.firstTryTotal;
  }
  return { firstAttempt: rate(totals.first.safe, totals.first.total), repeatAttempt: rate(totals.repeat.safe, totals.repeat.total) };
}

/** The most recent score of a quiz, or null if never taken. */
export function latestQuiz(memory: MemoryRecord[], quizId: "pre" | "post"): QuizScore | null {
  let latest: { at: string; score: QuizScore } | null = null;
  for (const record of memory) {
    const item = record.item;
    if (item.kind !== "quiz" || item.quizId !== quizId) continue;
    if (latest === null || compareText(record.at, latest.at) >= 0) latest = { at: record.at, score: { score: item.score, total: item.total } };
  }
  return latest?.score ?? null;
}

export function lastActiveAt(memory: MemoryRecord[]): string | null {
  let latest: string | null = null;
  for (const record of memory) {
    if (latest === null || compareText(record.at, latest) > 0) latest = record.at;
  }
  return latest;
}

export function countLearned(skills: SkillSummary[]): number {
  return skills.filter((skill) => skill.learned).length;
}

export function countStepHelp(memory: MemoryRecord[]): number {
  return memory.filter((record) => record.item.kind === "stepHelp").length;
}

