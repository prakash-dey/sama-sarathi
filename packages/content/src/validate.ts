/**
 * Runtime structural validation for content JSON. Hand-written guards, no deps.
 * Only relative imports and `import type` from @saarthi/core, so it runs under
 * `node --experimental-strip-types` (see validate-cli.ts).
 *
 * Both loaders collect ALL problems and throw one ContentError listing them.
 * Scenario graph checks (reachability, dangling `next`, ruko/practise present...)
 * come from core's validateScenarioGraph and are merged into the problem list.
 */
import type { GuideLexicon, HinglishSpeechLexicon, LocalizedText, MatcherLexicon, Quiz, Scenario, TaskDef } from "@saarthi/core";
import { templateVars, validateScenarioGraph } from "@saarthi/core";
import { Collector, ContentError, isJsonObject, isString, nonEmpty } from "./collector.ts";
import { checkScreen } from "./screens.ts";

export { ContentError } from "./collector.ts";

const MODULES = ["computer-basics", "online-safety", "ai-wisely", "capstone"];
const APPS = ["mail", "browser", "chat", "upi", "file-manager", "ai-chat", "desktop"];
const PHASES = ["setup", "action", "ruko", "explain", "practise", "done"];
const CATEGORIES = ["files", "documents", "internet", "settings", "apps"];
const OS_IDS = ["windows11", "linux", "macos"];
const FOLDERS = ["documents", "desktop", "downloads", "pictures", "home"];
const ITEM_TYPES = ["file", "folder"];
const CHECK_KINDS = ["appActive", "folderShowing", "uiVisible", "created", "selected", "renamed", "exists", "deleted", "setting", "askLearner"];

const SCENARIO_ID = /^s\d{2}-[a-z0-9-]+$/;
const TASK_ID = /^[a-z]+\.[a-z0-9-]+$/;

/** Setting keys the Windows watcher can read; a `setting` check on any other key could never pass. */
export const SETTING_KEYS = ["audio.volume", "audio.muted", "wifi.connected"];
/** Matcher aliases each task needs per alias list (spoken and typed phrasings). Devanagari Hindi is shorter: Hinglish carries the romanised forms. */
export const MIN_ALIASES_PER_LIST = { en: 4, hi: 3, hinglish: 4 } as const;
const DEVANAGARI = /[\u0900-\u097F]/;
export const QUIZ_QUESTION_COUNT = 10;
export const QUIZ_OPTION_COUNT = 3;

// ---------------------------------------------------------------------------
// Scenario
// ---------------------------------------------------------------------------

function checkScenarioInteraction(collector: Collector, value: unknown, path: string): void {
  const interaction = collector.jsonObject(value, path);
  if (!interaction) return;
  const type = interaction["type"];
  if (type === "continue") {
    collector.nonEmptyString(interaction, "next", path);
  } else if (type === "end") {
    // nothing else
  } else if (type === "choice") {
    if (interaction["ruko"] !== undefined && typeof interaction["ruko"] !== "boolean") collector.add(`${path}.ruko`, "expected a boolean");
    const options = interaction["options"];
    if (!Array.isArray(options)) {
      collector.add(`${path}.options`, "expected an array");
      return;
    }
    if (options.length < 2 || options.length > 3) collector.add(`${path}.options`, `expected 2-3 options, got ${options.length}`);
    let safeCount = 0;
    options.forEach((rawOption: unknown, index: number) => {
      const optionPath = `${path}.options[${index}]`;
      const option = collector.jsonObject(rawOption, optionPath);
      if (!option) return;
      collector.nonEmptyString(option, "id", optionPath);
      collector.localizedText(option["label"], `${optionPath}.label`);
      collector.nonEmptyString(option, "next", optionPath);
      collector.booleanField(option, "safe", optionPath);
      if (option["safe"] === true) safeCount++;
      collector.optionalLocalizedText(option, "feedback", optionPath);
    });
    if (options.length > 0 && safeCount === 0) collector.add(path, "no option is marked safe: true");
  } else {
    collector.add(`${path}.type`, `expected continue | choice | end, got ${JSON.stringify(type)}`);
  }
}

