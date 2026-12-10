import { describe, expect, test } from "vitest";
import type { Scenario, ScenarioEffect, ScenarioNode, ScenarioRunState } from "../types";
import { scenarioResult, startScenario, stepScenario, validateScenarioGraph } from "./engine";

const localized = (en: string) => ({ en, hi: `${en}-hi` });

function fixture(): Scenario {
  const nodes: Record<string, ScenarioNode> = {
    setup: {
      id: "setup",
      phase: "setup",
      say: localized("setup"),
      audio: { en: "a-setup" },
      interaction: { type: "continue", next: "action" },
    },
    action: {
      id: "action",
      phase: "action",
      say: localized("action"),
      hint: localized("action-hint"),
      interaction: { type: "continue", next: "ruko" },
    },
    ruko: {
      id: "ruko",
      phase: "ruko",
      say: localized("ruko"),
      hint: localized("ruko-hint"),
      interaction: {
        type: "choice",
        ruko: true,
        options: [
          { id: "bad", label: localized("bad"), next: "explain", safe: false, feedback: localized("fb-bad") },
          { id: "good", label: localized("good"), next: "explain", safe: true },
        ],
      },
    },
    explain: {
      id: "explain",
      phase: "explain",
      say: localized("explain"),
      interaction: { type: "continue", next: "practise" },
    },
    practise: {
      id: "practise",
      phase: "practise",
      say: localized("practise"),
      interaction: {
        type: "choice",
        options: [
          { id: "bad", label: localized("bad"), next: "end", safe: false, feedback: localized("fb-p-bad") },
          { id: "good", label: localized("good"), next: "end", safe: true },
        ],
      },
    },
    end: { id: "end", phase: "done", say: localized("end"), interaction: { type: "end" } },
  };
  return {
    id: "s-test",
    number: 1,
    module: "online-safety",
    title: localized("title"),
    keyLesson: localized("lesson"),
    durationMin: 4,
    app: "mail",
    start: "setup",
    nodes,
  };
}

const types = (effects: ScenarioEffect[]) => effects.map((x) => x.type);

function run(scenario: Scenario, steps: Parameters<typeof stepScenario>[2][]): {
  state: ScenarioRunState;
  effects: ScenarioEffect[];
} {
  let current = startScenario(scenario, 1);
  for (const event of steps) current = stepScenario(scenario, current.state, event);
  return current;
}

const toRuko = [{ type: "continue" }, { type: "continue" }] as const;

describe("startScenario", () => {
  test("enters start node with showNode then speak (with audio)", () => {
    const scenario = fixture();
    const { state, effects } = startScenario(scenario, 2);
    expect(state).toMatchObject({
      scenarioId: "s-test",
      nodeId: "setup",
      history: ["setup"],
      decisions: [],
      hintsUsed: 0,
      attempt: 2,
      status: "running",
    });
    expect(types(effects)).toEqual(["showNode", "speak"]);
    expect(effects[1]).toEqual({ type: "speak", text: localized("setup"), audio: { en: "a-setup" } });
  });
  test("reports invalid for missing start without throwing", () => {
    const scenario = { ...fixture(), start: "nope" };
    const { effects } = startScenario(scenario, 1);
    expect(types(effects)).toEqual(["invalid"]);
  });
});

describe("continue", () => {
  test("moves to next node and extends history", () => {
    const scenario = fixture();
    const { state, effects } = run(scenario, [{ type: "continue" }]);
    expect(state.nodeId).toBe("action");
    expect(state.history).toEqual(["setup", "action"]);
    expect(types(effects)).toEqual(["showNode", "speak"]);
  });
  test("entering a ruko choice emits ruko, showNode, speak in order", () => {
    const scenario = fixture();
    const { effects } = run(scenario, [...toRuko]);
    expect(types(effects)).toEqual(["ruko", "showNode", "speak"]);
  });
  test("a choice without ruko flag does not emit ruko", () => {
    const scenario = fixture();
    const { effects } = run(scenario, [...toRuko, { type: "choose", optionId: "good" }, { type: "continue" }]);
    expect(types(effects)).toEqual(["showNode", "speak"]);
  });
  test("is invalid on a choice node and returns the same state", () => {
    const scenario = fixture();
    const before = run(scenario, [...toRuko]).state;
    const { state, effects } = stepScenario(scenario, before, { type: "continue" });
    expect(state).toBe(before);
    expect(types(effects)).toEqual(["invalid"]);
  });
  test("is invalid when next node is missing", () => {
    const scenario = fixture();
    scenario.nodes["setup"] = { ...scenario.nodes["setup"]!, interaction: { type: "continue", next: "ghost" } };
    const started = startScenario(scenario, 1).state;
    const out = stepScenario(scenario, started, { type: "continue" });
    expect(out.state).toBe(started);
    expect(types(out.effects)).toEqual(["invalid"]);
  });
});

