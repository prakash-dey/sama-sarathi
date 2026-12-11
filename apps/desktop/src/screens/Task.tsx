import { resolveStep, localize, type LocalizedText, type MemoryItem, type ScreenRect, type TaskDef, type TaskEffect, type TaskRunResult, type TaskRunState, type UiTarget } from "@saarthi/core";
import { TaskDriver } from "@saarthi/platform";
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../app-context";
import { POINTER_POLL_MS, CHECK_THINKING_DELAY_MS, TICK_INTERVAL_MS } from "../config";
import { Icon } from "../components/icons";
import { useScreenMood } from "../lib/mascot-context";
import { taskMood } from "../lib/mascot-mood";
import { PointerRing } from "../components/PointerRing";
import { PracticeDesktop, createPracticeAdapter } from "../components/PracticeDesktop";
import { PausableAdapter } from "../services/pausable";
import { uiText, useT } from "../ui-strings";

export function Task({ id, startStepIndex = 0 }: { id: string; startStepIndex?: number }) {
  const translate = useT();
  const app = useApp();
  const { tasks } = app.content;
  const task = tasks.find((x) => x.id === id);
  if (!task) {
    return (
      <section className="screen" data-testid="screen-task-missing">
        <p className="notice">{translate("dontKnowTask")}</p>
        <button type="button" className="btn" onClick={() => app.navigate({ name: "home" })}>
          {translate("home")}
        </button>
      </section>
    );
  }
  return <TaskInner key={task.id} task={task} startStepIndex={startStepIndex} />;
}

