import type {
  DecisionRecord,
  Scenario,
  ScenarioEffect,
  ScenarioEvent,
  ScenarioNode,
  ScenarioResult,
  ScenarioRunState,
} from "../types";

interface StepOut {
  state: ScenarioRunState;
  effects: ScenarioEffect[];
}

function invalid(state: ScenarioRunState, reason: string): StepOut {
  return { state, effects: [{ type: "invalid", reason }] };
}

function getNode(s: Scenario, id: string): ScenarioNode | undefined {
  return Object.prototype.hasOwnProperty.call(s.nodes, id) ? s.nodes[id] : undefined;
}

/** Effects for presenting a node (without any completion effect). */
function nodeEffects(node: ScenarioNode): ScenarioEffect[] {
  const effects: ScenarioEffect[] = [];
  if (node.interaction.type === "choice" && node.interaction.ruko === true) {
    effects.push({ type: "ruko" });
  }
  effects.push({ type: "showNode", node });
  effects.push(
    node.audio !== undefined
      ? { type: "speak", text: node.say, audio: node.audio }
      : { type: "speak", text: node.say },
  );
  return effects;
}

/**
 * Enter `node` with `base` as the prior state. `history` is the history to use
 * (already containing the node when re-entering on retry).
 */
function enter(
  s: Scenario,
  base: ScenarioRunState,
  node: ScenarioNode,
  history: string[],
  decisions: DecisionRecord[],
  leading: ScenarioEffect[],
): StepOut {
  const state: ScenarioRunState = {
    ...base,
    nodeId: node.id,
    history,
    decisions,
    status: node.interaction.type === "end" ? "completed" : "running",
  };
  const effects = [...leading, ...nodeEffects(node)];
  if (state.status === "completed") {
    effects.push({ type: "completed", result: scenarioResult(s, state) });
  }
  return { state, effects };
}

export function startScenario(s: Scenario, attempt: number): StepOut {
  const node = getNode(s, s.start);
  const base: ScenarioRunState = {
    scenarioId: s.id,
    nodeId: s.start,
    history: [],
    decisions: [],
    hintsUsed: 0,
    attempt,
    status: "running",
  };
  if (!node) {
    return invalid(base, `start node "${s.start}" is missing`);
  }
  return enter(s, base, node, [node.id], [], []);
}

export function stepScenario(s: Scenario, state: ScenarioRunState, ev: ScenarioEvent): StepOut {
  const node = getNode(s, state.nodeId);
  if (!node) return invalid(state, `current node "${state.nodeId}" is missing`);

  if (ev.type === "retry") return retry(s, state, node);

  if (state.status !== "running") {
    return invalid(state, `scenario is ${state.status}`);
  }

  switch (ev.type) {
    case "skip": {
      const next: ScenarioRunState = { ...state, status: "skipped" };
      return { state: next, effects: [{ type: "completed", result: scenarioResult(s, next) }] };
    }
    case "hint": {
      if (!node.hint) return invalid(state, "no hint for this node");
      return {
        state: { ...state, hintsUsed: state.hintsUsed + 1 },
        effects: [{ type: "speak", text: node.hint }],
      };
    }
    case "continue": {
      if (node.interaction.type !== "continue") {
        return invalid(state, `cannot continue on a ${node.interaction.type} node`);
      }
      const target = getNode(s, node.interaction.next);
      if (!target) return invalid(state, `missing node "${node.interaction.next}"`);
      return enter(s, state, target, [...state.history, target.id], state.decisions, []);
    }
    case "choose": {
      if (node.interaction.type !== "choice") {
        return invalid(state, `cannot choose on a ${node.interaction.type} node`);
      }
      const option = node.interaction.options.find((o) => o.id === ev.optionId);
      if (!option) return invalid(state, `unknown option "${ev.optionId}"`);
      const target = getNode(s, option.next);
      if (!target) return invalid(state, `missing node "${option.next}"`);
      const earlier = state.decisions.filter((d) => d.nodeId === node.id).length;
      const decision: DecisionRecord = {
        nodeId: node.id,
        phase: node.phase,
        optionId: option.id,
        safe: option.safe,
        tryNumber: earlier + 1,
      };
      const leading: ScenarioEffect[] = option.feedback
        ? [{ type: "speak", text: option.feedback }]
        : [];
      return enter(s, state, target, [...state.history, target.id], [...state.decisions, decision], leading);
    }
  }
}

