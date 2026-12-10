import { describe, expect, it } from "vitest";
import type { Scenario, ScenarioEffect, ScenarioNode, ScenarioRunState } from "../types";
import { scenarioResult, startScenario, stepScenario, validateScenarioGraph } from "./engine";

const L = (en: string) => ({ en, hi: `${en}-hi` });

function fixture(): Scenario {
  const nodes: Record<string, ScenarioNode> = {
    setup: {
      id: "setup",
      phase: "setup",
      say: L("setup"),
      audio: { en: "a-setup" },
      interaction: { type: "continue", next: "action" },
    },
    action: {
      id: "action",
      phase: "action",
      say: L("action"),
      hint: L("action-hint"),
      interaction: { type: "continue", next: "ruko" },
    },
    ruko: {
      id: "ruko",
      phase: "ruko",
      say: L("ruko"),
      hint: L("ruko-hint"),
      interaction: {
        type: "choice",
        ruko: true,
        options: [
          { id: "bad", label: L("bad"), next: "explain", safe: false, feedback: L("fb-bad") },
          { id: "good", label: L("good"), next: "explain", safe: true },
        ],
      },
    },
    explain: {
      id: "explain",
      phase: "explain",
      say: L("explain"),
      interaction: { type: "continue", next: "practise" },
    },
    practise: {
      id: "practise",
      phase: "practise",
      say: L("practise"),
      interaction: {
        type: "choice",
        options: [
          { id: "bad", label: L("bad"), next: "end", safe: false, feedback: L("fb-p-bad") },
          { id: "good", label: L("good"), next: "end", safe: true },
        ],
      },
    },
    end: { id: "end", phase: "done", say: L("end"), interaction: { type: "end" } },
  };
  return {
    id: "s-test",
    number: 1,
    module: "online-safety",
    title: L("title"),
    keyLesson: L("lesson"),
    durationMin: 4,
    app: "mail",
    start: "setup",
    nodes,
  };
}

const types = (e: ScenarioEffect[]) => e.map((x) => x.type);

function run(s: Scenario, steps: Parameters<typeof stepScenario>[2][]): {
  state: ScenarioRunState;
  effects: ScenarioEffect[];
} {
  let cur = startScenario(s, 1);
  for (const ev of steps) cur = stepScenario(s, cur.state, ev);
  return cur;
}

const toRuko = [{ type: "continue" }, { type: "continue" }] as const;

describe("startScenario", () => {
  it("enters start node with showNode then speak (with audio)", () => {
    const s = fixture();
    const { state, effects } = startScenario(s, 2);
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
    expect(effects[1]).toEqual({ type: "speak", text: L("setup"), audio: { en: "a-setup" } });
  });
  it("reports invalid for missing start without throwing", () => {
    const s = { ...fixture(), start: "nope" };
    const { effects } = startScenario(s, 1);
    expect(types(effects)).toEqual(["invalid"]);
  });
});

describe("continue", () => {
  it("moves to next node and extends history", () => {
    const s = fixture();
    const { state, effects } = run(s, [{ type: "continue" }]);
    expect(state.nodeId).toBe("action");
    expect(state.history).toEqual(["setup", "action"]);
    expect(types(effects)).toEqual(["showNode", "speak"]);
  });
  it("entering a ruko choice emits ruko, showNode, speak in order", () => {
    const s = fixture();
    const { effects } = run(s, [...toRuko]);
    expect(types(effects)).toEqual(["ruko", "showNode", "speak"]);
  });
  it("a choice without ruko flag does not emit ruko", () => {
    const s = fixture();
    const { effects } = run(s, [...toRuko, { type: "choose", optionId: "good" }, { type: "continue" }]);
    expect(types(effects)).toEqual(["showNode", "speak"]);
  });
  it("is invalid on a choice node and returns the same state", () => {
    const s = fixture();
    const before = run(s, [...toRuko]).state;
    const { state, effects } = stepScenario(s, before, { type: "continue" });
    expect(state).toBe(before);
    expect(types(effects)).toEqual(["invalid"]);
  });
  it("is invalid when next node is missing", () => {
    const s = fixture();
    s.nodes["setup"] = { ...s.nodes["setup"]!, interaction: { type: "continue", next: "ghost" } };
    const st = startScenario(s, 1).state;
    const out = stepScenario(s, st, { type: "continue" });
    expect(out.state).toBe(st);
    expect(types(out.effects)).toEqual(["invalid"]);
  });
});