export function loadScenario(json: unknown): Scenario {
  const collector = new Collector();
  const scenario = collector.jsonObject(json, "scenario");
  if (!scenario) throw new ContentError("Invalid scenario", collector.problems);

  const id = collector.nonEmptyString(scenario, "id", "scenario");
  if (id !== undefined && !SCENARIO_ID.test(id)) collector.add("scenario.id", `must match ${SCENARIO_ID} (got "${id}")`);
  const scenarioNumber = scenario["number"];
  if (typeof scenarioNumber !== "number" || !Number.isInteger(scenarioNumber) || scenarioNumber < 1 || scenarioNumber > 17) {
    collector.add("scenario.number", "expected an integer 1..17");
  } else if (id !== undefined && SCENARIO_ID.test(id) && Number(id.slice(1, 3)) !== scenarioNumber) {
    collector.add("scenario.number", `${scenarioNumber} does not match the number in id "${id}"`);
  }
  collector.enumOf(scenario, "module", MODULES, "scenario");
  collector.localizedText(scenario["title"], "scenario.title");
  collector.localizedText(scenario["keyLesson"], "scenario.keyLesson");
  const durationMinutes = scenario["durationMin"];
  if (typeof durationMinutes !== "number" || !Number.isFinite(durationMinutes) || durationMinutes < 3 || durationMinutes > 7) collector.add("scenario.durationMin", "expected a number 3..7");
  collector.enumOf(scenario, "app", APPS, "scenario");
  const start = collector.nonEmptyString(scenario, "start", "scenario");

  const nodes = scenario["nodes"];
  if (!isJsonObject(nodes)) {
    collector.add("scenario.nodes", "expected an object keyed by node id");
  } else {
    const keys = Object.keys(nodes);
    if (keys.length === 0) collector.add("scenario.nodes", "must not be empty");
    if (start !== undefined && !(start in nodes)) collector.add("scenario.start", `"${start}" is not a node id`);
    for (const key of keys) {
      const nodePath = `scenario.nodes.${key}`;
      const node = collector.jsonObject(nodes[key], nodePath);
      if (!node) continue;
      const nodeId = collector.nonEmptyString(node, "id", nodePath);
      if (nodeId !== undefined && nodeId !== key) collector.add(`${nodePath}.id`, `"${nodeId}" does not match its key "${key}"`);
      collector.enumOf(node, "phase", PHASES, nodePath);
      collector.localizedText(node["say"], `${nodePath}.say`);
      collector.optionalLocalizedText(node, "hint", nodePath);
      if (node["audio"] !== undefined) {
        const audio = collector.jsonObject(node["audio"], `${nodePath}.audio`);
        if (audio) for (const lang of ["en", "hi", "hinglish"]) if (audio[lang] !== undefined && !nonEmpty(audio[lang])) collector.add(`${nodePath}.audio.${lang}`, "expected a non-empty string");
      }
      if (node["screen"] !== undefined) {
        const screen = collector.jsonObject(node["screen"], `${nodePath}.screen`);
        if (screen) checkScreen(collector, screen, scenario["app"], `${nodePath}.screen`);
      }
      checkScenarioInteraction(collector, node["interaction"], `${nodePath}.interaction`);
    }
  }

  // Structural problems found above mean the value may not be a Scenario at all,
  // so only run the graph validation on a structurally sound scenario.
  if (collector.problems.length === 0) {
    // Safe: structure was validated field by field above.
    collector.problems.push(...validateScenarioGraph(json as Scenario).map((problem) => `graph: ${problem}`));
  }

  if (collector.problems.length > 0) throw new ContentError(`Invalid scenario${id ? ` "${id}"` : ""}`, collector.problems);
  return json as Scenario;
}

// ---------------------------------------------------------------------------
// Task
// ---------------------------------------------------------------------------

function checkTarget(collector: Collector, value: unknown, path: string): void {
  const target = collector.jsonObject(value, path);
  if (!target) return;
  collector.nonEmptyString(target, "role", path);
  collector.localizedText(target["name"], `${path}.name`);
  if (target["app"] !== undefined && !nonEmpty(target["app"])) collector.add(`${path}.app`, "expected a non-empty string");
}

