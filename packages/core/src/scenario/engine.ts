import type {
  DecisionRecord,
  LocalizedText,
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

function getNode(scenario: Scenario, id: string): ScenarioNode | undefined {
  return Object.prototype.hasOwnProperty.call(scenario.nodes, id) ? scenario.nodes[id] : undefined;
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
  scenario: Scenario,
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
    effects.push({ type: "completed", result: scenarioResult(scenario, state) });
  }
  return { state, effects };
}

export function startScenario(scenario: Scenario, attempt: number): StepOut {
  const node = getNode(scenario, scenario.start);
  const base: ScenarioRunState = {
    scenarioId: scenario.id,
    nodeId: scenario.start,
    history: [],
    decisions: [],
    hintsUsed: 0,
    attempt,
    status: "running",
  };
  if (!node) {
    return invalid(base, `start node "${scenario.start}" is missing`);
  }
  return enter(scenario, base, node, [node.id], [], []);
}

export function stepScenario(scenario: Scenario, state: ScenarioRunState, event: ScenarioEvent): StepOut {
  const node = getNode(scenario, state.nodeId);
  if (!node) return invalid(state, `current node "${state.nodeId}" is missing`);

  if (event.type === "retry") return retry(scenario, state, node);

  if (state.status !== "running") {
    return invalid(state, `scenario is ${state.status}`);
  }

  switch (event.type) {
    case "skip": {
      const next: ScenarioRunState = { ...state, status: "skipped" };
      return { state: next, effects: [{ type: "completed", result: scenarioResult(scenario, next) }] };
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
      const target = getNode(scenario, node.interaction.next);
      if (!target) return invalid(state, `missing node "${node.interaction.next}"`);
      return enter(scenario, state, target, [...state.history, target.id], state.decisions, []);
    }
    case "choose": {
      if (node.interaction.type !== "choice") {
        return invalid(state, `cannot choose on a ${node.interaction.type} node`);
      }
      const option = node.interaction.options.find((option) => option.id === event.optionId);
      if (!option) return invalid(state, `unknown option "${event.optionId}"`);
      const target = getNode(scenario, option.next);
      if (!target) return invalid(state, `missing node "${option.next}"`);
      const earlier = state.decisions.filter((decision) => decision.nodeId === node.id).length;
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
      return enter(scenario, state, target, [...state.history, target.id], [...state.decisions, decision], leading);
    }
  }
}

function retry(scenario: Scenario, state: ScenarioRunState, current: ScenarioNode): StepOut {
  let targetIdx = -1;
  if (current.interaction.type === "choice") {
    targetIdx = state.history.length - 1;
  } else {
    for (let index = state.history.length - 1; index >= 0; index--) {
      const id = state.history[index];
      const candidate = id === undefined ? undefined : getNode(scenario, id);
      if (candidate && candidate.interaction.type === "choice") {
        targetIdx = index;
        break;
      }
    }
  }
  const targetId = targetIdx >= 0 ? state.history[targetIdx] : undefined;
  const target = targetId === undefined ? undefined : getNode(scenario, targetId);
  if (!target) return invalid(state, "no choice to retry");
  return enter(scenario, state, target, state.history.slice(0, targetIdx + 1), state.decisions, []);
}

export function scenarioResult(scenario: Scenario, state: ScenarioRunState): ScenarioResult {
  const skipped = state.status === "skipped";
  const first = state.decisions.filter((decision) => decision.tryNumber === 1);
  const practise = state.decisions.filter((decision) => decision.phase === "practise");
  const hasPractiseChoice = Object.values(scenario.nodes).some(
    (node) => node.phase === "practise" && node.interaction.type === "choice",
  );
  let practisePassed: boolean;
  if (skipped) {
    practisePassed = false;
  } else if (!hasPractiseChoice) {
    practisePassed = true;
  } else {
    const nodeIds = new Set(practise.map((decision) => decision.nodeId));
    practisePassed =
      nodeIds.size > 0 &&
      [...nodeIds].every((id) =>
        isLatestSafe(practise.filter((decision) => decision.nodeId === id)),
      );
  }
  return {
    scenarioId: state.scenarioId,
    attempt: state.attempt,
    practisePassed,
    firstTrySafe: first.filter((decision) => decision.safe).length,
    firstTryTotal: first.length,
    hintsUsed: state.hintsUsed,
    skipped,
  };
}

/** The decision with the highest tryNumber is safe. */
function isLatestSafe(decisions: DecisionRecord[]): boolean {
  let latest: DecisionRecord | undefined;
  for (const decision of decisions) if (!latest || decision.tryNumber >= latest.tryNumber) latest = decision;
  return latest !== undefined && latest.safe;
}

function isBlank(text: LocalizedText): boolean {
  return text.en.trim() === "" || text.hi.trim() === "";
}

export function validateScenarioGraph(scenario: Scenario): string[] {
  const problems: string[] = [];
  const nodeIds = Object.keys(scenario.nodes);

  if (isBlank(scenario.title)) problems.push("scenario title has empty en or hi text");
  if (isBlank(scenario.keyLesson)) problems.push("scenario keyLesson has empty en or hi text");

  const startNode = getNode(scenario, scenario.start);
  if (!startNode) problems.push(`start node "${scenario.start}" is missing`);

  for (const key of nodeIds) {
    const node = scenario.nodes[key];
    if (!node) continue;
    const where = `node "${key}"`;
    if (node.id !== key) problems.push(`${where} has mismatched id "${node.id}"`);
    if (isBlank(node.say)) problems.push(`${where} say has empty en or hi text`);
    if (node.hint && isBlank(node.hint)) problems.push(`${where} hint has empty en or hi text`);

    const interaction = node.interaction;
    if (interaction.type === "continue") {
      if (!getNode(scenario, interaction.next)) problems.push(`${where} next points at missing node "${interaction.next}"`);
    } else if (interaction.type === "choice") {
      if (interaction.options.length < 2) problems.push(`${where} has fewer than 2 options`);
      const seen = new Set<string>();
      for (const option of interaction.options) {
        if (seen.has(option.id)) problems.push(`${where} has duplicate option id "${option.id}"`);
        seen.add(option.id);
        if (!getNode(scenario, option.next)) {
          problems.push(`${where} option "${option.id}" points at missing node "${option.next}"`);
        }
        if (isBlank(option.label)) problems.push(`${where} option "${option.id}" label has empty en or hi text`);
        if (option.feedback && isBlank(option.feedback)) {
          problems.push(`${where} option "${option.id}" feedback has empty en or hi text`);
        }
      }
      if (!interaction.options.some((option) => option.safe)) problems.push(`${where} has no safe option`);
    }
  }

  // Reachability from start.
  const reachable = new Set<string>();
  if (startNode) {
    const stack = [scenario.start];
    while (stack.length > 0) {
      const id = stack.pop();
      if (id === undefined || reachable.has(id)) continue;
      const node = getNode(scenario, id);
      if (!node) continue;
      reachable.add(id);
      const interaction = node.interaction;
      if (interaction.type === "continue") stack.push(interaction.next);
      else if (interaction.type === "choice") for (const option of interaction.options) stack.push(option.next);
    }
    for (const key of nodeIds) {
      if (!reachable.has(key)) problems.push(`node "${key}" is unreachable`);
    }
    const endReachable = [...reachable].some((id) => getNode(scenario, id)?.interaction.type === "end");
    if (!endReachable) problems.push("no end node is reachable from start");
  }

  return problems;
}
