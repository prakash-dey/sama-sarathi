import { describe, expect, test } from "vitest";
import {
  ContentError,
  guideLexicon,
  loadGuideLexicon,
  loadMatcherLexicon,
  loadPracticeSupport,
  loadQuiz,
  loadScenario,
  loadTask,
  matcherLexicon,
  practiceSupport,
  quiz,
  scenarios,
  tasks,
} from "./index.ts";
import { matchTask } from "@saarthi/core";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import s06 from "../scenarios/s06-bank-otp.json";
import createFolder from "../tasks/files.create-folder.json";

function problemsOf(load: () => unknown): string[] {
  try {
    load();
  } catch (error) {
    if (error instanceof ContentError) return error.problems;
    throw error;
  }
  throw new Error("expected loader to throw");
}

/** Clone `source` and set (or, with `undefined`, delete) values at dotted paths, e.g. "nodes.setup.phase". */
function mutate(source: unknown, changes: Record<string, unknown>): unknown {
  const copy: unknown = structuredClone(source);
  for (const [path, value] of Object.entries(changes)) {
    const keys = path.split(".");
    const last = keys.pop() ?? "";
    let current: unknown = copy;
    for (const key of keys) {
      if (typeof current !== "object" || current === null) throw new Error(`bad path ${path}`);
      current = (current as Record<string, unknown>)[key];
    }
    if (typeof current !== "object" || current === null) throw new Error(`bad path ${path}`);
    if (value === undefined) delete (current as Record<string, unknown>)[last];
    else (current as Record<string, unknown>)[last] = value;
  }
  return copy;
}

const MODULE_QUESTION_COUNTS: Record<string, number> = { "computer-basics": 3, "online-safety": 3, "ai-wisely": 3, capstone: 1 };
const TASKS_PER_CATEGORY: Record<string, number> = { files: 8, documents: 6, internet: 8, settings: 5, apps: 3 };
/** Apps the Windows reader knows (crates/saarthi-system/data/windows11-apps.json). Tasks may only name these. */
const WINDOWS_APPS: string[] = Object.keys((JSON.parse(readFileSync(fileURLToPath(new URL("../../../crates/saarthi-system/data/windows11-apps.json", import.meta.url)), "utf8")) as { apps: Record<string, unknown> }).apps);