/** Validates a CheckSpec; returns the name it captures (`captureAs` of created / selected / renamed) if any. */
function checkSpec(collector: Collector, value: unknown, path: string): string | undefined {
  const spec = collector.jsonObject(value, path);
  if (!spec) return undefined;
  const kind = collector.enumOf(spec, "kind", CHECK_KINDS, path);
  switch (kind) {
    case "appActive":
      collector.nonEmptyString(spec, "app", path);
      break;
    case "folderShowing":
      collector.nonEmptyString(spec, "app", path);
      collector.enumOf(spec, "folder", FOLDERS, path);
      break;
    case "uiVisible":
      checkTarget(collector, spec["target"], `${path}.target`);
      break;
    case "created":
    case "selected":
    case "renamed":
      collector.enumOf(spec, "in", FOLDERS, path);
      collector.enumOf(spec, "itemType", ITEM_TYPES, path);
      if (spec["captureAs"] !== undefined) {
        if (!nonEmpty(spec["captureAs"])) collector.add(`${path}.captureAs`, "expected a non-empty string");
        else return spec["captureAs"];
      }
      break;
    case "exists":
    case "deleted":
      collector.enumOf(spec, "in", FOLDERS, path);
      collector.enumOf(spec, "itemType", ITEM_TYPES, path);
      collector.nonEmptyString(spec, "name", path);
      break;
    case "setting": {
      const key = collector.nonEmptyString(spec, "key", path);
      if (key !== undefined && !SETTING_KEYS.includes(key)) collector.add(`${path}.key`, `unsupported setting key "${key}" (expected ${SETTING_KEYS.join(" | ")})`);
      const expected = spec["equals"];
      if (!(isString(expected) || typeof expected === "number" || typeof expected === "boolean")) collector.add(`${path}.equals`, "expected string | number | boolean");
      break;
    }
    default:
      break;
  }
  return undefined;
}

function varsIn(text: LocalizedText | undefined): string[] {
  return text ? [...templateVars(text.en), ...templateVars(text.hi), ...templateVars(text.hinglish ?? "")] : [];
}

