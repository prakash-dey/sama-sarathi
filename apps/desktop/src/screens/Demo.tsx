import { localize, startScenario, stepScenario, type Scenario, type ScenarioEffect, type ScenarioNode, type ScenarioRunState } from "@saarthi/core";
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import { useApp } from "../app-context";
import { Icon } from "../components/icons";
import { SimApp } from "../components/SimApps";
import { useScreenMood } from "../lib/mascot-context";
import { DEMO_ADVANCE_MS, DEMO_CHOICE_PAUSE_MS, RUKO_DURATION_MS } from "../config";
import { useStickyScreen } from "../lib/sticky-screen";
import { playBeep } from "../services/beep";
import { uiText, useT } from "../ui-strings";

/** What the stage lets the keyboard handler do to the scenario that is playing. */
interface DemoControls {
  advance(): void;
}

/** The first-try demo attempt number: the demo never reads or writes the learner's memory. */
const DEMO_ATTEMPT = 1;

/** Demo mode (F19): pick stories, then they play themselves. Nothing is saved. */
export function Demo() {
  const app = useApp();
  const [queue, setQueue] = useState<Scenario[] | null>(null);

  const exit = useCallback(() => {
    app.say([]);
    app.navigate({ name: "welcome" });
  }, [app.say, app.navigate]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") exit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [exit]);

  if (!queue) return <DemoPicker onStart={setQueue} onExit={exit} />;
  return <DemoStage queue={queue} onExit={exit} onPickAgain={() => setQueue(null)} />;
}

function DemoPicker({ onStart, onExit }: { onStart(queue: Scenario[]): void; onExit(): void }) {
  const app = useApp();
  const translate = useT();
  const { scenarios } = app.content;
  const [picked, setPicked] = useState<Set<string>>(() => new Set(scenarios.map((scenario) => scenario.id)));

  useEffect(() => {
    app.say(uiText("demoPick"));
  }, []);

  const toggle = (id: string) =>
    setPicked((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <section className="screen narrow" data-testid="screen-demo-picker">
      <h1>{translate("demoTitle")}</h1>
      <h2>{translate("demoPick")}</h2>
      <div className="row">
        <button type="button" className="btn small" data-testid="demo-select-all" onClick={() => setPicked(new Set(scenarios.map((scenario) => scenario.id)))}>
          {translate("demoSelectAll")}
        </button>
        <button type="button" className="btn small" data-testid="demo-select-none" onClick={() => setPicked(new Set())}>
          {translate("demoSelectNone")}
        </button>
      </div>
      <ul className="plain-list demo-list">
        {scenarios.map((scenario) => (
          <li key={scenario.id}>
            <label className="demo-pick">
              <input type="checkbox" data-testid={`demo-pick-${scenario.id}`} checked={picked.has(scenario.id)} onChange={() => toggle(scenario.id)} />
              <span className="slot-num">{scenario.number}</span>
              <span>{localize(scenario.title, app.lang)}</span>
            </label>
          </li>
        ))}
      </ul>
      {picked.size === 0 && <p className="notice">{translate("demoNothingPicked")}</p>}
      <div className="row">
        <button type="button" className="btn primary huge" data-testid="demo-start" disabled={picked.size === 0} onClick={() => onStart(scenarios.filter((scenario) => picked.has(scenario.id)))}>
          <Icon name="play" /> {translate("demoStart")}
        </button>
        <button type="button" className="btn big" data-testid="demo-exit" onClick={onExit}>
          {translate("demoExit")}
        </button>
      </div>
    </section>
  );
}

function DemoStage({ queue, onExit, onPickAgain }: { queue: Scenario[]; onExit(): void; onPickAgain(): void }) {
  const translate = useT();
  const [position, setPosition] = useState(0);
  const [restartCount, setRestartCount] = useState(0);
  const [paused, setPaused] = useState(false);
  const controls = useRef<DemoControls | null>(null);
  const scenario = queue[position];
  const finishedAll = position >= queue.length;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === " ") {
        // Keep Space from also pressing whichever button has focus.
        event.preventDefault();
        if (event.type === "keydown") setPaused((previous) => !previous);
      } else if (event.type !== "keydown") return;
      else if (event.key === "ArrowRight") controls.current?.advance();
      else if (event.key === "ArrowLeft") {
        setPosition((previous) => Math.max(0, previous - 1));
        setRestartCount((previous) => previous + 1);
      } else if (event.key.toLowerCase() === "r") setRestartCount((previous) => previous + 1);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
    };
  }, []);

  const legend = (
    <div className="demo-bar" data-testid="demo-bar">
      <button type="button" className="btn small" data-testid="demo-pause" aria-pressed={paused} onClick={() => setPaused(!paused)}>
        {paused ? <Icon name="play" /> : <Icon name="pause" />} {paused ? translate("demoResume") : translate("demoPause")}
      </button>
      <button type="button" className="btn small" data-testid="demo-next" onClick={() => controls.current?.advance()}>
        {translate("demoNextNode")} <Icon name="next" />
      </button>
      <button type="button" className="btn small" data-testid="demo-previous" onClick={() => setPosition(Math.max(0, position - 1))}>
        <Icon name="back" /> {translate("demoPreviousStory")}
      </button>
      <button type="button" className="btn small" data-testid="demo-restart" onClick={() => setRestartCount(restartCount + 1)}>
        <Icon name="replay" /> {translate("demoRestart")}
      </button>
      <button type="button" className="btn small" data-testid="demo-exit" onClick={onExit}>
        <Icon name="close" /> {translate("demoExit")}
      </button>
      {paused && (
        <strong className="chip" data-testid="demo-paused">
          {translate("demoPaused")}
        </strong>
      )}
      <small className="muted demo-keys">{translate("demoKeys")}</small>
    </div>
  );

  if (finishedAll || !scenario) {
    return (
      <section className="screen narrow" data-testid="screen-demo-done">
        <h1>{translate("demoTitle")}</h1>
        <p className="notice">{translate("demoDone")}</p>
        <div className="row">
          <button type="button" className="btn primary big" data-testid="demo-again" onClick={onPickAgain}>
            <Icon name="replay" /> {translate("demoStart")}
          </button>
          <button type="button" className="btn big" data-testid="demo-exit" onClick={onExit}>
            {translate("demoExit")}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="screen player demo" data-testid="screen-demo" data-scenario={scenario.id}>
      {legend}
      <DemoScenario key={`${scenario.id}-${restartCount}-${position}`} scenario={scenario} paused={paused} controls={controls} onFinished={() => setPosition((previous) => previous + 1)} />
    </section>
  );
}

