/**
 * Runtime structural validation for content JSON. Hand-written guards, no deps.
 * Only relative imports and `import type` from @saarthi/core, so it runs under
 * `node --experimental-strip-types` (see validate-cli.ts).
 *
 * Both loaders collect ALL problems and throw one ContentError listing them.
 * Scenario graph checks (reachability, dangling `next`, ruko/practise present...)
 * come from core's validateScenarioGraph and are merged into the problem list.
 */
import type { GuideLexicon, LocalizedText, MatcherLexicon, Scenario, TaskDef } from "@saarthi/core";
import { templateVars, validateScenarioGraph } from "@saarthi/core";

export class ContentError extends Error {
  readonly problems: string[];
  constructor(what: string, problems: string[]) {
    super(`${what}: ${problems.length} problem(s)\n - ${problems.join("\n - ")}`);
    this.name = "ContentError";
    this.problems = problems;
  }
}

const MODULES = ["computer-basics", "online-safety", "ai-wisely", "capstone"];
const APPS = ["mail", "browser", "chat", "upi", "file-manager", "ai-chat", "desktop"];
const PHASES = ["setup", "action", "ruko", "explain", "practise", "done"];
const CATEGORIES = ["files", "documents", "internet", "settings", "apps"];
const OS_IDS = ["windows11", "linux", "macos"];
const FOLDERS = ["documents", "desktop", "downloads", "pictures", "home"];
const ITEM_TYPES = ["file", "folder"];
const CHECK_KINDS = ["appActive", "folderShowing", "uiVisible", "created", "exists", "setting", "askLearner"];

const SCENARIO_ID = /^s\d{2}-[a-z0-9-]+$/;
const TASK_ID = /^[a-z]+\.[a-z0-9-]+$/;

type Obj = Record<string, unknown>;

