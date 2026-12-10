import { describe, expect, test } from "vitest";
import {
  ContentError,
  guideLexicon,
  loadGuideLexicon,
  loadMatcherLexicon,
  loadScenario,
  loadTask,
  matcherLexicon,
  scenarios,
  tasks,
} from "./index.ts";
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

describe("shipped content", () => {
  test("loads all scenarios, sorted by number", () => {
    expect(scenarios.map((scenario) => scenario.id)).toEqual(["s01-strong-password", "s06-bank-otp", "s07-phishing-email"]);
    for (const scenario of scenarios) {
      const phases = Object.values(scenario.nodes).map((node) => node.phase);
      expect(phases).toContain("ruko");
      expect(phases).toContain("practise");
      expect(phases).toContain("done");
      for (const node of Object.values(scenario.nodes)) {
        if (node.interaction.type === "choice") {
          expect(node.interaction.options.some((option) => option.safe)).toBe(true);
          expect(node.interaction.options.some((option) => !option.safe)).toBe(true);
        }
      }
    }
  });

  test("loads all tasks", () => {
    expect(tasks.map((task) => task.id).sort()).toEqual(["files.create-folder", "files.delete-file", "files.rename-file"]);
    expect(tasks.find((task) => task.id === "files.delete-file")?.risky).toBeDefined();
    expect(tasks.find((task) => task.id === "files.rename-file")?.risky).toBeUndefined();
    expect(tasks.find((task) => task.id === "files.create-folder")?.steps).toHaveLength(5);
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
