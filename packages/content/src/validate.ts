/**
 * Runtime structural validation for content JSON. Hand-written guards, no deps.
 * Only relative imports and `import type` from @saarthi/core, so it runs under
 * `node --experimental-strip-types` (see validate-cli.ts).
 *
 * Both loaders collect ALL problems and throw one ContentError listing them.
 * Scenario graph checks (reachability, dangling `next`, ruko/practise present...)
 * come from core's validateScenarioGraph and are merged into the problem list.
 */
import type { Scenario, TaskDef } from "@saarthi/core";
import { validateScenarioGraph } from "@saarthi/core";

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
const VAR_RE = /\$\{([^}]*)\}/g;

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function isStr(v: unknown): v is string {
  return typeof v === "string";
}
function nonEmpty(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

class Collector {
  readonly problems: string[] = [];
  add(path: string, msg: string): void {
    this.problems.push(`${path}: ${msg}`);
  }

  obj(v: unknown, path: string): Obj | undefined {
    if (isObj(v)) return v;
    this.add(path, "expected an object");
    return undefined;
  }
  str(o: Obj, key: string, path: string): string | undefined {
    const v = o[key];
    if (nonEmpty(v)) return v;
    this.add(`${path}.${key}`, "expected a non-empty string");
    return undefined;
  }
  enumOf(o: Obj, key: string, allowed: readonly string[], path: string): string | undefined {
    const v = o[key];
    if (isStr(v) && allowed.includes(v)) return v;
    this.add(`${path}.${key}`, `expected one of ${allowed.join(" | ")}, got ${JSON.stringify(v)}`);
    return undefined;
  }
  bool(o: Obj, key: string, path: string): void {
    if (typeof o[key] !== "boolean") this.add(`${path}.${key}`, "expected a boolean");
  }
  /** LocalizedText with non-empty en AND hi. Returns it when valid. */
  loc(v: unknown, path: string): { en: string; hi: string } | undefined {
    if (!isObj(v)) {
      this.add(path, "expected { en, hi }");
      return undefined;
    }
    let ok = true;
    for (const lang of ["en", "hi"] as const) {
      if (!nonEmpty(v[lang])) {
        this.add(`${path}.${lang}`, "missing or empty (both en and hi are required)");
        ok = false;
      }
    }
    return ok ? { en: v["en"] as string, hi: v["hi"] as string } : undefined;
  }
  locOpt(o: Obj, key: string, path: string): void {
    if (o[key] !== undefined) this.loc(o[key], `${path}.${key}`);
  }
}

// ---------------------------------------------------------------------------
// Scenario
// ---------------------------------------------------------------------------

function checkScenarioInteraction(c: Collector, v: unknown, path: string): void {
  const it = c.obj(v, path);
  if (!it) return;
  const type = it["type"];
  if (type === "continue") {
    c.str(it, "next", path);
  } else if (type === "end") {
    // nothing else
  } else if (type === "choice") {
    if (it["ruko"] !== undefined && typeof it["ruko"] !== "boolean") c.add(`${path}.ruko`, "expected a boolean");
    const opts = it["options"];
    if (!Array.isArray(opts)) {
      c.add(`${path}.options`, "expected an array");
      return;
    }
    if (opts.length < 2 || opts.length > 3) c.add(`${path}.options`, `expected 2-3 options, got ${opts.length}`);
    let safeCount = 0;
    opts.forEach((raw: unknown, i: number) => {
      const p = `${path}.options[${i}]`;
      const o = c.obj(raw, p);
      if (!o) return;
      c.str(o, "id", p);
      c.loc(o["label"], `${p}.label`);
      c.str(o, "next", p);
      c.bool(o, "safe", p);
      if (o["safe"] === true) safeCount++;
      c.locOpt(o, "feedback", p);
    });
    if (opts.length > 0 && safeCount === 0) c.add(path, "no option is marked safe: true");
  } else {
    c.add(`${path}.type`, `expected continue | choice | end, got ${JSON.stringify(type)}`);
  }
}

export function loadScenario(json: unknown): Scenario {
  const c = new Collector();
  const s = c.obj(json, "scenario");
  if (!s) throw new ContentError("Invalid scenario", c.problems);

  const id = c.str(s, "id", "scenario");
  if (id !== undefined && !SCENARIO_ID.test(id)) c.add("scenario.id", `must match ${SCENARIO_ID} (got "${id}")`);
  const num = s["number"];
  if (typeof num !== "number" || !Number.isInteger(num) || num < 1 || num > 17) {
    c.add("scenario.number", "expected an integer 1..17");
  } else if (id !== undefined && SCENARIO_ID.test(id) && Number(id.slice(1, 3)) !== num) {
    c.add("scenario.number", `${num} does not match the number in id "${id}"`);
  }
  c.enumOf(s, "module", MODULES, "scenario");
  c.loc(s["title"], "scenario.title");
  c.loc(s["keyLesson"], "scenario.keyLesson");
  const dur = s["durationMin"];
  if (typeof dur !== "number" || !Number.isFinite(dur) || dur < 3 || dur > 7) c.add("scenario.durationMin", "expected a number 3..7");
  c.enumOf(s, "app", APPS, "scenario");
  const start = c.str(s, "start", "scenario");

  const nodes = s["nodes"];
  if (!isObj(nodes)) {
    c.add("scenario.nodes", "expected an object keyed by node id");
  } else {
    const keys = Object.keys(nodes);
    if (keys.length === 0) c.add("scenario.nodes", "must not be empty");
    if (start !== undefined && !(start in nodes)) c.add("scenario.start", `"${start}" is not a node id`);
    for (const key of keys) {
      const p = `scenario.nodes.${key}`;
      const n = c.obj(nodes[key], p);
      if (!n) continue;
      const nid = c.str(n, "id", p);
      if (nid !== undefined && nid !== key) c.add(`${p}.id`, `"${nid}" does not match its key "${key}"`);
      c.enumOf(n, "phase", PHASES, p);
      c.loc(n["say"], `${p}.say`);
      c.locOpt(n, "hint", p);
      if (n["audio"] !== undefined) {
        const a = c.obj(n["audio"], `${p}.audio`);
        if (a) for (const l of ["en", "hi"]) if (a[l] !== undefined && !nonEmpty(a[l])) c.add(`${p}.audio.${l}`, "expected a non-empty string");
      }
      if (n["screen"] !== undefined) c.obj(n["screen"], `${p}.screen`);
      checkScenarioInteraction(c, n["interaction"], `${p}.interaction`);
    }
  }

  // Structural problems found above mean the value may not be a Scenario at all,
  // so only run the graph validation on a structurally sound scenario.
  if (c.problems.length === 0) {
    // Safe: structure was validated field by field above.
    c.problems.push(...validateScenarioGraph(json as Scenario).map((m) => `graph: ${m}`));
  }

  if (c.problems.length > 0) throw new ContentError(`Invalid scenario${id ? ` "${id}"` : ""}`, c.problems);
  return json as Scenario;
}

// ---------------------------------------------------------------------------
// Task
// ---------------------------------------------------------------------------

function checkTarget(c: Collector, v: unknown, path: string): void {
  const t = c.obj(v, path);
  if (!t) return;
  c.str(t, "role", path);
  c.loc(t["name"], `${path}.name`);
  if (t["app"] !== undefined && !nonEmpty(t["app"])) c.add(`${path}.app`, "expected a non-empty string");
}

/** Validates a CheckSpec; returns its `created.captureAs` name if any. */
function checkSpec(c: Collector, v: unknown, path: string): string | undefined {
  const k = c.obj(v, path);
  if (!k) return undefined;
  const kind = c.enumOf(k, "kind", CHECK_KINDS, path);
  switch (kind) {
    case "appActive":
      c.str(k, "app", path);
      break;
    case "folderShowing":
      c.str(k, "app", path);
      c.enumOf(k, "folder", FOLDERS, path);
      break;
    case "uiVisible":
      checkTarget(c, k["target"], `${path}.target`);
      break;
    case "created":
      c.enumOf(k, "in", FOLDERS, path);
      c.enumOf(k, "itemType", ITEM_TYPES, path);
      if (k["captureAs"] !== undefined) {
        if (!nonEmpty(k["captureAs"])) c.add(`${path}.captureAs`, "expected a non-empty string");
        else return k["captureAs"];
      }
      break;
    case "exists":
      c.enumOf(k, "in", FOLDERS, path);
      c.enumOf(k, "itemType", ITEM_TYPES, path);
      c.str(k, "name", path);
      break;
    case "setting": {
      c.str(k, "key", path);
      const e = k["equals"];
      if (!(isStr(e) || typeof e === "number" || typeof e === "boolean")) c.add(`${path}.equals`, "expected string | number | boolean");
      break;
    }
    default:
      break;
  }
  return undefined;
}

function varsIn(text: { en: string; hi: string } | undefined): string[] {
  if (!text) return [];
  const out: string[] = [];
  for (const s of [text.en, text.hi]) for (const m of s.matchAll(VAR_RE)) out.push(m[1] ?? "");
  return out;
}

export function loadTask(json: unknown): TaskDef {
  const c = new Collector();
  const t = c.obj(json, "task");
  if (!t) throw new ContentError("Invalid task", c.problems);

  const id = c.str(t, "id", "task");
  if (id !== undefined && !TASK_ID.test(id)) c.add("task.id", `must match ${TASK_ID} (got "${id}")`);
  c.enumOf(t, "category", CATEGORIES, "task");
  c.loc(t["title"], "task.title");

  const al = c.obj(t["aliases"], "task.aliases");
  if (al) {
    for (const lang of ["en", "hi"]) {
      const arr = al[lang];
      if (!Array.isArray(arr) || arr.length === 0) c.add(`task.aliases.${lang}`, "expected a non-empty array of strings");
      else arr.forEach((a: unknown, i: number) => { if (!nonEmpty(a)) c.add(`task.aliases.${lang}[${i}]`, "expected a non-empty string"); });
    }
  }

  if (t["risky"] !== undefined) {
    const r = c.obj(t["risky"], "task.risky");
    if (r) c.loc(r["tip"], "task.risky.tip");
  }

  const done = c.loc(t["done"], "task.done");

  const osRaw = t["supportedOs"];
  const supportedOs: string[] = [];
  if (!Array.isArray(osRaw) || osRaw.length === 0) {
    c.add("task.supportedOs", "expected a non-empty array of OS ids");
  } else {
    osRaw.forEach((o: unknown, i: number) => {
      if (isStr(o) && OS_IDS.includes(o)) supportedOs.push(o);
      else c.add(`task.supportedOs[${i}]`, `expected one of ${OS_IDS.join(" | ")}, got ${JSON.stringify(o)}`);
    });
  }

  const captured = new Set<string>();
  const allCaptured = new Set<string>();
  const steps = t["steps"];
  if (!Array.isArray(steps) || steps.length === 0) {
    c.add("task.steps", "expected a non-empty array");
  } else {
    steps.forEach((raw: unknown, i: number) => {
      const p = `task.steps[${i}]`;
      const st = c.obj(raw, p);
      if (!st) return;
      c.str(st, "id", p);
      const say = c.loc(st["say"], `${p}.say`);
      c.locOpt(st, "hint", p);
      const used: Array<[string, string]> = varsIn(say).map((v) => [v, `${p}.say`]);
      const own = checkSpec(c, st["check"], `${p}.check`);

      const plats = c.obj(st["platforms"], `${p}.platforms`);
      const stepCaptures: string[] = own ? [own] : [];
      if (plats) {
        for (const key of Object.keys(plats)) {
          const pp = `${p}.platforms.${key}`;
          if (!OS_IDS.includes(key)) c.add(pp, `unknown OS id (expected ${OS_IDS.join(" | ")})`);
          const d = c.obj(plats[key], pp);
          if (!d) continue;
          if (d["say"] !== undefined) used.push(...varsIn(c.loc(d["say"], `${pp}.say`)).map((v): [string, string] => [v, `${pp}.say`]));
          // null = "no on-screen element to point at"
          if (d["target"] !== undefined && d["target"] !== null) checkTarget(c, d["target"], `${pp}.target`);
          if (d["check"] !== undefined) {
            const cap = checkSpec(c, d["check"], `${pp}.check`);
            if (cap) stepCaptures.push(cap);
          }
        }
        for (const os of supportedOs) if (!(os in plats)) c.add(`${p}.platforms`, `missing entry for supported OS "${os}"`);
      }

      for (const [name, where] of used) {
        if (!captured.has(name)) c.add(where, `\${${name}} is not captured by an earlier step's created.captureAs`);
      }
      for (const name of stepCaptures) {
        captured.add(name);
        allCaptured.add(name);
      }
    });
  }
  for (const name of varsIn(done)) {
    if (!allCaptured.has(name)) c.add("task.done", `\${${name}} is not captured by any step's created.captureAs`);
  }

  if (c.problems.length > 0) throw new ContentError(`Invalid task${id ? ` "${id}"` : ""}`, c.problems);
  return json as TaskDef;
}