describe("shipped content", () => {
  test("loads all 17 scenarios, sorted by number", () => {
    expect(scenarios.map((scenario) => scenario.number)).toEqual(Array.from({ length: 17 }, (_unused, index) => index + 1));
    for (const scenario of scenarios) {
      const nodes = Object.values(scenario.nodes);
      const phases = nodes.map((node) => node.phase);
      expect(nodes.length, scenario.id).toBeGreaterThanOrEqual(6);
      expect(nodes.length, scenario.id).toBeLessThanOrEqual(10);
      expect(phases).toContain("practise");
      expect(phases).toContain("done");
      // The capstone is the one story with no Ruko: its three decisions are all unprompted practise.
      if (scenario.module !== "capstone") expect(phases, scenario.id).toContain("ruko");
      for (const node of nodes) {
        if (node.interaction.type === "choice") {
          expect(node.hint, `${scenario.id}/${node.id} needs a hint`).toBeDefined();
          expect(node.interaction.options.some((option) => option.safe)).toBe(true);
          expect(node.interaction.options.some((option) => !option.safe)).toBe(true);
          for (const option of node.interaction.options) expect(option.feedback, `${scenario.id}/${option.id} needs feedback`).toBeDefined();
        }
      }
    }
  });

  test("the capstone has three unprompted decision points", () => {
    const capstone = scenarios.find((scenario) => scenario.module === "capstone");
    const decisions = Object.values(capstone?.nodes ?? {}).filter((node) => node.interaction.type === "choice");
    expect(decisions).toHaveLength(3);
    for (const node of decisions) {
      expect(node.phase).toBe("practise");
      expect(node.interaction.type === "choice" && node.interaction.ruko).toBeFalsy();
    }
  });

  test("loads 30 tasks spread over the five categories", () => {
    expect(tasks).toHaveLength(30);
    const counts: Record<string, number> = {};
    for (const task of tasks) counts[task.category] = (counts[task.category] ?? 0) + 1;
    expect(counts).toEqual(TASKS_PER_CATEGORY);
    expect(tasks.find((task) => task.id === "files.delete-file")?.risky).toBeDefined();
    expect(tasks.find((task) => task.id === "files.rename-file")?.risky).toBeUndefined();
    expect(tasks.find((task) => task.id === "files.create-folder")?.steps).toHaveLength(5);
  });

  test("risky tasks carry a tip", () => {
    const risky = ["files.delete-file", "internet.download-file", "internet.sign-in-account", "settings.change-password", "apps.install-from-store"];
    for (const taskId of risky) expect(tasks.find((task) => task.id === taskId)?.risky, taskId).toBeDefined();
  });

  test("tasks only name apps the Windows reader knows", () => {
    for (const task of tasks) {
      for (const taskStep of task.steps) {
        const named: string[] = [];
        if (taskStep.check.kind === "appActive") named.push(taskStep.check.app);
        if (taskStep.check.kind === "uiVisible" && taskStep.check.target.app) named.push(taskStep.check.target.app);
        const pointer = taskStep.platforms.windows11?.target;
        if (pointer?.app) named.push(pointer.app);
        for (const app of named) expect(WINDOWS_APPS, `${task.id}/${taskStep.id} uses unknown app "${app}"`).toContain(app);
      }
    }
  });

  test("askLearner is only used for things the computer cannot check", () => {
    // Settings tasks end on a real setting check, never on a question.
    for (const task of tasks.filter((entry) => entry.category === "settings" && entry.id !== "settings.change-password")) {
      expect(task.steps.some((taskStep) => taskStep.check.kind === "askLearner"), task.id).toBe(false);
    }
  });

  test("every task's own aliases find that task first, with no collision", () => {
    for (const task of tasks) {
      for (const lang of ["en", "hi", "hinglish"] as const) {
        for (const alias of task.aliases[lang] ?? []) {
          const matches = matchTask(alias, tasks, lang, matcherLexicon);
          expect(matches[0]?.taskId, `"${alias}" (${task.id})`).toBe(task.id);
          const runnerUp = matches[1];
          if (runnerUp) expect(runnerUp.score, `"${alias}" ties with ${runnerUp.taskId}`).toBeLessThan(matches[0]?.score ?? 0);
        }
      }
    }
  });

  test("practice support lists only real tasks", () => {
    expect(practiceSupport.supportedInPractice).toEqual(expect.arrayContaining(["files.create-folder", "files.rename-file", "files.delete-file"]));
    for (const taskId of practiceSupport.supportedInPractice) expect(tasks.map((task) => task.id)).toContain(taskId);
  });

  test("the quiz has 10 questions across the four modules", () => {
    expect(quiz.questions).toHaveLength(10);
    const counts: Record<string, number> = {};
    for (const question of quiz.questions) counts[question.module] = (counts[question.module] ?? 0) + 1;
    expect(counts).toEqual(MODULE_QUESTION_COUNTS);
  });
});

describe("quiz validation", () => {
  test("rejects wrong counts, duplicate ids, two correct options and an empty Hindi text", () => {
    const bad = mutate(quiz, {
      "questions.1.id": quiz.questions[0]?.id,
      "questions.2.options.0.correct": true,
      "questions.2.options.1.correct": true,
      "questions.3.prompt.hi": "",
      "questions.4.options": quiz.questions[4]?.options.slice(0, 2),
    });
    const problems = problemsOf(() => loadQuiz(bad)).join("\n");
    expect(problems).toContain("duplicate question id");
    expect(problems).toContain("questions[2].options: expected exactly one correct");
    expect(problems).toContain("questions[3].prompt.hi");
    expect(problems).toContain("questions[4].options: expected exactly 3 options");
  });

  test("rejects a quiz with the wrong number of questions", () => {
    expect(problemsOf(() => loadQuiz({ id: "pre-post", questions: quiz.questions.slice(0, 9) })).join("\n")).toContain("expected exactly 10 questions");
  });
});

describe("practice support validation", () => {
  test("rejects unknown and duplicate ids", () => {
    const bad = { supportedInPractice: ["files.create-folder", "files.create-folder", "files.nope"] };
    const problems = problemsOf(() => loadPracticeSupport(bad, tasks.map((task) => task.id))).join("\n");
    expect(problems).toContain("duplicate task id");
    expect(problems).toContain("unknown task id");
  });
});

