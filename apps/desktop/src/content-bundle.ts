import * as bundled from "@saarthi/content";
import type { GuideLexicon, HinglishSpeechLexicon, MatcherLexicon, Quiz, Scenario, TaskDef } from "@saarthi/core";
import { BUNDLED_CONTENT_VERSION } from "./config";

/** Everything learner-facing the app reads: scenarios, tasks, quiz and language data. */
export interface ContentBundle {
  /** "0.0.0" for the content built into the app, else the installed content pack version. */
  version: string;
  scenarios: Scenario[];
  tasks: TaskDef[];
  quiz: Quiz;
  guideLexicon: GuideLexicon;
  matcherLexicon: MatcherLexicon;
  /** Latin-to-Devanagari words for speaking Hinglish; part of the bundle so content packs can update it. */
  hinglishSpeechLexicon: HinglishSpeechLexicon;
}

/** The content compiled into the app: the default bundle, and the fallback when a pack is unusable. */
export const BUNDLED_CONTENT: ContentBundle = {
  version: BUNDLED_CONTENT_VERSION,
  scenarios: bundled.scenarios,
  tasks: bundled.tasks,
  quiz: bundled.quiz,
  guideLexicon: bundled.guideLexicon,
  matcherLexicon: bundled.matcherLexicon,
  hinglishSpeechLexicon: bundled.hinglishSpeechLexicon,
};