function TaskInner({ task, startStepIndex }: { task: TaskDef; startStepIndex: number }) {
  const app = useApp();
  const translate = useT();
  const { lang } = app;
  const appRef = useRef(app);
  appRef.current = app;

  const [mock] = useState(() => createPracticeAdapter());
  // Real desktop first when the shell can guide it; the learner may switch to the safe practice desktop.
  const [practice, setPractice] = useState(!app.runtime.guidesRealDesktop);
  const { runtime } = app;
  const { guideLexicon } = app.content;
  const pausable = useMemo(() => new PausableAdapter(practice ? mock : runtime.adapter), [practice, mock, runtime]);
  const driverRef = useRef<TaskDriver | null>(null);
  const [snap, setSnap] = useState<Pick<TaskRunState, "stepIndex" | "status">>({ stepIndex: 0, status: "running" });
  const [offTrack, setOffTrack] = useState<LocalizedText | null>(null);
  const [finished, setFinished] = useState<TaskRunResult | null>(null);
  const [paused, setPaused] = useState(false);
  const [target, setTarget] = useState<UiTarget | null>(null);
  const [rect, setRect] = useState<ScreenRect | null>(null);
  // Saarthi shows her "thinking" face while a check of the screen is really taking a while.
  const [checking, setChecking] = useState(false);
  const checkingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedStep = useRef(-1);
  // Every help moment (hint button, stuck for 20 s, off-track) is remembered as "stepHelp" for the facilitator's stuck points.
  const helpCount = useRef(0);
  const helpReason = useRef<Extract<MemoryItem, { kind: "stepHelp" }>["reason"]>("stuck");
  // A resumed task says so once, just before its first step is spoken.
  const resumePending = useRef(startStepIndex > 0);

  // Run the task: driver + 1 s tick. Restarts from step 1 when the learner switches to practice.
  useEffect(() => {
    setFinished(null);
    setOffTrack(null);
    setTarget(null);
    savedStep.current = -1;
    helpCount.current = 0;
    const syncSnap = () => {
      const current = driverRef.current;
      if (!current) return;
      const runState = current.state;
      setSnap((previous) =>
        previous.stepIndex === runState.stepIndex && previous.status === runState.status ? previous : { stepIndex: runState.stepIndex, status: runState.status },
      );
      if (runState.hintsUsed > helpCount.current) {
        helpCount.current = runState.hintsUsed;
        void appRef.current.remember({ kind: "stepHelp", taskId: task.id, stepIndex: runState.stepIndex, reason: helpReason.current });
        helpReason.current = "stuck";
      }
      if (runState.status === "running" && savedStep.current !== runState.stepIndex) {
        savedStep.current = runState.stepIndex;
        void appRef.current.rememberLastSession(task.id, runState.stepIndex);
      }
    };
    const speakStep = (text: LocalizedText) => {
      const running = driverRef.current?.state.status === "running";
      if (resumePending.current && running) {
        resumePending.current = false;
        const step = String((driverRef.current?.state.stepIndex ?? 0) + 1);
        appRef.current.say([uiText("resumeFromStep", { step }), text]);
      } else appRef.current.say(text);
    };
    const onEffect = (effect: TaskEffect) => {
      switch (effect.type) {
        case "speak":
          speakStep(effect.text);
          break;
        case "point":
          setTarget(effect.target);
          break;
        case "offTrack":
          helpReason.current = "offTrack";
          setOffTrack(effect.say);
          appRef.current.say(effect.say);
          break;
        case "completed":
          setFinished(effect.result);
          setTarget(null);
          if (!effect.result.cancelled) {
            void appRef.current.remember({ kind: "taskDone", taskId: effect.result.taskId, vars: effect.result.vars, unaided: effect.result.unaided });
          }
          break;
        case "runCheck":
          break;
      }
      syncSnap();
    };
    const onCheckingChange = (isChecking: boolean) => {
      if (checkingTimer.current) clearTimeout(checkingTimer.current);
      checkingTimer.current = isChecking ? setTimeout(() => setChecking(true), CHECK_THINKING_DELAY_MS) : null;
      if (!isChecking) setChecking(false);
    };
    const driver = new TaskDriver(task, pausable, { onEffect, onCheckingChange }, { lang, lexicon: guideLexicon, startStepIndex });
    driverRef.current = driver;
    driver.start();
    syncSnap();
    const timer = setInterval(() => {
      if (!pausable.paused) driver.tick();
      syncSnap();
    }, TICK_INTERVAL_MS);
    return () => {
      clearInterval(timer);
      driver.stop();
    };
  }, [task, pausable]);

  // Pointer: re-locate the target a few times a second (the desktop re-renders under it).
  useEffect(() => {
    if (!target) {
      setRect(null);
      return;
    }
    let live = true;
    const locate = () => {
      void pausable.locate(target, lang).then((found) => {
        if (live) setRect(found);
      });
    };
    locate();
    const id = setInterval(locate, POINTER_POLL_MS);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [target, paused, lang, pausable]);

  // Real tasks: shrink to a side panel so the learner can use other apps; restore when done or leaving.
  const companionActive = !practice && !finished;
  useEffect(() => {
    if (!companionActive) return;
    void runtime.companion.enter().catch((error: unknown) => console.warn("companion mode failed", error));
    return () => {
      void runtime.companion.leave().catch((error: unknown) => console.warn("leaving companion mode failed", error));
    };
  }, [companionActive, runtime]);

  // Real tasks: the ring lives in the overlay window, not on this page.
  const overlayRect = paused ? null : rect;
  useEffect(() => {
    void runtime.pointer.point(practice ? null : overlayRect).catch((error: unknown) => console.warn("pointer failed", error));
  }, [practice, overlayRect, runtime]);
  useEffect(
    () => () => {
      void runtime.pointer.point(null).catch(() => undefined);
    },
    [runtime],
  );

  useEffect(
    () => () => {
      if (checkingTimer.current) clearTimeout(checkingTimer.current);
    },
    [],
  );

  const togglePause = () => {
    const next = !paused;
    pausable.paused = next;
    setPaused(next);
    if (next) setRect(null);
  };

  const askForHelp = () => {
    helpReason.current = "hint";
    driverRef.current?.send({ type: "hint", at: Date.now() });
  };

  // The steps already done, for bringing the practice desktop to where a resumed task left off.
  const resumeChecks = useMemo(
    () => (startStepIndex > 0 ? task.steps.slice(0, startStepIndex).map((_step, index) => resolveStep(task, mock.os, index).check) : undefined),
    [task, startStepIndex, mock],
  );

  const driver = driverRef.current;
  const compact = runtime.guidesRealDesktop && !practice;
  const running = snap.status === "running" && !finished;
  const check = running ? resolveStep(task, pausable.os, Math.min(snap.stepIndex, task.steps.length - 1)).check : null;
  const needsAsk = check?.kind === "askLearner";
  useScreenMood(
    taskMood({
      paused,
      confirmingRisk: snap.status === "confirming-risk",
      finishedOk: finished !== null && !finished.cancelled,
      checking,
    }),
  );

  return (
    <section className={`screen task${compact ? " compact" : ""}`} data-testid="screen-task" data-task={task.id}>
      <div className="screen-head">
        <h1>{localize(task.title, lang)}</h1>
        <button type="button" className="btn" data-testid="back-home" onClick={() => app.navigate({ name: "home" })}>
          <Icon name="back" /> {translate("home")}
        </button>
      </div>

      <div className="status-row">
        {running && (
          <strong className="step-counter" data-testid="step-counter">
            {translate("stepOf", { a: String(snap.stepIndex + 1), b: String(task.steps.length) })}
          </strong>
        )}
        <div className="watch">
          {!paused ? (
            <span className="eye" data-testid="eye-icon" role="img" aria-label={translate("watching")} title={translate("watching")}>
              <Icon name="eye" size={1.8} />
            </span>
          ) : (
            <span className="eye off" data-testid="eye-off-icon" role="img" aria-label={translate("notWatching")} title={translate("notWatching")}>
              <Icon name="eyeOff" size={1.8} />
            </span>
          )}
          <button type="button" className="btn small" data-testid="pause-toggle" aria-pressed={paused} onClick={togglePause}>
            {paused ? <Icon name="play" /> : <Icon name="pause" />} {paused ? translate("resume") : translate("pause")}
          </button>
        </div>
        {running && !practice && (
          <button type="button" className="btn small" data-testid="practice-instead" onClick={() => setPractice(true)}>
            {translate("practiceInstead")}
          </button>
        )}
        {running && (
          <button type="button" className="btn small" data-testid="task-help" onClick={askForHelp}>
            <Icon name="hint" /> {translate("help")}
          </button>
        )}
        {running && (
          <button type="button" className="btn small" data-testid="task-stop" onClick={() => driver?.send({ type: "cancel" })}>
            <Icon name="stop" /> {translate("stopTask")}
          </button>
        )}
      </div>

      {snap.status === "confirming-risk" && task.risky && !finished && (
        <div className="panel risk" data-testid="risk-panel" role="alertdialog" aria-label={translate("riskTitle")}>
          <h2>
            <Icon name="warning" /> {translate("riskTitle")}
          </h2>
          <p>{localize(task.risky.tip, lang)}</p>
          <p className="lead">{translate("areYouSure")}</p>
          <div className="row">
            <button type="button" className="btn primary big" data-testid="confirm-yes" onClick={() => driver?.send({ type: "confirmRisk", proceed: true, at: Date.now() })}>
              {translate("yes")}
            </button>
            <button type="button" className="btn big" data-testid="confirm-no" onClick={() => driver?.send({ type: "confirmRisk", proceed: false, at: Date.now() })}>
              {translate("no")}
            </button>
          </div>
        </div>
      )}

      {offTrack && running && (
        <div className="panel warn" data-testid="off-track" role="status">
          <p>{localize(offTrack, lang)}</p>
          <button
            type="button"
            className="btn primary"
            data-testid="try-again"
            onClick={() => {
              setOffTrack(null);
              if (driver) app.say(resolveStep(task, pausable.os, driver.state.stepIndex).say);
            }}
          >
            {translate("tryAgain")}
          </button>
        </div>
      )}

      {needsAsk && (
        <button type="button" className="btn primary huge" data-testid="i-did-it" onClick={() => driver?.send({ type: "checkResult", result: { status: "pass" }, at: Date.now() })}>
          <Icon name="check" /> {translate("iDidIt")}
        </button>
      )}

      {finished && (
        <div className="panel done" data-testid="task-finished" role="status">
          <h2>
            {finished.cancelled ? translate("taskCancelled") : <><Icon name="sparkle" /> {translate("taskFinished")}</>}
          </h2>
          <div className="row">
            <button type="button" className="btn primary big" data-testid="go-home" onClick={() => app.navigate({ name: "home" })}>
              {translate("home")}
            </button>
            <button type="button" className="btn big" onClick={() => app.navigate({ name: "home" })}>
              {translate("anotherTask")}
            </button>
          </div>
        </div>
      )}

      {practice && <PracticeDesktop adapter={mock} onElementsChanged={() => driverRef.current?.tick()} {...(resumeChecks ? { resumeChecks } : {})} />}

      {practice && overlayRect && <PointerRing rect={overlayRect} />}
    </section>
  );
}