describe("screen validation", () => {
  test("accepts plain strings and { en, hi } for text fields", () => {
    const fine = mutate(s06, { "nodes.action.screen.contact": "PRAYAS-ALRT", "nodes.action.screen.messages.0.text": "plain text" });
    expect(() => loadScenario(fine)).not.toThrow();
  });

  test("rejects a text field missing hi, unknown fields and the wrong app's shape", () => {
    const bad = mutate(s06, {
      "nodes.action.screen.messages.0.text": { en: "only english" },
      "nodes.action.screen.sparkle": true,
      "nodes.ruko.screen": { url: "https://example.com", title: "A browser screen in a chat story" },
    });
    const problems = problemsOf(() => loadScenario(bad)).join("\n");
    expect(problems).toContain("nodes.action.screen.messages[0].text.hi");
    expect(problems).toContain("nodes.action.screen.sparkle");
    expect(problems).toContain("nodes.ruko.screen.contact: is required");
    expect(problems).toContain("nodes.ruko.screen.url");
  });

  test("only a desktop scenario may switch app per node", () => {
    const switched = mutate(s06, { "nodes.action.screen.app": "mail" });
    expect(problemsOf(() => loadScenario(switched)).join("\n")).toContain("only a \"desktop\" scenario may switch app per node");
    const capstone = scenarios.find((scenario) => scenario.module === "capstone");
    expect(capstone && Object.values(capstone.nodes).some((node) => node.screen?.["app"] === "mail")).toBe(true);
  });
});

describe("scenario validation", () => {
  test("reports every problem in a broken fixture", () => {
    const bad = mutate(s06, {
      "title.hi": undefined,
      module: "nope",
      id: "Bad_ID",
      durationMin: 12,
      "nodes.setup.phase": "intro",
      "nodes.ruko.interaction.options.0.feedback.hi": "",
    });
    const problems = problemsOf(() => loadScenario(bad)).join("\n");
    expect(problems).toContain("scenario.title.hi");
    expect(problems).toContain("scenario.module");
    expect(problems).toContain("scenario.id");
    expect(problems).toContain("scenario.durationMin");
    expect(problems).toContain("scenario.nodes.setup.phase");
    expect(problems).toContain("options[0].feedback.hi");
  });

  test("merges graph problems from core (dangling next)", () => {
    const bad = mutate(s06, { "nodes.setup.interaction.next": "nowhere" });
    expect(problemsOf(() => loadScenario(bad)).join("\n")).toContain("nowhere");
  });

  test("rejects non-objects", () => {
    expect(problemsOf(() => loadScenario(42))).toHaveLength(1);
  });
});

describe("task validation", () => {
  test("reports missing hi, bad enum and unknown var together", () => {
    const bad = mutate(createFolder, {
      "steps.0.say.hi": undefined,
      category: "weather",
      "steps.1.check.folder": "nowhere",
      "steps.1.say.en": "Open ${ghost} now",
      "done.en": "Done ${other}",
      "steps.2.platforms.windows11": undefined,
    });
    const problems = problemsOf(() => loadTask(bad)).join("\n");
    expect(problems).toContain("task.steps[0].say.hi");
    expect(problems).toContain("task.category");
    expect(problems).toContain("task.steps[1].check.folder");
    expect(problems).toContain("${ghost}");
    expect(problems).toContain("${other}");
    expect(problems).toContain('missing entry for supported OS "windows11"');
  });

  test("requires non-empty hinglish and the same placeholders in en, hi and hinglish", () => {
    const missing = mutate(createFolder, { "title.hinglish": "" });
    expect(problemsOf(() => loadTask(missing)).join("\n")).toContain("task.title.hinglish");
    const mismatch = mutate(createFolder, { "done.hinglish": "Ho gaya ${somethingElse}" });
    expect(problemsOf(() => loadTask(mismatch)).join("\n")).toContain("task.done.hinglish: placeholders differ from en");
  });

  test("requires a var to be captured by an EARLIER step", () => {
    const bad = mutate(createFolder, { "steps.4.say.en": "Name ${folderName}" });
    expect(problemsOf(() => loadTask(bad)).join("\n")).toContain("task.steps[4].say");
  });

  test("accepts selected / renamed / deleted and applies capture rules to their captureAs", () => {
    const withKinds = mutate(createFolder, {
      "steps.2.check": { kind: "selected", in: "documents", itemType: "file", captureAs: "fileName" },
      "steps.3.check": { kind: "renamed", in: "documents", itemType: "file", captureAs: "newName" },
      "steps.4.check": { kind: "deleted", in: "documents", name: "${fileName}", itemType: "file" },
      "done.en": "Now called ${newName}",
      "done.hi": "अब ${newName}",
      "done.hinglish": "Ab ${newName}",
    });
    expect(() => loadTask(withKinds)).not.toThrow();
  });

  test("rejects malformed selected / renamed / deleted specs", () => {
    const bad = mutate(createFolder, {
      "steps.2.check": { kind: "selected", in: "nowhere", itemType: "file" },
      "steps.3.check": { kind: "renamed", in: "documents", itemType: "file", captureAs: "" },
      "steps.4.check": { kind: "deleted", in: "documents", itemType: "file" },
    });
    const problems = problemsOf(() => loadTask(bad)).join("\n");
    expect(problems).toContain("task.steps[2].check.in");
    expect(problems).toContain("task.steps[3].check.captureAs");
    expect(problems).toContain("task.steps[4].check.name");
  });

  test("rejects bad task id and empty steps", () => {
    const bad = mutate(createFolder, { id: "Files_Create", steps: [] });
    const problems = problemsOf(() => loadTask(bad)).join("\n");
    expect(problems).toContain("task.id");
    expect(problems).toContain("task.steps");
  });
});

