import { describe, expect, it } from "vitest";
import { ContentError, loadScenario, loadTask, scenarios, tasks } from "./index.ts";
import s06 from "../scenarios/s06-bank-otp.json";
import createFolder from "../tasks/files.create-folder.json";

function problemsOf(fn: () => unknown): string[] {
  try {
    fn();
  } catch (e) {
    if (e instanceof ContentError) return e.problems;
    throw e;
  }
  throw new Error("expected loader to throw");
}

/** Clone `v` and set (or, with `undefined`, delete) values at dotted paths, e.g. "nodes.setup.phase". */
function mutate(v: unknown, changes: Record<string, unknown>): unknown {
  const copy: unknown = structuredClone(v);
  for (const [path, value] of Object.entries(changes)) {
    const keys = path.split(".");
    const last = keys.pop() ?? "";
    let cur: unknown = copy;
    for (const k of keys) {
      if (typeof cur !== "object" || cur === null) throw new Error(`bad path ${path}`);
      cur = (cur as Record<string, unknown>)[k];
    }
    if (typeof cur !== "object" || cur === null) throw new Error(`bad path ${path}`);
    if (value === undefined) delete (cur as Record<string, unknown>)[last];
    else (cur as Record<string, unknown>)[last] = value;
  }
  return copy;
}

describe("shipped content", () => {
  it("loads all scenarios, sorted by number", () => {
    expect(scenarios.map((s) => s.id)).toEqual(["s01-strong-password", "s06-bank-otp", "s07-phishing-email"]);
    for (const s of scenarios) {
      const phases = Object.values(s.nodes).map((n) => n.phase);
      expect(phases).toContain("ruko");
      expect(phases).toContain("practise");
      expect(phases).toContain("done");
      for (const n of Object.values(s.nodes)) {
        if (n.interaction.type === "choice") {
          expect(n.interaction.options.some((o) => o.safe)).toBe(true);
          expect(n.interaction.options.some((o) => !o.safe)).toBe(true);
        }
      }
    }
  });

  it("loads all tasks", () => {
    expect(tasks.map((t) => t.id).sort()).toEqual(["files.create-folder", "files.delete-file", "files.rename-file"]);
    expect(tasks.find((t) => t.id === "files.delete-file")?.risky).toBeDefined();
    expect(tasks.find((t) => t.id === "files.rename-file")?.risky).toBeUndefined();
    expect(tasks.find((t) => t.id === "files.create-folder")?.steps).toHaveLength(5);
  });
});

describe("scenario validation", () => {
  it("reports every problem in a broken fixture", () => {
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

  it("merges graph problems from core (dangling next)", () => {
    const bad = mutate(s06, { "nodes.setup.interaction.next": "nowhere" });
    expect(problemsOf(() => loadScenario(bad)).join("\n")).toContain("nowhere");
  });

  it("rejects non-objects", () => {
    expect(problemsOf(() => loadScenario(42))).toHaveLength(1);
  });
});

describe("task validation", () => {
  it("reports missing hi, bad enum and unknown var together", () => {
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

  it("requires a var to be captured by an EARLIER step", () => {
    const bad = mutate(createFolder, { "steps.4.say.en": "Name ${folderName}" });
    expect(problemsOf(() => loadTask(bad)).join("\n")).toContain("task.steps[4].say");
  });

  it("rejects bad task id and empty steps", () => {
    const bad = mutate(createFolder, { id: "Files_Create", steps: [] });
    const problems = problemsOf(() => loadTask(bad)).join("\n");
    expect(problems).toContain("task.id");
    expect(problems).toContain("task.steps");
  });
});