describe("choose", () => {
  test("records a decision with phase and tryNumber 1, speaks feedback before entering next", () => {
    const scenario = fixture();
    const { state, effects } = run(scenario, [...toRuko, { type: "choose", optionId: "bad" }]);
    expect(state.decisions).toEqual([
      { nodeId: "ruko", phase: "ruko", optionId: "bad", safe: false, tryNumber: 1 },
    ]);
    expect(state.nodeId).toBe("explain");
    expect(types(effects)).toEqual(["speak", "showNode", "speak"]);
    expect(effects[0]).toEqual({ type: "speak", text: localized("fb-bad") });
  });
  test("no feedback effect when option has none", () => {
    const scenario = fixture();
    const { effects } = run(scenario, [...toRuko, { type: "choose", optionId: "good" }]);
    expect(types(effects)).toEqual(["showNode", "speak"]);
  });
  test("is invalid for unknown option id", () => {
    const scenario = fixture();
    const before = run(scenario, [...toRuko]).state;
    const out = stepScenario(scenario, before, { type: "choose", optionId: "zzz" });
    expect(out.state).toBe(before);
    expect(types(out.effects)).toEqual(["invalid"]);
  });
  test("is invalid on a continue node", () => {
    const scenario = fixture();
    const before = startScenario(scenario, 1).state;
    const out = stepScenario(scenario, before, { type: "choose", optionId: "good" });
    expect(out.state).toBe(before);
    expect(types(out.effects)).toEqual(["invalid"]);
  });
  test("is invalid when option target is missing", () => {
    const scenario = fixture();
    const ruko = scenario.nodes["ruko"]!;
    if (ruko.interaction.type !== "choice") throw new Error("fixture");
    scenario.nodes["ruko"] = {
      ...ruko,
      interaction: {
        ...ruko.interaction,
        options: [{ id: "bad", label: localized("x"), next: "ghost", safe: false }],
      },
    };
    const before = run(scenario, [...toRuko]).state;
    const out = stepScenario(scenario, before, { type: "choose", optionId: "bad" });
    expect(out.state).toBe(before);
    expect(types(out.effects)).toEqual(["invalid"]);
    expect(before.decisions).toEqual([]);
  });
});

describe("end / completion", () => {
  const full = [
    ...toRuko,
    { type: "choose", optionId: "good" },
    { type: "continue" },
    { type: "choose", optionId: "good" },
  ] as const;

  test("completes with effects showNode, speak, completed in order", () => {
    const scenario = fixture();
    const { state, effects } = run(scenario, [...full]);
    expect(state.status).toBe("completed");
    expect(types(effects)).toEqual(["showNode", "speak", "completed"]);
    const last = effects[2];
    expect(last).toMatchObject({
      type: "completed",
      result: {
        scenarioId: "s-test",
        attempt: 1,
        practisePassed: true,
        firstTrySafe: 2,
        firstTryTotal: 2,
        hintsUsed: 0,
        skipped: false,
      },
    });
  });
  test("events after completion (except retry) are invalid and return same state", () => {
    const scenario = fixture();
    const done = run(scenario, [...full]).state;
    for (const event of [
      { type: "continue" },
      { type: "choose", optionId: "good" },
      { type: "hint" },
      { type: "skip" },
    ] as const) {
      const out = stepScenario(scenario, done, event);
      expect(out.state).toBe(done);
      expect(types(out.effects)).toEqual(["invalid"]);
    }
  });
});

describe("hint", () => {
  test("speaks the hint and increments hintsUsed", () => {
    const scenario = fixture();
    const started = startScenario(scenario, 1).state;
    const at = stepScenario(scenario, started, { type: "continue" }).state; // action has hint
    const out = stepScenario(scenario, at, { type: "hint" });
    expect(out.state.hintsUsed).toBe(1);
    expect(out.effects).toEqual([{ type: "speak", text: localized("action-hint") }]);
  });
  test("is invalid when node has no hint", () => {
    const scenario = fixture();
    const started = startScenario(scenario, 1).state;
    const out = stepScenario(scenario, started, { type: "hint" });
    expect(out.state).toBe(started);
    expect(types(out.effects)).toEqual(["invalid"]);
  });
  test("is reflected in the result", () => {
    const scenario = fixture();
    const { state } = run(scenario, [{ type: "continue" }, { type: "hint" }, { type: "hint" }]);
    expect(scenarioResult(scenario, state).hintsUsed).toBe(2);
  });
});