describe("choose", () => {
  it("records a decision with phase and tryNumber 1, speaks feedback before entering next", () => {
    const s = fixture();
    const { state, effects } = run(s, [...toRuko, { type: "choose", optionId: "bad" }]);
    expect(state.decisions).toEqual([
      { nodeId: "ruko", phase: "ruko", optionId: "bad", safe: false, tryNumber: 1 },
    ]);
    expect(state.nodeId).toBe("explain");
    expect(types(effects)).toEqual(["speak", "showNode", "speak"]);
    expect(effects[0]).toEqual({ type: "speak", text: L("fb-bad") });
  });
  it("no feedback effect when option has none", () => {
    const s = fixture();
    const { effects } = run(s, [...toRuko, { type: "choose", optionId: "good" }]);
    expect(types(effects)).toEqual(["showNode", "speak"]);
  });
  it("is invalid for unknown option id", () => {
    const s = fixture();
    const before = run(s, [...toRuko]).state;
    const out = stepScenario(s, before, { type: "choose", optionId: "zzz" });
    expect(out.state).toBe(before);
    expect(types(out.effects)).toEqual(["invalid"]);
  });
  it("is invalid on a continue node", () => {
    const s = fixture();
    const before = startScenario(s, 1).state;
    const out = stepScenario(s, before, { type: "choose", optionId: "good" });
    expect(out.state).toBe(before);
    expect(types(out.effects)).toEqual(["invalid"]);
  });
  it("is invalid when option target is missing", () => {
    const s = fixture();
    const ruko = s.nodes["ruko"]!;
    if (ruko.interaction.type !== "choice") throw new Error("fixture");
    s.nodes["ruko"] = {
      ...ruko,
      interaction: {
        ...ruko.interaction,
        options: [{ id: "bad", label: L("x"), next: "ghost", safe: false }],
      },
    };
    const before = run(s, [...toRuko]).state;
    const out = stepScenario(s, before, { type: "choose", optionId: "bad" });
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

  it("completes with effects showNode, speak, completed in order", () => {
    const s = fixture();
    const { state, effects } = run(s, [...full]);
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
  it("events after completion (except retry) are invalid and return same state", () => {
    const s = fixture();
    const done = run(s, [...full]).state;
    for (const ev of [
      { type: "continue" },
      { type: "choose", optionId: "good" },
      { type: "hint" },
      { type: "skip" },
    ] as const) {
      const out = stepScenario(s, done, ev);
      expect(out.state).toBe(done);
      expect(types(out.effects)).toEqual(["invalid"]);
    }
  });
});

describe("hint", () => {
  it("speaks the hint and increments hintsUsed", () => {
    const s = fixture();
    const st = startScenario(s, 1).state;
    const at = stepScenario(s, st, { type: "continue" }).state; // action has hint
    const out = stepScenario(s, at, { type: "hint" });
    expect(out.state.hintsUsed).toBe(1);
    expect(out.effects).toEqual([{ type: "speak", text: L("action-hint") }]);
  });
  it("is invalid when node has no hint", () => {
    const s = fixture();
    const st = startScenario(s, 1).state;
    const out = stepScenario(s, st, { type: "hint" });
    expect(out.state).toBe(st);
    expect(types(out.effects)).toEqual(["invalid"]);
  });
  it("is reflected in the result", () => {
    const s = fixture();
    const { state } = run(s, [{ type: "continue" }, { type: "hint" }, { type: "hint" }]);
    expect(scenarioResult(s, state).hintsUsed).toBe(2);
  });
});

describe("retry", () => {
  it("on a choice node re-enters it, re-emitting effects incl. ruko", () => {
    const s = fixture();
    const before = run(s, [...toRuko]).state;
    const out = stepScenario(s, before, { type: "retry" });
    expect(out.state.nodeId).toBe("ruko");
    expect(out.state.history).toEqual(before.history);
    expect(types(out.effects)).toEqual(["ruko", "showNode", "speak"]);
  });
  it("from a later node goes back to the most recent choice and truncates history", () => {
    const s = fixture();
    const before = run(s, [...toRuko, { type: "choose", optionId: "bad" }]).state; // at explain
    const out = stepScenario(s, before, { type: "retry" });
    expect(out.state.nodeId).toBe("ruko");
    expect(out.state.history).toEqual(["setup", "action", "ruko"]);
    expect(out.state.decisions).toHaveLength(1); // kept
    expect(types(out.effects)).toEqual(["ruko", "showNode", "speak"]);
  });
  it("second answer at same node has tryNumber 2", () => {
    const s = fixture();
    const { state } = run(s, [
      ...toRuko,
      { type: "choose", optionId: "bad" },
      { type: "retry" },
      { type: "choose", optionId: "good" },
    ]);
    expect(state.decisions.map((d) => d.tryNumber)).toEqual([1, 2]);
    const r = scenarioResult(s, state);
    expect(r.firstTryTotal).toBe(1);
    expect(r.firstTrySafe).toBe(0);
  });
  it("is invalid when there is no choice node in history", () => {
    const s = fixture();
    const st = startScenario(s, 1).state;
    const out = stepScenario(s, st, { type: "retry" });
    expect(out.state).toBe(st);
    expect(types(out.effects)).toEqual(["invalid"]);
  });
  it("is allowed after completion and sets status back to running", () => {
    const s = fixture();
    const completed = run(s, [
      ...toRuko,
      { type: "choose", optionId: "good" },
      { type: "continue" },
      { type: "choose", optionId: "bad" },
    ]);
    expect(completed.state.status).toBe("completed");
    expect(scenarioResult(s, completed.state).practisePassed).toBe(false);

    const out = stepScenario(s, completed.state, { type: "retry" });
    expect(out.state.status).toBe("running");
    expect(out.state.nodeId).toBe("practise");
    expect(out.state.history).toEqual(["setup", "action", "ruko", "explain", "practise"]);
    expect(types(out.effects)).toEqual(["showNode", "speak"]);

    const again = stepScenario(s, out.state, { type: "choose", optionId: "good" });
    expect(again.state.status).toBe("completed");
    expect(again.state.decisions.at(-1)?.tryNumber).toBe(2);
    // Failed first try, safe on retry: passed; first-try metric unchanged.
    const r = scenarioResult(s, again.state);
    expect(r.practisePassed).toBe(true);
    expect(r.firstTrySafe).toBe(1);
    expect(r.firstTryTotal).toBe(2);
  });
});

describe("skip", () => {
  it("sets skipped and emits completed with skipped true, practisePassed false", () => {
    const s = fixture();
    const { state, effects } = run(s, [{ type: "skip" }]);
    expect(state.status).toBe("skipped");
    expect(effects).toHaveLength(1);
    expect(effects[0]).toMatchObject({
      type: "completed",
      result: { skipped: true, practisePassed: false },
    });
  });
  it("further non-retry events are invalid", () => {
    const s = fixture();
    const sk = run(s, [{ type: "skip" }]).state;
    const out = stepScenario(s, sk, { type: "continue" });
    expect(out.state).toBe(sk);
    expect(types(out.effects)).toEqual(["invalid"]);
  });
});

describe("scenarioResult", () => {
  it("passes when practise first try is safe even if an earlier ruko try was unsafe", () => {
    const s = fixture();
    const { state } = run(s, [
      ...toRuko,
      { type: "choose", optionId: "bad" },
      { type: "continue" },
      { type: "choose", optionId: "good" },
    ]);
    const r = scenarioResult(s, state);
    expect(r.practisePassed).toBe(true);
    expect(r.firstTrySafe).toBe(1);
    expect(r.firstTryTotal).toBe(2);
  });
  it("fails if the latest practise decision is unsafe even after an earlier safe one", () => {
    const s = fixture();
    const { state } = run(s, [
      ...toRuko,
      { type: "choose", optionId: "good" },
      { type: "continue" },
      { type: "choose", optionId: "good" },
      { type: "retry" },
      { type: "choose", optionId: "bad" },
    ]);
    expect(scenarioResult(s, state).practisePassed).toBe(false);
  });
  it("is not passed when no practise decision has been made yet", () => {
    const s = fixture();
    const { state } = run(s, [...toRuko]);
    expect(scenarioResult(s, state).practisePassed).toBe(false);
  });
  it("without practise choice nodes, passed = !skipped", () => {
    const s = fixture();
    s.nodes["practise"] = {
      ...s.nodes["practise"]!,
      interaction: { type: "continue", next: "end" },
    };
    const st = startScenario(s, 1).state;
    expect(scenarioResult(s, st).practisePassed).toBe(true);
    expect(scenarioResult(s, { ...st, status: "skipped" }).practisePassed).toBe(false);
  });
});

describe("validateScenarioGraph", () => {
  it("accepts the fixture", () => {
    expect(validateScenarioGraph(fixture())).toEqual([]);
  });
  it("flags missing start", () => {
    const s = { ...fixture(), start: "nope" };
    expect(validateScenarioGraph(s).join("\n")).toMatch(/start node "nope" is missing/);
  });
  it("flags next pointing at missing node", () => {
    const s = fixture();
    s.nodes["setup"] = { ...s.nodes["setup"]!, interaction: { type: "continue", next: "ghost" } };
    expect(validateScenarioGraph(s).join("\n")).toMatch(/missing node "ghost"/);
  });
  it("flags option pointing at missing node", () => {
    const s = fixture();
    const p = s.nodes["practise"]!;
    if (p.interaction.type !== "choice") throw new Error("fixture");
    s.nodes["practise"] = {
      ...p,
      interaction: {
        type: "choice",
        options: [p.interaction.options[0]!, { id: "good", label: L("g"), next: "ghost", safe: true }],
      },
    };
    expect(validateScenarioGraph(s).join("\n")).toMatch(/option "good" points at missing node "ghost"/);
  });
  it("flags id/key mismatch", () => {
    const s = fixture();
    s.nodes["explain"] = { ...s.nodes["explain"]!, id: "other" };
    expect(validateScenarioGraph(s).join("\n")).toMatch(/mismatched id "other"/);
  });
  it("flags unreachable nodes", () => {
    const s = fixture();
    s.nodes["orphan"] = { id: "orphan", phase: "done", say: L("o"), interaction: { type: "end" } };
    expect(validateScenarioGraph(s).join("\n")).toMatch(/"orphan" is unreachable/);
  });
  it("flags no reachable end node", () => {
    const s = fixture();
    s.nodes["practise"] = {
      ...s.nodes["practise"]!,
      interaction: { type: "continue", next: "setup" },
    };
    const msgs = validateScenarioGraph(s).join("\n");
    expect(msgs).toMatch(/no end node is reachable/);
  });
  it("flags choice with <2 options and no safe option", () => {
    const s = fixture();
    s.nodes["practise"] = {
      ...s.nodes["practise"]!,
      interaction: {
        type: "choice",
        options: [{ id: "only", label: L("o"), next: "end", safe: false }],
      },
    };
    const msgs = validateScenarioGraph(s).join("\n");
    expect(msgs).toMatch(/fewer than 2 options/);
    expect(msgs).toMatch(/no safe option/);
  });
  it("flags duplicate option ids", () => {
    const s = fixture();
    s.nodes["practise"] = {
      ...s.nodes["practise"]!,
      interaction: {
        type: "choice",
        options: [
          { id: "a", label: L("a"), next: "end", safe: true },
          { id: "a", label: L("b"), next: "end", safe: false },
        ],
      },
    };
    expect(validateScenarioGraph(s).join("\n")).toMatch(/duplicate option id "a"/);
  });
  it("flags empty en or hi text in say, hint, label, feedback, title, keyLesson", () => {
    const s = fixture();
    s.title = { en: "t", hi: "" };
    s.keyLesson = { en: " ", hi: "x" };
    s.nodes["setup"] = { ...s.nodes["setup"]!, say: { en: "", hi: "x" } };
    s.nodes["action"] = { ...s.nodes["action"]!, hint: { en: "h", hi: "" } };
    const p = s.nodes["practise"]!;
    if (p.interaction.type !== "choice") throw new Error("fixture");
    s.nodes["practise"] = {
      ...p,
      interaction: {
        type: "choice",
        options: [
          { id: "a", label: { en: "", hi: "x" }, next: "end", safe: true },
          { id: "b", label: L("b"), next: "end", safe: false, feedback: { en: "f", hi: "" } },
        ],
      },
    };
    const msgs = validateScenarioGraph(s);
    expect(msgs.filter((m) => /empty en or hi/.test(m))).toHaveLength(6);
  });
});