function isObj(value: unknown): value is Obj {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isStr(value: unknown): value is string {
  return typeof value === "string";
}
function nonEmpty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

class Collector {
  readonly problems: string[] = [];
  add(path: string, msg: string): void {
    this.problems.push(`${path}: ${msg}`);
  }

  obj(value: unknown, path: string): Obj | undefined {
    if (isObj(value)) return value;
    this.add(path, "expected an object");
    return undefined;
  }
  str(record: Obj, key: string, path: string): string | undefined {
    const value = record[key];
    if (nonEmpty(value)) return value;
    this.add(`${path}.${key}`, "expected a non-empty string");
    return undefined;
  }
  enumOf(record: Obj, key: string, allowed: readonly string[], path: string): string | undefined {
    const value = record[key];
    if (isStr(value) && allowed.includes(value)) return value;
    this.add(`${path}.${key}`, `expected one of ${allowed.join(" | ")}, got ${JSON.stringify(value)}`);
    return undefined;
  }
  bool(record: Obj, key: string, path: string): void {
    if (typeof record[key] !== "boolean") this.add(`${path}.${key}`, "expected a boolean");
  }
  /** LocalizedText with non-empty en AND hi. Returns it when valid. */
  loc(value: unknown, path: string): LocalizedText | undefined {
    if (!isObj(value)) {
      this.add(path, "expected { en, hi }");
      return undefined;
    }
    let ok = true;
    for (const lang of ["en", "hi"] as const) {
      if (!nonEmpty(value[lang])) {
        this.add(`${path}.${lang}`, "missing or empty (both en and hi are required)");
        ok = false;
      }
    }
    return ok ? { en: value["en"] as string, hi: value["hi"] as string } : undefined;
  }
  locOpt(record: Obj, key: string, path: string): void {
    if (record[key] !== undefined) this.loc(record[key], `${path}.${key}`);
  }
}

// ---------------------------------------------------------------------------
// Scenario
// ---------------------------------------------------------------------------

function checkScenarioInteraction(collector: Collector, value: unknown, path: string): void {
  const interaction = collector.obj(value, path);
  if (!interaction) return;
  const type = interaction["type"];
  if (type === "continue") {
    collector.str(interaction, "next", path);
  } else if (type === "end") {
    // nothing else
  } else if (type === "choice") {
    if (interaction["ruko"] !== undefined && typeof interaction["ruko"] !== "boolean") collector.add(`${path}.ruko`, "expected a boolean");
    const opts = interaction["options"];
    if (!Array.isArray(opts)) {
      collector.add(`${path}.options`, "expected an array");
      return;
    }
    if (opts.length < 2 || opts.length > 3) collector.add(`${path}.options`, `expected 2-3 options, got ${opts.length}`);
    let safeCount = 0;
    opts.forEach((raw: unknown, index: number) => {
      const optionPath = `${path}.options[${index}]`;
      const option = collector.obj(raw, optionPath);
      if (!option) return;
      collector.str(option, "id", optionPath);
      collector.loc(option["label"], `${optionPath}.label`);
      collector.str(option, "next", optionPath);
      collector.bool(option, "safe", optionPath);
      if (option["safe"] === true) safeCount++;
      collector.locOpt(option, "feedback", optionPath);
    });
    if (opts.length > 0 && safeCount === 0) collector.add(path, "no option is marked safe: true");
  } else {
    collector.add(`${path}.type`, `expected continue | choice | end, got ${JSON.stringify(type)}`);
  }
}

export function loadScenario(json: unknown): Scenario {
  const collector = new Collector();
  const scenario = collector.obj(json, "scenario");
  if (!scenario) throw new ContentError("Invalid scenario", collector.problems);

  const id = collector.str(scenario, "id", "scenario");
  if (id !== undefined && !SCENARIO_ID.test(id)) collector.add("scenario.id", `must match ${SCENARIO_ID} (got "${id}")`);
  const num = scenario["number"];
  if (typeof num !== "number" || !Number.isInteger(num) || num < 1 || num > 17) {
    collector.add("scenario.number", "expected an integer 1..17");
  } else if (id !== undefined && SCENARIO_ID.test(id) && Number(id.slice(1, 3)) !== num) {
    collector.add("scenario.number", `${num} does not match the number in id "${id}"`);
  }
  collector.enumOf(scenario, "module", MODULES, "scenario");
  collector.loc(scenario["title"], "scenario.title");
  collector.loc(scenario["keyLesson"], "scenario.keyLesson");
  const dur = scenario["durationMin"];
  if (typeof dur !== "number" || !Number.isFinite(dur) || dur < 3 || dur > 7) collector.add("scenario.durationMin", "expected a number 3..7");
  collector.enumOf(scenario, "app", APPS, "scenario");
  const start = collector.str(scenario, "start", "scenario");

  const nodes = scenario["nodes"];
  if (!isObj(nodes)) {
    collector.add("scenario.nodes", "expected an object keyed by node id");
  } else {
    const keys = Object.keys(nodes);
    if (keys.length === 0) collector.add("scenario.nodes", "must not be empty");
    if (start !== undefined && !(start in nodes)) collector.add("scenario.start", `"${start}" is not a node id`);
    for (const key of keys) {
      const nodePath = `scenario.nodes.${key}`;
      const node = collector.obj(nodes[key], nodePath);
      if (!node) continue;
      const nid = collector.str(node, "id", nodePath);
      if (nid !== undefined && nid !== key) collector.add(`${nodePath}.id`, `"${nid}" does not match its key "${key}"`);
      collector.enumOf(node, "phase", PHASES, nodePath);
      collector.loc(node["say"], `${nodePath}.say`);
      collector.locOpt(node, "hint", nodePath);
      if (node["audio"] !== undefined) {
        const audio = collector.obj(node["audio"], `${nodePath}.audio`);
        if (audio) for (const lang of ["en", "hi"]) if (audio[lang] !== undefined && !nonEmpty(audio[lang])) collector.add(`${nodePath}.audio.${lang}`, "expected a non-empty string");
      }
      if (node["screen"] !== undefined) collector.obj(node["screen"], `${nodePath}.screen`);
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
  const target = collector.obj(value, path);
  if (!target) return;
  collector.str(target, "role", path);
  collector.loc(target["name"], `${path}.name`);
  if (target["app"] !== undefined && !nonEmpty(target["app"])) collector.add(`${path}.app`, "expected a non-empty string");
}

/** Validates a CheckSpec; returns its `created.captureAs` name if any. */
function checkSpec(collector: Collector, value: unknown, path: string): string | undefined {
  const spec = collector.obj(value, path);
  if (!spec) return undefined;
  const kind = collector.enumOf(spec, "kind", CHECK_KINDS, path);
  switch (kind) {
    case "appActive":
      collector.str(spec, "app", path);
      break;
    case "folderShowing":
      collector.str(spec, "app", path);
      collector.enumOf(spec, "folder", FOLDERS, path);
      break;
    case "uiVisible":
      checkTarget(collector, spec["target"], `${path}.target`);
      break;
    case "created":
      collector.enumOf(spec, "in", FOLDERS, path);
      collector.enumOf(spec, "itemType", ITEM_TYPES, path);
      if (spec["captureAs"] !== undefined) {
        if (!nonEmpty(spec["captureAs"])) collector.add(`${path}.captureAs`, "expected a non-empty string");
        else return spec["captureAs"];
      }
      break;
    case "exists":
      collector.enumOf(spec, "in", FOLDERS, path);
      collector.enumOf(spec, "itemType", ITEM_TYPES, path);
      collector.str(spec, "name", path);
      break;
    case "setting": {
      collector.str(spec, "key", path);
      const expected = spec["equals"];
      if (!(isStr(expected) || typeof expected === "number" || typeof expected === "boolean")) collector.add(`${path}.equals`, "expected string | number | boolean");
      break;
    }
    default:
      break;
  }
  return undefined;
}

function varsIn(text: LocalizedText | undefined): string[] {
  return text ? [...templateVars(text.en), ...templateVars(text.hi)] : [];
}

export function loadTask(json: unknown): TaskDef {
  const collector = new Collector();
  const task = collector.obj(json, "task");
  if (!task) throw new ContentError("Invalid task", collector.problems);

  const id = collector.str(task, "id", "task");
  if (id !== undefined && !TASK_ID.test(id)) collector.add("task.id", `must match ${TASK_ID} (got "${id}")`);
  collector.enumOf(task, "category", CATEGORIES, "task");
  collector.loc(task["title"], "task.title");

  const aliases = collector.obj(task["aliases"], "task.aliases");
  if (aliases) {
    for (const lang of ["en", "hi"]) {
      const arr = aliases[lang];
      if (!Array.isArray(arr) || arr.length === 0) collector.add(`task.aliases.${lang}`, "expected a non-empty array of strings");
      else arr.forEach((alias: unknown, index: number) => { if (!nonEmpty(alias)) collector.add(`task.aliases.${lang}[${index}]`, "expected a non-empty string"); });
    }
  }

  if (task["risky"] !== undefined) {
    const risky = collector.obj(task["risky"], "task.risky");
    if (risky) collector.loc(risky["tip"], "task.risky.tip");
  }

  const done = collector.loc(task["done"], "task.done");

  const osRaw = task["supportedOs"];
  const supportedOs: string[] = [];
  if (!Array.isArray(osRaw) || osRaw.length === 0) {
    collector.add("task.supportedOs", "expected a non-empty array of OS ids");
  } else {
    osRaw.forEach((osId: unknown, index: number) => {
      if (isStr(osId) && OS_IDS.includes(osId)) supportedOs.push(osId);
      else collector.add(`task.supportedOs[${index}]`, `expected one of ${OS_IDS.join(" | ")}, got ${JSON.stringify(osId)}`);
    });
  }

  const captured = new Set<string>();
  const allCaptured = new Set<string>();
  const steps = task["steps"];
  if (!Array.isArray(steps) || steps.length === 0) {
    collector.add("task.steps", "expected a non-empty array");
  } else {
    steps.forEach((raw: unknown, index: number) => {
      const stepPath = `task.steps[${index}]`;
      const step = collector.obj(raw, stepPath);
      if (!step) return;
      collector.str(step, "id", stepPath);
      const say = collector.loc(step["say"], `${stepPath}.say`);
      collector.locOpt(step, "hint", stepPath);
      const used: Array<[string, string]> = varsIn(say).map((name) => [name, `${stepPath}.say`]);
      const own = checkSpec(collector, step["check"], `${stepPath}.check`);

      const plats = collector.obj(step["platforms"], `${stepPath}.platforms`);
      const stepCaptures: string[] = own ? [own] : [];
      if (plats) {
        for (const key of Object.keys(plats)) {
          const platformPath = `${stepPath}.platforms.${key}`;
          if (!OS_IDS.includes(key)) collector.add(platformPath, `unknown OS id (expected ${OS_IDS.join(" | ")})`);
          const platformEntry = collector.obj(plats[key], platformPath);
          if (!platformEntry) continue;
          if (platformEntry["say"] !== undefined) used.push(...varsIn(collector.loc(platformEntry["say"], `${platformPath}.say`)).map((name): [string, string] => [name, `${platformPath}.say`]));
          // null = "no on-screen element to point at"
          if (platformEntry["target"] !== undefined && platformEntry["target"] !== null) checkTarget(collector, platformEntry["target"], `${platformPath}.target`);
          if (platformEntry["check"] !== undefined) {
            const cap = checkSpec(collector, platformEntry["check"], `${platformPath}.check`);
            if (cap) stepCaptures.push(cap);
          }
        }
        for (const os of supportedOs) if (!(os in plats)) collector.add(`${stepPath}.platforms`, `missing entry for supported OS "${os}"`);
      }

      for (const [name, where] of used) {
        if (!captured.has(name)) collector.add(where, `\${${name}} is not captured by an earlier step's created.captureAs`);
      }
      for (const name of stepCaptures) {
        captured.add(name);
        allCaptured.add(name);
      }
    });
  }
  for (const name of varsIn(done)) {
    if (!allCaptured.has(name)) collector.add("task.done", `\${${name}} is not captured by any step's created.captureAs`);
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
  const record = collector.obj(value, path);
  if (!record) return;
  for (const key of allowed) collector.loc(record[key], `${path}.${key}`);
  for (const key of Object.keys(record)) {
    if (!allowed.includes(key)) collector.add(`${path}.${key}`, `unknown key (expected ${allowed.join(" | ")})`);
  }
}

export function loadGuideLexicon(json: unknown): GuideLexicon {
  const collector = new Collector();
  const lexicon = collector.obj(json, "guideLexicon");
  if (!lexicon) throw new ContentError("Invalid guide lexicon", collector.problems);
  checkLocalizedMap(collector, lexicon["places"], "guideLexicon.places", PLACE_KEYS);
  checkLocalizedMap(collector, lexicon["itemTypes"], "guideLexicon.itemTypes", ITEM_TYPES);
  const template = collector.loc(lexicon["offTrackCreated"], "guideLexicon.offTrackCreated");
  for (const name of varsIn(template)) {
    if (!GUIDE_TEMPLATE_VARS.includes(name)) {
      collector.add("guideLexicon.offTrackCreated", `unknown variable \${${name}} (expected ${GUIDE_TEMPLATE_VARS.join(", ")})`);
    }
  }
  if (collector.problems.length > 0) throw new ContentError("Invalid guide lexicon", collector.problems);
  return json as GuideLexicon;
}

export function loadMatcherLexicon(json: unknown): MatcherLexicon {
  const collector = new Collector();
  const lexicon = collector.obj(json, "matcherLexicon");
  if (!lexicon) throw new ContentError("Invalid matcher lexicon", collector.problems);

  const stopwords = lexicon["stopwords"];
  if (!Array.isArray(stopwords) || stopwords.length === 0) {
    collector.add("matcherLexicon.stopwords", "expected a non-empty array of strings");
  } else {
    stopwords.forEach((word: unknown, index: number) => {
      if (!nonEmpty(word)) collector.add(`matcherLexicon.stopwords[${index}]`, "expected a non-empty string");
    });
  }

  const synonyms = collector.obj(lexicon["synonyms"], "matcherLexicon.synonyms");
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
