import type { AnonymisedExport, AnonymisedLearner, CentreSettings, LearnerProfile, MemoryRecord } from "../types";
import { compareText } from "../compare";
import { scenarioProgress, summariseSkills } from "../memory/skills";
import { countLearned, countStepHelp, latestQuiz, safeChoiceRates } from "./summary";

/** "YYYY-MM" of an ISO timestamp: month only, so a record cannot be matched to a day. */
const MONTH_LENGTH = 7;

export interface ExportVersions {
  app: string;
  content: string;
}

function anonymiseLearner(profile: LearnerProfile, memory: MemoryRecord[]): AnonymisedLearner {
  const progress = scenarioProgress(memory);
  const skills = summariseSkills(memory);
  const rates = safeChoiceRates(memory);
  const pre = latestQuiz(memory, "pre");
  const post = latestQuiz(memory, "post");
  return {
    code: profile.code,
    createdMonth: profile.createdAt.slice(0, MONTH_LENGTH),
    scenariosPassed: progress.passed.length,
    scenariosCompleted: progress.completed.length,
    firstAttemptSafeRate: rates.firstAttempt,
    repeatAttemptSafeRate: rates.repeatAttempt,
    preQuizScore: pre?.score ?? null,
    postQuizScore: post?.score ?? null,
    quizTotal: post?.total ?? pre?.total ?? 0,
    tasksDone: skills.length,
    tasksLearned: countLearned(skills),
    stepHelpCount: countStepHelp(memory),
  };
}

/** Builds the export for programme teams: pseudonymous codes only, never names (PRD F18). */
export function buildAnonymisedExport(
  centre: Pick<CentreSettings, "centreName">,
  profiles: LearnerProfile[],
  memoryByLearner: Record<string, MemoryRecord[]>,
  versions: ExportVersions,
  now: Date,
): AnonymisedExport {
  const learners = profiles.map((profile) => anonymiseLearner(profile, memoryByLearner[profile.id] ?? []));
  // Sorted by code so the file's order does not reveal who enrolled first.
  learners.sort((first, second) => compareText(first.code, second.code));
  return {
    format: 1,
    centreName: centre.centreName,
    exportedAt: now.toISOString(),
    appVersion: versions.app,
    contentVersion: versions.content,
    learners,
  };
}

/**
 * Separate, opt-in file that maps codes to names. It exists only when the facilitator asks for it and
 * lists only learners whose guardian consent is recorded; the progress export never contains names.
 */
export interface NamesFile {
  format: 1;
  centreName: string;
  exportedAt: string;
  learners: { code: string; name: string }[];
}

export function buildNamesFile(centre: Pick<CentreSettings, "centreName">, profiles: LearnerProfile[], now: Date): NamesFile {
  const learners = profiles
    .filter((profile) => profile.consent?.guardianConsentRecorded === true)
    .map((profile) => ({ code: profile.code, name: profile.name }))
    .sort((first, second) => compareText(first.code, second.code));
  return { format: 1, centreName: centre.centreName, exportedAt: now.toISOString(), learners };
}
