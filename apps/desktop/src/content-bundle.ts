import * as bundled from "@saarthi/content";
import type { GuideLexicon, MatcherLexicon, Quiz, Scenario, TaskDef } from "@saarthi/core";
import { BUNDLED_CONTENT_VERSION } from "./config";

/** Everything learner-facing the app reads: scenarios, tasks, quiz and language data. */
export interface ContentBundle {
  /** "0.0.0" for the content built into the app, else the installed content pack version. */
  version: string;
  scenarios: Scenario[];
  tasks: TaskDef[];
  /** Absent until a quiz ships (in the bundled content or a content pack). */
  quiz?: Quiz;
  guideLexicon: GuideLexicon;
  matcherLexicon: MatcherLexicon;
}

export function isQuiz(value: unknown): value is Quiz {
  return typeof value === "object" && value !== null && "questions" in value && Array.isArray(value.questions);
}

/** The quiz export is optional while the content package grows; read it without assuming it exists. */
function bundledQuiz(): Quiz | undefined {
  const optionalExports: Record<string, unknown> = bundled;
  const candidate = optionalExports["quiz"];
  return isQuiz(candidate) ? candidate : undefined;
}

/** The content compiled into the app: the default bundle, and the fallback when a pack is unusable. */
const quiz = bundledQuiz();

export const BUNDLED_CONTENT: ContentBundle = {
  version: BUNDLED_CONTENT_VERSION,
  scenarios: bundled.scenarios,
  tasks: bundled.tasks,
  ...(quiz ? { quiz } : {}),
  guideLexicon: bundled.guideLexicon,
  matcherLexicon: bundled.matcherLexicon,
};