function retry(s: Scenario, state: ScenarioRunState, current: ScenarioNode): StepOut {
  let targetIdx = -1;
  if (current.interaction.type === "choice") {
    targetIdx = state.history.length - 1;
  } else {
    for (let i = state.history.length - 1; i >= 0; i--) {
      const id = state.history[i];
      const n = id === undefined ? undefined : getNode(s, id);
      if (n && n.interaction.type === "choice") {
        targetIdx = i;
        break;
      }
    }
  }
  const targetId = targetIdx >= 0 ? state.history[targetIdx] : undefined;
  const target = targetId === undefined ? undefined : getNode(s, targetId);
  if (!target) return invalid(state, "no choice to retry");
  return enter(s, state, target, state.history.slice(0, targetIdx + 1), state.decisions, []);
}

export function scenarioResult(s: Scenario, state: ScenarioRunState): ScenarioResult {
  const skipped = state.status === "skipped";
  const first = state.decisions.filter((d) => d.tryNumber === 1);
  const practise = state.decisions.filter((d) => d.phase === "practise");
  const hasPractiseChoice = Object.values(s.nodes).some(
    (n) => n.phase === "practise" && n.interaction.type === "choice",
  );
  let practisePassed: boolean;
  if (skipped) {
    practisePassed = false;
  } else if (!hasPractiseChoice) {
    practisePassed = true;
  } else {
    const nodeIds = new Set(practise.map((d) => d.nodeId));
    practisePassed =
      nodeIds.size > 0 &&
      [...nodeIds].every((id) =>
        isLatestSafe(practise.filter((d) => d.nodeId === id)),
      );
  }
  return {
    scenarioId: state.scenarioId,
    attempt: state.attempt,
    practisePassed,
    firstTrySafe: first.filter((d) => d.safe).length,
    firstTryTotal: first.length,
    hintsUsed: state.hintsUsed,
    skipped,
  };
}

/** The decision with the highest tryNumber is safe. */
function isLatestSafe(ds: DecisionRecord[]): boolean {
  let latest: DecisionRecord | undefined;
  for (const d of ds) if (!latest || d.tryNumber >= latest.tryNumber) latest = d;
  return latest !== undefined && latest.safe;
}

function isBlank(t: { en: string; hi: string }): boolean {
  return t.en.trim() === "" || t.hi.trim() === "";
}

export function validateScenarioGraph(s: Scenario): string[] {
  const problems: string[] = [];
  const ids = Object.keys(s.nodes);

  if (isBlank(s.title)) problems.push("scenario title has empty en or hi text");
  if (isBlank(s.keyLesson)) problems.push("scenario keyLesson has empty en or hi text");

  const startNode = getNode(s, s.start);
  if (!startNode) problems.push(`start node "${s.start}" is missing`);

  for (const key of ids) {
    const node = s.nodes[key];
    if (!node) continue;
    const where = `node "${key}"`;
    if (node.id !== key) problems.push(`${where} has mismatched id "${node.id}"`);
    if (isBlank(node.say)) problems.push(`${where} say has empty en or hi text`);
    if (node.hint && isBlank(node.hint)) problems.push(`${where} hint has empty en or hi text`);

    const it = node.interaction;
    if (it.type === "continue") {
      if (!getNode(s, it.next)) problems.push(`${where} next points at missing node "${it.next}"`);
    } else if (it.type === "choice") {
      if (it.options.length < 2) problems.push(`${where} has fewer than 2 options`);
      const seen = new Set<string>();
      for (const o of it.options) {
        if (seen.has(o.id)) problems.push(`${where} has duplicate option id "${o.id}"`);
        seen.add(o.id);
        if (!getNode(s, o.next)) {
          problems.push(`${where} option "${o.id}" points at missing node "${o.next}"`);
        }
        if (isBlank(o.label)) problems.push(`${where} option "${o.id}" label has empty en or hi text`);
        if (o.feedback && isBlank(o.feedback)) {
          problems.push(`${where} option "${o.id}" feedback has empty en or hi text`);
        }
      }
      if (!it.options.some((o) => o.safe)) problems.push(`${where} has no safe option`);
    }
  }

  // Reachability from start.
  const reachable = new Set<string>();
  if (startNode) {
    const stack = [s.start];
    while (stack.length > 0) {
      const id = stack.pop();
      if (id === undefined || reachable.has(id)) continue;
      const node = getNode(s, id);
      if (!node) continue;
      reachable.add(id);
      const it = node.interaction;
      if (it.type === "continue") stack.push(it.next);
      else if (it.type === "choice") for (const o of it.options) stack.push(o.next);
    }
    for (const key of ids) {
      if (!reachable.has(key)) problems.push(`node "${key}" is unreachable`);
    }
    const endReachable = [...reachable].some((id) => getNode(s, id)?.interaction.type === "end");
    if (!endReachable) problems.push("no end node is reachable from start");
  }

  return problems;
}
