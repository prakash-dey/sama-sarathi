import { ContentError, loadGuideLexicon, loadHinglishSpeechLexicon, loadMatcherLexicon, loadQuiz, loadScenario, loadTask } from "@saarthi/content";
import { BUNDLED_CONTENT, type ContentBundle } from "../content-bundle";
import { CONTENT_PACK_PATHS } from "../config";
import type { ActiveContentFiles, ContentFeed } from "./ports";

function parseJson(path: string, text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${path} is not valid JSON`);
  }
}

/** Files of one kind, in path order so the result does not depend on the drive's listing order. */
function filesUnder(files: Record<string, string>, prefix: string): [string, string][] {
  return Object.entries(files)
    .filter(([path]) => path.startsWith(prefix))
    .sort(([first], [second]) => (first < second ? -1 : 1));
}

/**
 * Builds a bundle from an installed content pack. Every part the pack does not carry (for example
 * the lexicons in a pack that only holds scenarios and tasks) comes from `fallback`.
 * Throws on the first invalid file: a half-valid pack must never reach a learner.
 */
export function buildContentBundle(active: ActiveContentFiles, fallback: ContentBundle): ContentBundle {
  const { files } = active;
  const scenarioFiles = filesUnder(files, CONTENT_PACK_PATHS.scenarios);
  const taskFiles = filesUnder(files, CONTENT_PACK_PATHS.tasks);
  const scenarios = scenarioFiles.map(([path, text]) => loadScenario(parseJson(path, text))).sort((first, second) => first.number - second.number);
  const tasks = taskFiles.map(([path, text]) => loadTask(parseJson(path, text)));
  const guideText = files[CONTENT_PACK_PATHS.guideLexicon];
  const matcherText = files[CONTENT_PACK_PATHS.matcherLexicon];
  const hinglishSpeechText = files[CONTENT_PACK_PATHS.hinglishSpeechLexicon];
  const quizText = files[CONTENT_PACK_PATHS.quiz];
  return {
    version: active.version,
    scenarios: scenarioFiles.length > 0 ? scenarios : fallback.scenarios,
    tasks: taskFiles.length > 0 ? tasks : fallback.tasks,
    quiz: quizText === undefined ? fallback.quiz : loadQuiz(parseJson(CONTENT_PACK_PATHS.quiz, quizText)),
    guideLexicon: guideText === undefined ? fallback.guideLexicon : loadGuideLexicon(parseJson(CONTENT_PACK_PATHS.guideLexicon, guideText)),
    matcherLexicon: matcherText === undefined ? fallback.matcherLexicon : loadMatcherLexicon(parseJson(CONTENT_PACK_PATHS.matcherLexicon, matcherText)),
    hinglishSpeechLexicon:
      hinglishSpeechText === undefined ? fallback.hinglishSpeechLexicon : loadHinglishSpeechLexicon(parseJson(CONTENT_PACK_PATHS.hinglishSpeechLexicon, hinglishSpeechText)),
  };
}

export interface LoadedContent {
  bundle: ContentBundle;
  /** True when an installed pack existed but could not be used, so the built-in content was kept. */
  packRejected: boolean;
}

/** The bundle the app should use now: the installed pack when it is valid, else the built-in content. */
export async function loadContentBundle(feed: ContentFeed, fallback: ContentBundle = BUNDLED_CONTENT): Promise<LoadedContent> {
  try {
    const active = await feed.readActive();
    if (active === null) return { bundle: fallback, packRejected: false };
    return { bundle: buildContentBundle(active, fallback), packRejected: false };
  } catch (error) {
    // Details go to the console for the facilitator's logs; learners get one plain-language warning.
    console.warn("Installed content pack rejected, using built-in content:", error instanceof ContentError ? error.problems : error);
    return { bundle: fallback, packRejected: true };
  }
}