describe("retry", () => {
  test("on a choice node re-enters it, re-emitting effects incl. ruko", () => {
    const scenario = fixture();
    const before = run(scenario, [...toRuko]).state;
    const out = stepScenario(scenario, before, { type: "retry" });
    expect(out.state.nodeId).toBe("ruko");
    expect(out.state.history).toEqual(before.history);
    expect(types(out.effects)).toEqual(["ruko", "showNode", "speak"]);
  });
  test("from a later node goes back to the most recent choice and truncates history", () => {
    const scenario = fixture();
    const before = run(scenario, [...toRuko, { type: "choose", optionId: "bad" }]).state; // at explain
    const out = stepScenario(scenario, before, { type: "retry" });
    expect(out.state.nodeId).toBe("ruko");
    expect(out.state.history).toEqual(["setup", "action", "ruko"]);
    expect(out.state.decisions).toHaveLength(1); // kept
    expect(types(out.effects)).toEqual(["ruko", "showNode", "speak"]);
  });
  test("second answer at same node has tryNumber 2", () => {
    const scenario = fixture();
    const { state } = run(scenario, [
      ...toRuko,
      { type: "choose", optionId: "bad" },
      { type: "retry" },
      { type: "choose", optionId: "good" },
    ]);
    expect(state.decisions.map((decision) => decision.tryNumber)).toEqual([1, 2]);
    const result = scenarioResult(scenario, state);
    expect(result.firstTryTotal).toBe(1);
    expect(result.firstTrySafe).toBe(0);
  });
  test("is invalid when there is no choice node in history", () => {
    const scenario = fixture();
    const started = startScenario(scenario, 1).state;
    const out = stepScenario(scenario, started, { type: "retry" });
    expect(out.state).toBe(started);
    expect(types(out.effects)).toEqual(["invalid"]);
  });
  test("is allowed after completion and sets status back to running", () => {
    const scenario = fixture();
    const completed = run(scenario, [
      ...toRuko,
      { type: "choose", optionId: "good" },
      { type: "continue" },
      { type: "choose", optionId: "bad" },
    ]);
    expect(completed.state.status).toBe("completed");
    expect(scenarioResult(scenario, completed.state).practisePassed).toBe(false);

    const out = stepScenario(scenario, completed.state, { type: "retry" });
    expect(out.state.status).toBe("running");
    expect(out.state.nodeId).toBe("practise");
    expect(out.state.history).toEqual(["setup", "action", "ruko", "explain", "practise"]);
    expect(types(out.effects)).toEqual(["showNode", "speak"]);

    const again = stepScenario(scenario, out.state, { type: "choose", optionId: "good" });
    expect(again.state.status).toBe("completed");
    expect(again.state.decisions.at(-1)?.tryNumber).toBe(2);
    // Failed first try, safe on retry: passed; first-try metric unchanged.
    const result = scenarioResult(scenario, again.state);
    expect(result.practisePassed).toBe(true);
    expect(result.firstTrySafe).toBe(1);
    expect(result.firstTryTotal).toBe(2);
  });
});

describe("skip", () => {
  test("sets skipped and emits completed with skipped true, practisePassed false", () => {
    const scenario = fixture();
    const { state, effects } = run(scenario, [{ type: "skip" }]);
    expect(state.status).toBe("skipped");
    expect(effects).toHaveLength(1);
    expect(effects[0]).toMatchObject({
      type: "completed",
      result: { skipped: true, practisePassed: false },
    });
  });
  test("further non-retry events are invalid", () => {
    const scenario = fixture();
    const skippedState = run(scenario, [{ type: "skip" }]).state;
    const out = stepScenario(scenario, skippedState, { type: "continue" });
    expect(out.state).toBe(skippedState);
    expect(types(out.effects)).toEqual(["invalid"]);
  });
});

describe("scenarioResult", () => {
  test("passes when practise first try is safe even if an earlier ruko try was unsafe", () => {
    const scenario = fixture();
    const { state } = run(scenario, [
      ...toRuko,
      { type: "choose", optionId: "bad" },
      { type: "continue" },
      { type: "choose", optionId: "good" },
    ]);
    const result = scenarioResult(scenario, state);
    expect(result.practisePassed).toBe(true);
    expect(result.firstTrySafe).toBe(1);
    expect(result.firstTryTotal).toBe(2);
  });
  test("fails if the latest practise decision is unsafe even after an earlier safe one", () => {
    const scenario = fixture();
    const { state } = run(scenario, [
      ...toRuko,
      { type: "choose", optionId: "good" },
      { type: "continue" },
      { type: "choose", optionId: "good" },
      { type: "retry" },
      { type: "choose", optionId: "bad" },
    ]);
    expect(scenarioResult(scenario, state).practisePassed).toBe(false);
  });
  test("is not passed when no practise decision has been made yet", () => {
    const scenario = fixture();
    const { state } = run(scenario, [...toRuko]);
    expect(scenarioResult(scenario, state).practisePassed).toBe(false);
  });
  test("without practise choice nodes, passed = !skipped", () => {
    const scenario = fixture();
    scenario.nodes["practise"] = {
      ...scenario.nodes["practise"]!,
      interaction: { type: "continue", next: "end" },
    };
    const started = startScenario(scenario, 1).state;
    expect(scenarioResult(scenario, started).practisePassed).toBe(true);
    expect(scenarioResult(scenario, { ...started, status: "skipped" }).practisePassed).toBe(false);
  });
});