interface DemoScenarioProps {
  scenario: Scenario;
  paused: boolean;
  controls: MutableRefObject<DemoControls | null>;
  onFinished(): void;
}

/** Plays one story by itself: continues after each caption, picks the safe option after a pause. */
function DemoScenario({ scenario, paused, controls, onFinished }: DemoScenarioProps) {
  const app = useApp();
  const translate = useT();
  const [node, setNode] = useState<ScenarioNode | null>(null);
  const [ruko, setRuko] = useState(false);
  const runRef = useRef<ScenarioRunState | null>(null);
  const rukoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const screen = useStickyScreen(node);
  useScreenMood(ruko ? "concerned" : null);

  const apply = useCallback(
    (out: { state: ScenarioRunState; effects: ScenarioEffect[] }) => {
      runRef.current = out.state;
      const lines = out.effects.flatMap((effect) => (effect.type === "speak" ? [effect.text] : []));
      if (lines.length > 0) app.say(lines);
      for (const effect of out.effects) {
        if (effect.type === "showNode") setNode(effect.node);
        else if (effect.type === "ruko") {
          setRuko(true);
          playBeep();
          if (rukoTimer.current) clearTimeout(rukoTimer.current);
          rukoTimer.current = setTimeout(() => setRuko(false), RUKO_DURATION_MS);
        }
      }
    },
    [app.say],
  );

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    apply(startScenario(scenario, DEMO_ATTEMPT));
    return () => {
      if (rukoTimer.current) clearTimeout(rukoTimer.current);
    };
  }, []);

  /** One step forward: continue, or choose the safe option; after the last node, the next story. */
  const advance = () => {
    const run = runRef.current;
    const current = run ? scenario.nodes[run.nodeId] : undefined;
    if (!run || !current) return;
    if (run.status !== "running") return onFinished();
    const interaction = current.interaction;
    if (interaction.type === "continue") apply(stepScenario(scenario, run, { type: "continue" }));
    else if (interaction.type === "choice") {
      const option = interaction.options.find((candidate) => candidate.safe) ?? interaction.options[0];
      if (option) apply(stepScenario(scenario, run, { type: "choose", optionId: option.id }));
    }
  };
  const advanceRef = useRef(advance);
  advanceRef.current = advance;
  controls.current = { advance: () => advanceRef.current() };

  useEffect(() => {
    if (!node || paused || ruko) return;
    const delay = node.interaction.type === "choice" ? DEMO_CHOICE_PAUSE_MS : DEMO_ADVANCE_MS;
    const timer = setTimeout(() => advanceRef.current(), delay);
    return () => clearTimeout(timer);
  }, [node, paused, ruko]);

  if (!node) return null;
  const choice = node.interaction.type === "choice" ? node.interaction : null;
  return (
    <>
      <div className="screen-head">
        <h1>{localize(scenario.title, app.lang)}</h1>
      </div>
      <SimApp app={scenario.app} screen={screen} ruko={ruko} />
      {!ruko && choice && (
        <div className="options" data-testid="demo-options">
          <h2>{translate("chooseAnswer")}</h2>
          {choice.options.map((option) => (
            <div key={option.id} className={`option demo-option${option.safe ? " demo-safe" : ""}`} data-testid={`demo-option-${option.id}`}>
              {option.safe && <Icon name="check" /> }
              {localize(option.label, app.lang)}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