export function loadTask(json: unknown): TaskDef {
  const collector = new Collector();
  const task = collector.jsonObject(json, "task");
  if (!task) throw new ContentError("Invalid task", collector.problems);

  const id = collector.nonEmptyString(task, "id", "task");
  if (id !== undefined && !TASK_ID.test(id)) collector.add("task.id", `must match ${TASK_ID} (got "${id}")`);
  collector.enumOf(task, "category", CATEGORIES, "task");
  collector.localizedText(task["title"], "task.title");

  const aliases = collector.jsonObject(task["aliases"], "task.aliases");
  if (aliases) {
    for (const lang of ["en", "hi", "hinglish"] as const) {
      const aliasList = aliases[lang];
      const minimum = MIN_ALIASES_PER_LIST[lang];
      if (!Array.isArray(aliasList) || aliasList.length < minimum) collector.add(`task.aliases.${lang}`, `expected an array of at least ${minimum} strings`);
      else
        aliasList.forEach((alias: unknown, index: number) => {
          if (!nonEmpty(alias)) collector.add(`task.aliases.${lang}[${index}]`, "expected a non-empty string");
          else if (lang === "hinglish" && DEVANAGARI.test(alias)) collector.add(`task.aliases.hinglish[${index}]`, "Hinglish aliases must be in Latin script (put Devanagari in aliases.hi)");
        });
    }
  }

  if (task["risky"] !== undefined) {
    const risky = collector.jsonObject(task["risky"], "task.risky");
    if (risky) collector.localizedText(risky["tip"], "task.risky.tip");
  }

  const done = collector.localizedText(task["done"], "task.done");

  const rawSupportedOs = task["supportedOs"];
  const supportedOs: string[] = [];
  if (!Array.isArray(rawSupportedOs) || rawSupportedOs.length === 0) {
    collector.add("task.supportedOs", "expected a non-empty array of OS ids");
  } else {
    rawSupportedOs.forEach((osId: unknown, index: number) => {
      if (isString(osId) && OS_IDS.includes(osId)) supportedOs.push(osId);
      else collector.add(`task.supportedOs[${index}]`, `expected one of ${OS_IDS.join(" | ")}, got ${JSON.stringify(osId)}`);
    });
  }

  const captured = new Set<string>();
  const allCaptured = new Set<string>();
  const steps = task["steps"];
  if (!Array.isArray(steps) || steps.length === 0) {
    collector.add("task.steps", "expected a non-empty array");
  } else {
    steps.forEach((rawStep: unknown, index: number) => {
      const stepPath = `task.steps[${index}]`;
      const step = collector.jsonObject(rawStep, stepPath);
      if (!step) return;
      collector.nonEmptyString(step, "id", stepPath);
      const say = collector.localizedText(step["say"], `${stepPath}.say`);
      collector.optionalLocalizedText(step, "hint", stepPath);
      const used: Array<[string, string]> = varsIn(say).map((name) => [name, `${stepPath}.say`]);
      const own = checkSpec(collector, step["check"], `${stepPath}.check`);

      const platforms = collector.jsonObject(step["platforms"], `${stepPath}.platforms`);
      const stepCaptures: string[] = own ? [own] : [];
      if (platforms) {
        for (const key of Object.keys(platforms)) {
          const platformPath = `${stepPath}.platforms.${key}`;
          if (!OS_IDS.includes(key)) collector.add(platformPath, `unknown OS id (expected ${OS_IDS.join(" | ")})`);
          const platformEntry = collector.jsonObject(platforms[key], platformPath);
          if (!platformEntry) continue;
          if (platformEntry["say"] !== undefined) used.push(...varsIn(collector.localizedText(platformEntry["say"], `${platformPath}.say`)).map((name): [string, string] => [name, `${platformPath}.say`]));
          // null = "no on-screen element to point at"
          if (platformEntry["target"] !== undefined && platformEntry["target"] !== null) checkTarget(collector, platformEntry["target"], `${platformPath}.target`);
          if (platformEntry["check"] !== undefined) {
            const cap = checkSpec(collector, platformEntry["check"], `${platformPath}.check`);
            if (cap) stepCaptures.push(cap);
          }
        }
        for (const os of supportedOs) if (!(os in platforms)) collector.add(`${stepPath}.platforms`, `missing entry for supported OS "${os}"`);
      }

      for (const [name, where] of used) {
        if (!captured.has(name)) collector.add(where, `\${${name}} is not captured by an earlier step's captureAs`);
      }
      for (const name of stepCaptures) {
        captured.add(name);
        allCaptured.add(name);
      }
    });
  }
  for (const name of varsIn(done)) {
    if (!allCaptured.has(name)) collector.add("task.done", `\${${name}} is not captured by any step's captureAs`);
  }

  if (collector.problems.length > 0) throw new ContentError(`Invalid task${id ? ` "${id}"` : ""}`, collector.problems);
  return json as TaskDef;
}

// ---------------------------------------------------------------------------
// Lexicons (language data handed to the engines)
// ---------------------------------------------------------------------------

const PLACE_KEYS = [...FOLDERS, "other"];
const GUIDE_TEMPLATE_VARS = ["itemType", "name", "wrongPlace", "rightPlace"];

/** Every key of `allowed` must be present, each holding a valid { en, hi }. */
function checkLocalizedMap(collector: Collector, value: unknown, path: string, allowed: readonly string[]): void {
  const record = collector.jsonObject(value, path);
  if (!record) return;
  for (const key of allowed) collector.localizedText(record[key], `${path}.${key}`);
  for (const key of Object.keys(record)) {
    if (!allowed.includes(key)) collector.add(`${path}.${key}`, `unknown key (expected ${allowed.join(" | ")})`);
  }
}

