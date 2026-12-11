import { compareText } from "../compare";
import type { LearnerProfile, MemoryRecord, SkillSummary } from "../types";
import { scenarioProgress, summariseSkills } from "../memory/skills";
import { countLearned, lastActiveAt, latestQuiz, type QuizScore } from "./summary";

export interface StuckPoint {
  taskId: string;
  stepIndex: number;
  count: number;
}

/** Where learners needed help, most often first. Takes the memory of any number of learners together. */
export function stuckPoints(memory: MemoryRecord[]): StuckPoint[] {
  const counts = new Map<string, StuckPoint>();
  for (const record of memory) {
    if (record.item.kind !== "stepHelp") continue;
    const { taskId, stepIndex } = record.item;
    const key = `${taskId}\u0000${stepIndex}`;
    const entry = counts.get(key) ?? { taskId, stepIndex, count: 0 };
    entry.count += 1;
    counts.set(key, entry);
  }
  return [...counts.values()].sort(
    (first, second) => second.count - first.count || compareText(first.taskId, second.taskId) || first.stepIndex - second.stepIndex,
  );
}

/** Extra activity the learner has agreed to share (LearnerProfile.allowFacilitatorDetail). */
export interface LearnerDetail {
  questions: { text: string; at: string }[];
  struggles: { taskId: string; stepId: string; at: string }[];
  stuckPoints: StuckPoint[];
}

export interface LearnerOverview {
  learnerId: string;
  name: string;
  code: string;
  avatar: string;
  scenariosPassed: number;
  scenariosCompleted: number;
  preQuiz: QuizScore | null;
  postQuiz: QuizScore | null;
  tasksDone: number;
  tasksLearned: number;
  /** Always shown: which tasks, how often, learned or not. */
  skills: SkillSummary[];
  lastActiveAt: string | null;
  guardianConsentRecorded: boolean;
  /** Present only when the learner allowed it. */
  detail?: LearnerDetail;
}

function buildDetail(memory: MemoryRecord[]): LearnerDetail {
  const detail: LearnerDetail = { questions: [], struggles: [], stuckPoints: stuckPoints(memory) };
  for (const record of memory) {
    const item = record.item;
    if (item.kind === "question") detail.questions.push({ text: item.text, at: record.at });
    else if (item.kind === "struggle") detail.struggles.push({ taskId: item.taskId, stepId: item.stepId, at: record.at });
  }
  return detail;
}

/** One row of the facilitator table. Questions and struggles stay out unless the learner allowed them. */
export function learnerOverview(profile: LearnerProfile, memory: MemoryRecord[]): LearnerOverview {
  const progress = scenarioProgress(memory);
  const skills = summariseSkills(memory);
  const overview: LearnerOverview = {
    learnerId: profile.id,
    name: profile.name,
    code: profile.code,
    avatar: profile.avatar,
    scenariosPassed: progress.passed.length,
    scenariosCompleted: progress.completed.length,
    preQuiz: latestQuiz(memory, "pre"),
    postQuiz: latestQuiz(memory, "post"),
    tasksDone: skills.length,
    tasksLearned: countLearned(skills),
    skills,
    lastActiveAt: lastActiveAt(memory),
    guardianConsentRecorded: profile.consent?.guardianConsentRecorded === true,
  };
  if (profile.allowFacilitatorDetail) overview.detail = buildDetail(memory);
  return overview;
}