describe("validateScenarioGraph", () => {
  test("accepts the fixture", () => {
    expect(validateScenarioGraph(fixture())).toEqual([]);
  });
  test("flags missing start", () => {
    const scenario = { ...fixture(), start: "nope" };
    expect(validateScenarioGraph(scenario).join("\n")).toMatch(/start node "nope" is missing/);
  });
  test("flags next pointing at missing node", () => {
    const scenario = fixture();
    scenario.nodes["setup"] = { ...scenario.nodes["setup"]!, interaction: { type: "continue", next: "ghost" } };
    expect(validateScenarioGraph(scenario).join("\n")).toMatch(/missing node "ghost"/);
  });
  test("flags option pointing at missing node", () => {
    const scenario = fixture();
    const practiseNode = scenario.nodes["practise"]!;
    if (practiseNode.interaction.type !== "choice") throw new Error("fixture");
    scenario.nodes["practise"] = {
      ...practiseNode,
      interaction: {
        type: "choice",
        options: [practiseNode.interaction.options[0]!, { id: "good", label: localized("g"), next: "ghost", safe: true }],
      },
    };
    expect(validateScenarioGraph(scenario).join("\n")).toMatch(/option "good" points at missing node "ghost"/);
  });
  test("flags id/key mismatch", () => {
    const scenario = fixture();
    scenario.nodes["explain"] = { ...scenario.nodes["explain"]!, id: "other" };
    expect(validateScenarioGraph(scenario).join("\n")).toMatch(/mismatched id "other"/);
  });
  test("flags unreachable nodes", () => {
    const scenario = fixture();
    scenario.nodes["orphan"] = { id: "orphan", phase: "done", say: localized("o"), interaction: { type: "end" } };
    expect(validateScenarioGraph(scenario).join("\n")).toMatch(/"orphan" is unreachable/);
  });
  test("flags no reachable end node", () => {
    const scenario = fixture();
    scenario.nodes["practise"] = {
      ...scenario.nodes["practise"]!,
      interaction: { type: "continue", next: "setup" },
    };
    const messages = validateScenarioGraph(scenario).join("\n");
    expect(messages).toMatch(/no end node is reachable/);
  });
  test("flags choice with <2 options and no safe option", () => {
    const scenario = fixture();
    scenario.nodes["practise"] = {
      ...scenario.nodes["practise"]!,
      interaction: {
        type: "choice",
        options: [{ id: "only", label: localized("o"), next: "end", safe: false }],
      },
    };
    const messages = validateScenarioGraph(scenario).join("\n");
    expect(messages).toMatch(/fewer than 2 options/);
    expect(messages).toMatch(/no safe option/);
  });
  test("flags duplicate option ids", () => {
    const scenario = fixture();
    scenario.nodes["practise"] = {
      ...scenario.nodes["practise"]!,
      interaction: {
        type: "choice",
        options: [
          { id: "a", label: localized("a"), next: "end", safe: true },
          { id: "a", label: localized("b"), next: "end", safe: false },
        ],
      },
    };
    expect(validateScenarioGraph(scenario).join("\n")).toMatch(/duplicate option id "a"/);
  });
  test("flags empty en or hi text in say, hint, label, feedback, title, keyLesson", () => {
    const scenario = fixture();
    scenario.title = { en: "t", hi: "" };
    scenario.keyLesson = { en: " ", hi: "x" };
    scenario.nodes["setup"] = { ...scenario.nodes["setup"]!, say: { en: "", hi: "x" } };
    scenario.nodes["action"] = { ...scenario.nodes["action"]!, hint: { en: "h", hi: "" } };
    const practiseNode = scenario.nodes["practise"]!;
    if (practiseNode.interaction.type !== "choice") throw new Error("fixture");
    scenario.nodes["practise"] = {
      ...practiseNode,
      interaction: {
        type: "choice",
        options: [
          { id: "a", label: { en: "", hi: "x" }, next: "end", safe: true },
          { id: "b", label: localized("b"), next: "end", safe: false, feedback: { en: "f", hi: "" } },
        ],
      },
    };
    const messages = validateScenarioGraph(scenario);
    expect(messages.filter((message) => /empty en or hi/.test(message))).toHaveLength(6);
  });
});