describe("setting and alias rules", () => {
  test("rejects a setting key the watcher cannot read", () => {
    const bad = mutate(createFolder, { "steps.0.check": { kind: "setting", key: "display.brightness", equals: 50 } });
    expect(problemsOf(() => loadTask(bad)).join("\n")).toContain("unsupported setting key");
  });

  test("requires at least four English aliases", () => {
    const bad = mutate(createFolder, { "aliases.en": ["one", "two"] });
    expect(problemsOf(() => loadTask(bad)).join("\n")).toContain("task.aliases.en");
  });

  test("requires Hinglish aliases", () => {
    const bad = mutate(createFolder, { "aliases.hinglish": [] });
    expect(problemsOf(() => loadTask(bad)).join("\n")).toContain("task.aliases.hinglish");
  });

  test("Hinglish aliases must be Latin script", () => {
    const bad = mutate(createFolder, { "aliases.hinglish.0": "फ़ोल्डर बनाओ" });
    expect(problemsOf(() => loadTask(bad)).join("\n")).toContain("Latin script");
  });

  test("every shipped task has Devanagari hi aliases and Latin hinglish aliases", () => {
    for (const task of tasks) {
      for (const alias of task.aliases.hi) expect(alias, task.id).toMatch(/[\u0900-\u097F]/);
      for (const alias of task.aliases.hinglish ?? []) expect(alias, task.id).not.toMatch(/[\u0900-\u097F]/);
    }
  });
});

describe("lexicons", () => {
  test("shipped lexicons load with both languages for every place", () => {
    expect(Object.keys(guideLexicon.places).sort()).toEqual(["desktop", "documents", "downloads", "home", "other", "pictures"]);
    expect(matcherLexicon.maxResults).toBeGreaterThanOrEqual(1);
    expect(matcherLexicon.stopwords.length).toBeGreaterThan(0);
  });

  test("guide lexicon reports missing place, empty hi and unknown variable", () => {
    const bad = mutate(guideLexicon, {
      "places.desktop": undefined,
      "itemTypes.file.hi": "",
      "offTrackCreated.en": "Made ${thing}",
    });
    const problems = problemsOf(() => loadGuideLexicon(bad)).join("\n");
    expect(problems).toContain("guideLexicon.places.desktop");
    expect(problems).toContain("guideLexicon.itemTypes.file.hi");
    expect(problems).toContain("${thing}");
  });

  test("matcher lexicon rejects out-of-range minScore, maxResults and empty stopwords", () => {
    const bad = mutate(matcherLexicon, { minScore: 1.5, maxResults: 0, stopwords: [] });
    const problems = problemsOf(() => loadMatcherLexicon(bad)).join("\n");
    expect(problems).toContain("matcherLexicon.minScore");
    expect(problems).toContain("matcherLexicon.maxResults");
    expect(problems).toContain("matcherLexicon.stopwords");
  });
});