export function loadGuideLexicon(json: unknown): GuideLexicon {
  const collector = new Collector();
  const lexicon = collector.jsonObject(json, "guideLexicon");
  if (!lexicon) throw new ContentError("Invalid guide lexicon", collector.problems);
  checkLocalizedMap(collector, lexicon["places"], "guideLexicon.places", PLACE_KEYS);
  checkLocalizedMap(collector, lexicon["itemTypes"], "guideLexicon.itemTypes", ITEM_TYPES);
  const template = collector.localizedText(lexicon["offTrackCreated"], "guideLexicon.offTrackCreated");
  for (const name of varsIn(template)) {
    if (!GUIDE_TEMPLATE_VARS.includes(name)) {
      collector.add("guideLexicon.offTrackCreated", `unknown variable \${${name}} (expected ${GUIDE_TEMPLATE_VARS.join(", ")})`);
    }
  }
  if (collector.problems.length > 0) throw new ContentError("Invalid guide lexicon", collector.problems);
  return json as GuideLexicon;
}

export function loadHinglishSpeechLexicon(json: unknown): HinglishSpeechLexicon {
  const collector = new Collector();
  const lexicon = collector.jsonObject(json, "hinglishSpeechLexicon");
  if (!lexicon) throw new ContentError("Invalid Hinglish speech lexicon", collector.problems);
  const words = collector.jsonObject(lexicon["words"], "hinglishSpeechLexicon.words");
  if (words) {
    if (Object.keys(words).length === 0) collector.add("hinglishSpeechLexicon.words", "must not be empty");
    for (const [latin, devanagari] of Object.entries(words)) {
      if (latin !== latin.toLowerCase()) collector.add(`hinglishSpeechLexicon.words.${latin}`, "keys must be lowercase");
      if (!nonEmpty(devanagari)) collector.add(`hinglishSpeechLexicon.words.${latin}`, "expected a non-empty string");
    }
  }
  const keepAsEnglish = lexicon["keepAsEnglish"];
  if (!Array.isArray(keepAsEnglish)) {
    collector.add("hinglishSpeechLexicon.keepAsEnglish", "expected an array of strings");
  } else {
    keepAsEnglish.forEach((word: unknown, index: number) => {
      if (!nonEmpty(word)) collector.add(`hinglishSpeechLexicon.keepAsEnglish[${index}]`, "expected a non-empty string");
    });
  }
  if (collector.problems.length > 0) throw new ContentError("Invalid Hinglish speech lexicon", collector.problems);
  return json as HinglishSpeechLexicon;
}

export function loadMatcherLexicon(json: unknown): MatcherLexicon {
  const collector = new Collector();
  const lexicon = collector.jsonObject(json, "matcherLexicon");
  if (!lexicon) throw new ContentError("Invalid matcher lexicon", collector.problems);

  const stopwords = lexicon["stopwords"];
  if (!Array.isArray(stopwords) || stopwords.length === 0) {
    collector.add("matcherLexicon.stopwords", "expected a non-empty array of strings");
  } else {
    stopwords.forEach((word: unknown, index: number) => {
      if (!nonEmpty(word)) collector.add(`matcherLexicon.stopwords[${index}]`, "expected a non-empty string");
    });
  }

  const synonyms = collector.jsonObject(lexicon["synonyms"], "matcherLexicon.synonyms");
  if (synonyms) {
    if (Object.keys(synonyms).length === 0) collector.add("matcherLexicon.synonyms", "must not be empty");
    for (const [variant, canonical] of Object.entries(synonyms)) {
      if (!nonEmpty(canonical)) collector.add(`matcherLexicon.synonyms.${variant}`, "expected a non-empty string");
    }
  }

  const minScore = lexicon["minScore"];
  if (typeof minScore !== "number" || !(minScore >= 0 && minScore <= 1)) {
    collector.add("matcherLexicon.minScore", "expected a number 0..1");
  }
  const maxResults = lexicon["maxResults"];
  if (typeof maxResults !== "number" || !Number.isInteger(maxResults) || maxResults < 1) {
    collector.add("matcherLexicon.maxResults", "expected an integer >= 1");
  }

  if (collector.problems.length > 0) throw new ContentError("Invalid matcher lexicon", collector.problems);
  return json as MatcherLexicon;
}

