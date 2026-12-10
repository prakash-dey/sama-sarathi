import { startScenario, stepScenario, localize, type Scenario, type ScenarioEffect, type ScenarioEvent, type ScenarioNode, type ScenarioResult, type ScenarioRunState } from "@saarthi/core";
import { scenarios } from "@saarthi/content";
import { useCallback, useEffect, useRef, useState } from "react";
import { RUKO_DURATION_MS } from "../config";
import { useApp } from "../app-context";
import { SimApp } from "../components/SimApps";
import { playBeep } from "../services/beep";
import { useT } from "../ui-strings";

export function Player({ id }: { id: string }) {
  const scenario = scenarios.find((candidate) => candidate.id === id);
  const translate = useT();
  const app = useApp();
  if (!scenario) {
    return (
      <section className="screen" data-testid="screen-player-missing">
        <p className="notice">{translate("loadError")}</p>
        <button type="button" className="btn" onClick={() => app.navigate({ name: "scenarios" })}>
          {translate("allStories")}
        </button>
      </section>
    );
  }
  return <PlayerInner key={scenario.id} scenario={scenario} />;
}

function PlayerInner({ scenario }: { scenario: Scenario }) {
  const app = useApp();
  const translate = useT();
  const { lang, learner, memory } = app;
  const [run, setRun] = useState<ScenarioRunState | null>(null);
  const [node, setNode] = useState<ScenarioNode | null>(null);
  const [ruko, setRuko] = useState(false);
  const [result, setResult] = useState<ScenarioResult | null>(null);
  const runRef = useRef<ScenarioRunState | null>(null);
  const savedRef = useRef(false);
  const rukoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const audioOn = learner?.prefs.audio ?? true;

  const apply = useCallback(
    (out: { state: ScenarioRunState; effects: ScenarioEffect[] }) => {
      runRef.current = out.state;
      setRun(out.state);
      const lines = out.effects.flatMap((effect) => (effect.type === "speak" ? [effect.text] : []));
      if (lines.length > 0) app.say(lines);
      for (const effect of out.effects) {
        if (effect.type === "showNode") setNode(effect.node);
        else if (effect.type === "ruko") {
          setRuko(true);
          if (audioOn) playBeep();
          if (rukoTimer.current) clearTimeout(rukoTimer.current);
          rukoTimer.current = setTimeout(() => setRuko(false), RUKO_DURATION_MS);
        } else if (effect.type === "completed") {
          setResult(effect.result);
          if (!savedRef.current) {
            savedRef.current = true;
            void app.remember({ kind: "scenario", result: effect.result });
          }
        }
      }
    },
    [app.say, app.remember, audioOn],
  );

  // Start once. attempt = 1 + previous scenario records for this id.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const previous = memory.filter((record) => record.item.kind === "scenario" && record.item.result.scenarioId === scenario.id).length;
    apply(startScenario(scenario, previous + 1));
    return () => {
      if (rukoTimer.current) clearTimeout(rukoTimer.current);
    };
  }, []);

  const send = (scenarioEvent: ScenarioEvent) => {
    const current = runRef.current;
    if (!current) return;
    if (scenarioEvent.type === "retry") {
      savedRef.current = false;
      setResult(null);
    }
    const out = stepScenario(scenario, current, scenarioEvent);
    if (out.effects.some((effect) => effect.type === "invalid")) return;
    apply(out);
    if (scenarioEvent.type === "skip") app.navigate({ name: "scenarios" });
  };

  if (!node || !run) return <section className="screen" />;

  const finished = run.status === "completed" && result !== null;
  const nextScenario = scenarios.find((candidate) => candidate.number > scenario.number);
  const choice = node.interaction.type === "choice" ? node.interaction : null;

  return (
    <section className="screen player" data-testid="screen-player" data-scenario={scenario.id}>
      <div className="screen-head">
        <h1>{localize(scenario.title, lang)}</h1>
        <button type="button" className="btn" data-testid="back-scenarios" onClick={() => app.navigate({ name: "scenarios" })}>
          ← {translate("allStories")}
        </button>
      </div>

      <SimApp app={scenario.app} screen={node.screen} />

      {ruko && (
        <div className="ruko-overlay" data-testid="ruko-overlay" role="alert">
          <div className="ruko-hand" aria-hidden="true">
            ✋
          </div>
          <div className="ruko-text">{translate("ruko")}</div>
        </div>
      )}

      {!ruko && node.interaction.type === "continue" && (
        <button type="button" className="btn primary huge" data-testid="next-button" onClick={() => send({ type: "continue" })}>
          {translate("next")} ▶
        </button>
      )}

      {!ruko && choice && (
        <div className="options" data-testid="options">
          <h2>{translate("chooseAnswer")}</h2>
          {choice.options.map((option) => (
            <button key={option.id} type="button" className="btn option" data-testid={`option-${option.id}`} onClick={() => send({ type: "choose", optionId: option.id })}>
              {localize(option.label, lang)}
            </button>
          ))}
        </div>
      )}

      {finished && result && (
        <div className="result-card" data-testid="scenario-result">
          {result.practisePassed ? (
            <div className="badge big-badge" data-testid="badge-earned" role="img" aria-label={translate("badgeEarned")}>
              <span aria-hidden="true">🏅</span>
              <b>{scenario.number}</b>
            </div>
          ) : (
            <p className="notice" data-testid="badge-missed">
              {translate("badgeMissed")}
            </p>
          )}
          {result.practisePassed && <h2>{translate("badgeEarned")}</h2>}
          <h3>{translate("whatILearned")}</h3>
          <p className="lesson" data-testid="key-lesson">
            {localize(scenario.keyLesson, lang)}
          </p>
          <div className="row">
            {nextScenario && (
              <button type="button" className="btn primary big" data-testid="next-scenario" onClick={() => app.navigate({ name: "player", id: nextScenario.id })}>
                {translate("nextScenario")} ▶
              </button>
            )}
            <button type="button" className="btn big" data-testid="go-home" onClick={() => app.navigate({ name: "home" })}>
              {translate("home")}
            </button>
          </div>
        </div>
      )}

      {!finished && (
        <div className="controls" data-testid="player-controls">
          <button type="button" className="btn" data-testid="hint" disabled={!node.hint} onClick={() => send({ type: "hint" })}>
            💡 {translate("hint")}
          </button>
          <button type="button" className="btn" data-testid="replay-line" onClick={() => app.replay()}>
            🔁 {translate("replay")}
          </button>
          <button type="button" className="btn" data-testid="retry" onClick={() => send({ type: "retry" })}>
            ↩ {translate("retry")}
          </button>
          <button type="button" className="btn subtle" data-testid="skip" onClick={() => send({ type: "skip" })}>
            ⏭ {translate("skip")}
          </button>
        </div>
      )}
    </section>
  );
}
