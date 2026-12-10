import type { GuideLexicon, MatcherLexicon, Scenario, TaskDef } from "@saarthi/core";
import { loadGuideLexicon, loadMatcherLexicon, loadScenario, loadTask } from "./validate.ts";

import s01 from "../scenarios/s01-strong-password.json";
import s06 from "../scenarios/s06-bank-otp.json";
import s07 from "../scenarios/s07-phishing-email.json";
import createFolder from "../tasks/files.create-folder.json";
import renameFile from "../tasks/files.rename-file.json";
import deleteFile from "../tasks/files.delete-file.json";
import guideLexiconJson from "../lexicon/guide.json";
import matcherLexiconJson from "../lexicon/matcher.json";

export { loadScenario, loadTask, loadGuideLexicon, loadMatcherLexicon, ContentError } from "./validate.ts";

/** All shipped scenarios, sorted by curriculum number. Validated at load time. */
export const scenarios: Scenario[] = [s01, s06, s07]
  .map((json) => loadScenario(json))
  .sort((first, second) => first.number - second.number);

/** All shipped tasks. Validated at load time. */
export const tasks: TaskDef[] = [createFolder, renameFile, deleteFile].map((json) => loadTask(json));

/** Language data for the task guide (place/item names, off-track sentence). Validated at load time. */
export const guideLexicon: GuideLexicon = loadGuideLexicon(guideLexiconJson);

/** Language data for the task matcher (stopwords, synonyms, thresholds). Validated at load time. */
export const matcherLexicon: MatcherLexicon = loadMatcherLexicon(matcherLexiconJson);