// ---------------------------------------------------------------------------
// Quiz (pre/post check)
// ---------------------------------------------------------------------------

function checkQuizQuestion(collector: Collector, value: unknown, path: string): string | undefined {
  const question = collector.jsonObject(value, path);
  if (!question) return undefined;
  const id = collector.nonEmptyString(question, "id", path);
  collector.enumOf(question, "module", MODULES, path);
  collector.localizedText(question["prompt"], `${path}.prompt`);
  const options = question["options"];
  if (!Array.isArray(options)) {
    collector.add(`${path}.options`, "expected an array");
    return id;
  }
  if (options.length !== QUIZ_OPTION_COUNT) collector.add(`${path}.options`, `expected exactly ${QUIZ_OPTION_COUNT} options, got ${options.length}`);
  const optionIds = new Set<string>();
  let correctCount = 0;
  options.forEach((rawOption: unknown, index: number) => {
    const optionPath = `${path}.options[${index}]`;
    const option = collector.jsonObject(rawOption, optionPath);
    if (!option) return;
    const optionId = collector.nonEmptyString(option, "id", optionPath);
    if (optionId !== undefined) {
      if (optionIds.has(optionId)) collector.add(`${optionPath}.id`, `duplicate option id "${optionId}"`);
      optionIds.add(optionId);
    }
    collector.localizedText(option["label"], `${optionPath}.label`);
    collector.booleanField(option, "correct", optionPath);
    if (option["correct"] === true) correctCount++;
  });
  if (correctCount !== 1) collector.add(`${path}.options`, `expected exactly one correct option, got ${correctCount}`);
  return id;
}

export function loadQuiz(json: unknown): Quiz {
  const collector = new Collector();
  const quiz = collector.jsonObject(json, "quiz");
  if (!quiz) throw new ContentError("Invalid quiz", collector.problems);
  collector.nonEmptyString(quiz, "id", "quiz");
  const questions = quiz["questions"];
  if (!Array.isArray(questions)) {
    collector.add("quiz.questions", "expected an array");
  } else {
    if (questions.length !== QUIZ_QUESTION_COUNT) collector.add("quiz.questions", `expected exactly ${QUIZ_QUESTION_COUNT} questions, got ${questions.length}`);
    const questionIds = new Set<string>();
    questions.forEach((rawQuestion: unknown, index: number) => {
      const id = checkQuizQuestion(collector, rawQuestion, `quiz.questions[${index}]`);
      if (id === undefined) return;
      if (questionIds.has(id)) collector.add(`quiz.questions[${index}].id`, `duplicate question id "${id}"`);
      questionIds.add(id);
    });
  }
  if (collector.problems.length > 0) throw new ContentError("Invalid quiz", collector.problems);
  return json as Quiz;
}

// ---------------------------------------------------------------------------
// Practice support (which tasks the in-app practice desktop can run)
// ---------------------------------------------------------------------------

export interface PracticeSupport {
  supportedInPractice: string[];
}

export function loadPracticeSupport(json: unknown, taskIds: readonly string[]): PracticeSupport {
  const collector = new Collector();
  const support = collector.jsonObject(json, "practiceSupport");
  if (!support) throw new ContentError("Invalid practice support", collector.problems);
  const supported = support["supportedInPractice"];
  if (!Array.isArray(supported) || supported.length === 0) {
    collector.add("practiceSupport.supportedInPractice", "expected a non-empty array of task ids");
  } else {
    const seen = new Set<string>();
    supported.forEach((taskId: unknown, index: number) => {
      const path = `practiceSupport.supportedInPractice[${index}]`;
      if (!isString(taskId) || !taskIds.includes(taskId)) collector.add(path, `unknown task id ${JSON.stringify(taskId)}`);
      else if (seen.has(taskId)) collector.add(path, `duplicate task id "${taskId}"`);
      else seen.add(taskId);
    });
  }
  if (collector.problems.length > 0) throw new ContentError("Invalid practice support", collector.problems);
  return json as PracticeSupport;
}
