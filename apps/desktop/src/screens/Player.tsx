import { startScenario, stepScenario, localize, type Scenario, type ScenarioEffect, type ScenarioEvent, type ScenarioNode, type ScenarioResult, type ScenarioRunState } from "@saarthi/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { RUKO_DURATION_MS } from "../config";
import { useApp, type Route } from "../app-context";
import { SimApp } from "../components/SimApps";
import { useScreenMood } from "../lib/mascot-context";
import { scenarioMood } from "../lib/mascot-mood";
import { matchSpokenOption } from "../lib/spoken-answer";
import { useStickyScreen } from "../lib/sticky-screen";
import { playBeep } from "../services/beep";
import { useTranscriptHandler } from "../services/speech-hooks";
import { useT } from "../ui-strings";
import { Icon } from "../components/icons";

/** After a retry the learner hears the choice again, then its hint (spoken only: asking for it is not counted as help). */
function hintEffects(effects: ScenarioEffect[]): ScenarioEffect[] {
  return effects.flatMap((effect): ScenarioEffect[] => (effect.type === "showNode" && effect.node.hint ? [{ type: "speak", text: effect.node.hint }] : []));
}

export function Player({ id }: { id: string }) {
  const translate = useT();
  const app = useApp();
  const { scenarios } = app.content;
  const scenario = scenarios.find((candidate) => candidate.id === id);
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
  const { scenarios } = app.content;
  const [run, setRun] = useState<ScenarioRunState | null>(null);
  const [node, setNode] = useState<ScenarioNode | null>(null);
  const [ruko, setRuko] = useState(false);
  const [result, setResult] = useState<ScenarioResult | null>(null);
  const runRef = useRef<ScenarioRunState | null>(null);
  // A failed practise is only worth remembering if the learner leaves without trying again.
  const unsavedResultRef = useRef<ScenarioResult | null>(null);
  const rukoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const audioOn = learner?.prefs.audio ?? true;
  const screen = useStickyScreen(node);

  const saveResult = useCallback(() => {
    const unsaved = unsavedResultRef.current;
    if (!unsaved) return;
    unsavedResultRef.current = null;
    void app.remember({ kind: "scenario", result: unsaved });
  }, [app.remember]);

  // The unmount cleanup below is created once; it must call the latest saver, not the first render's.
  const saveResultRef = useRef(saveResult);
  saveResultRef.current = saveResult;

  const leaveTo = (route: Route) => {
    saveResult();
    app.navigate(route);
  };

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
          unsavedResultRef.current = effect.result;
          if (effect.result.practisePassed || effect.result.skipped) saveResult();
        }
      }
    },
    [app.say, saveResult, audioOn],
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
      saveResultRef.current();
    };
  }, []);

  const send = (scenarioEvent: ScenarioEvent) => {
    const current = runRef.current;
    if (!current) return;
    const out = stepScenario(scenario, current, scenarioEvent);
    if (out.effects.some((effect) => effect.type === "invalid")) return;
    if (scenarioEvent.type === "retry") {
      unsavedResultRef.current = null;
      setResult(null);
      out.effects.push(...hintEffects(out.effects));
    }
    apply(out);
    if (scenarioEvent.type === "skip") app.navigate({ name: "scenarios" });
  };

  const choice = node?.interaction.type === "choice" ? node.interaction : null;

  const lastDecision = run?.decisions[run.decisions.length - 1];
  useScreenMood(
    scenarioMood({
      ruko,
      finished: run?.status === "completed" && result !== null,
      badgeEarned: result?.practisePassed === true,
      lastAnswerUnsafe: lastDecision !== undefined && !lastDecision.safe,
      choosing: choice !== null,
    }),
  );

  // Saying a choice picks it, exactly like tapping it. Not while the Ruko warning is showing.
  useTranscriptHandler((transcript) => {
    if (ruko || !choice) return;
    const optionId = matchSpokenOption(transcript.text, choice.options, lang);
    if (optionId) send({ type: "choose", optionId });
  });

  if (!node || !run) return <section className="screen" />;

  const finished = run.status === "completed" && result !== null;
  const nextScenario = scenarios.find((candidate) => candidate.number > scenario.number);

  return (
    <section className="screen player" data-testid="screen-player" data-scenario={scenario.id}>
      <div className="screen-head">
        <h1>{localize(scenario.title, lang)}</h1>
        <button type="button" className="btn" data-testid="back-scenarios" onClick={() => leaveTo({ name: "scenarios" })}>
          <Icon name="back" /> {translate("allStories")}
        </button>
      </div>

      <SimApp app={scenario.app} screen={screen} ruko={ruko} />

      {!ruko && node.interaction.type === "continue" && (
        <button type="button" className="btn primary huge" data-testid="next-button" onClick={() => send({ type: "continue" })}>
          {translate("next")} <Icon name="play" />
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
              <Icon name="medal" size={3.4} />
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
            {!result.practisePassed && (
              <button type="button" className="btn primary big" data-testid="retry-practise" onClick={() => send({ type: "retry" })}>
                <Icon name="retry" /> {translate("retry")}
              </button>
            )}
            {nextScenario && (
              <button type="button" className="btn primary big" data-testid="next-scenario" onClick={() => leaveTo({ name: "player", id: nextScenario.id })}>
                {translate("nextScenario")} <Icon name="play" />
              </button>
            )}
            <button type="button" className="btn big" data-testid="go-home" onClick={() => leaveTo({ name: "home" })}>
              {translate("home")}
            </button>
          </div>
        </div>
      )}

      {!finished && (
        <div className="controls" data-testid="player-controls">
          <button type="button" className="btn" data-testid="hint" disabled={!node.hint} onClick={() => send({ type: "hint" })}>
            <Icon name="hint" /> {translate("hint")}
          </button>
          <button type="button" className="btn" data-testid="replay-line" onClick={() => app.replay()}>
            <Icon name="replay" /> {translate("replay")}
          </button>
          <button type="button" className="btn" data-testid="retry" onClick={() => send({ type: "retry" })}>
            <Icon name="retry" /> {translate("retry")}
          </button>
          <button type="button" className="btn subtle" data-testid="skip" onClick={() => send({ type: "skip" })}>
            <Icon name="skip" /> {translate("skip")}
          </button>
        </div>
      )}
    </section>
  );
}
