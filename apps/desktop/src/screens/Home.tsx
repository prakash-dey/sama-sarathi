import { lastUnfinished, matchTask, scenarioProgress, localize, type LocalizedText, type MemoryRecord, type TaskDef } from "@saarthi/core";
import { buildLocalized } from "../lib/localized-text";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useApp } from "../app-context";
import { Avatar } from "../components/Avatars";
import { TOTAL_SCENARIOS, unlockedIds } from "../curriculum";
import { useTranscriptHandler } from "../services/speech-hooks";
import { uiText, useT } from "../ui-strings";
import { Icon } from "../components/icons";

/** Plain-language "last time" line from the most recent finished task. */
function lastTimeLine(memory: MemoryRecord[], tasks: TaskDef[]): LocalizedText | null {
  const latest = [...memory].sort((first, second) => (first.at < second.at ? 1 : -1)).find((record) => record.item.kind === "taskDone");
  const done = latest?.item;
  if (!done || done.kind !== "taskDone") return null;
  const folderName = done.vars["folderName"];
  if (done.taskId === "files.create-folder" && folderName) return uiText("lastMadeFolder", { name: folderName });
  const task = tasks.find((candidate) => candidate.id === done.taskId);
  if (!task) return null;
  return buildLocalized((language) => localize(uiText("lastDid", { task: localize(task.title, language) }), language));
}

export function Home() {
  const app = useApp();
  const translate = useT();
  const { learner, memory, lang, content } = app;
  const { matcherLexicon, scenarios, tasks } = content;
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState(false);

  const unfinished = useMemo(() => lastUnfinished(memory), [memory]);
  const unfinishedTask = unfinished ? tasks.find((x) => x.id === unfinished.taskId) : undefined;
  const last = useMemo(() => lastTimeLine(memory, tasks), [memory, tasks]);
  const { passed } = useMemo(() => scenarioProgress(memory), [memory]);
  const passedScenarios = scenarios.filter((scenario) => passed.includes(scenario.id));
  // The story to do next: the first one that is open but not yet passed.
  const unlocked = useMemo(() => unlockedIds(scenarios, passed), [passed]);
  const suggested = scenarios.find((scenario) => unlocked.has(scenario.id) && !passed.includes(scenario.id));
  const quizRecords = memory.flatMap((record) => (record.item.kind === "quiz" ? [{ at: record.at, item: record.item }] : []));
  const hasPreCheck = quizRecords.some((record) => record.item.quizId === "pre");
  const postCheck = quizRecords.filter((record) => record.item.quizId === "post").sort((first, second) => (first.at < second.at ? 1 : -1))[0]?.item;
  const allPassed = passed.length >= TOTAL_SCENARIOS;

  const name = learner?.name ?? "";
  useEffect(() => {
    const lines: LocalizedText[] = [uiText("hello", { name })];
    if (last) lines.push(last);
    lines.push(uiText("whatToDo"));
    app.say(lines);
    // Greet when the screen opens, or when memory first loads (last-time line appears).
  }, [name, last?.en]);

  const ask = (rawText: string) => {
    const text = rawText.trim();
    if (text === "") return;
    const best = matchTask(text, tasks, lang, matcherLexicon)[0];
    if (best) {
      app.navigate({ name: "task", id: best.taskId });
      return;
    }
    setAsked(true);
    app.say(uiText("dontKnowTask"));
    void app.remember({ kind: "question", text });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    ask(question);
  };

  // What the learner says with the talk button is handled exactly like typed text.
  useTranscriptHandler((transcript) => {
    setQuestion(transcript.text);
    ask(transcript.text);
  });

  return (
    <section className="screen" data-testid="screen-home">
      <div className="hello-row">
        {learner && <Avatar id={learner.avatar} size={72} />}
        <div>
          <h1 data-testid="home-greeting">{translate("hello", { name })}</h1>
          {last && <p className="lead">{localize(last, lang)}</p>}
        </div>
      </div>

      {unfinished && unfinishedTask && (
        <button type="button" className="btn primary big wide" data-testid="continue-task" onClick={() => app.navigate({ name: "task", id: unfinished.taskId, startStepIndex: unfinished.stepIndex })}>
          <Icon name="play" /> {translate("continueTask", { task: localize(unfinishedTask.title, lang) })}
        </button>
      )}

      {suggested && (
        <button type="button" className="btn big wide suggested" data-testid="suggested-scenario" onClick={() => app.navigate({ name: "player", id: suggested.id })}>
          <Icon name="shield" /> {translate("suggestedNext", { title: localize(suggested.title, lang) })}
        </button>
      )}

      {!hasPreCheck && (
        <button type="button" className="btn big wide" data-testid="go-precheck" onClick={() => app.navigate({ name: "quiz", quizId: "pre" })}>
          <Icon name="pencil" /> {translate("preCheckCta")}
        </button>
      )}

      {allPassed && !postCheck && (
        <button type="button" className="btn primary big wide" data-testid="go-postcheck" onClick={() => app.navigate({ name: "quiz", quizId: "post" })}>
          <Icon name="star" /> {translate("postCheckCta")}
        </button>
      )}
      {postCheck?.kind === "quiz" && (
        <p className="notice" data-testid="postcheck-score">
          <Icon name="star" /> {translate("postCheckDone", { score: String(postCheck.score), total: String(postCheck.total) })}
        </p>
      )}

      <form className="ask-form" onSubmit={submit}>
        <label className="label" htmlFor="ask-input">
          {translate("whatToDo")}
        </label>
        <div className="row nowrap">
          <input
            id="ask-input"
            className="field grow"
            data-testid="ask-input"
            placeholder={translate("typeHere")}
            value={question}
            onChange={(event) => {
              setQuestion(event.target.value);
              setAsked(false);
            }}
          />
          <button type="submit" className="btn primary big" data-testid="ask-submit">
            {translate("goButton")}
          </button>
        </div>
        {asked && (
          <p className="notice" role="status" data-testid="ask-unknown">
            {translate("dontKnowTask")}
          </p>
        )}
      </form>

      <div className="home-buttons">
        <button type="button" className="btn big home-btn" data-testid="go-scenarios" onClick={() => app.navigate({ name: "scenarios" })}>
          <Icon name="shield" /> {translate("scenarios")}
        </button>
        <button type="button" className="btn big home-btn" data-testid="go-learned" onClick={() => app.navigate({ name: "learned" })}>
          <Icon name="hint" /> {translate("learnedButton")}
        </button>
        <button type="button" className="btn big home-btn" data-testid="go-memory" onClick={() => app.navigate({ name: "memory" })}>
          <Icon name="memory" /> {translate("memory")}
        </button>
        <button type="button" className="btn big home-btn" data-testid="go-settings" onClick={() => app.navigate({ name: "settings" })}>
          <Icon name="gear" /> {translate("settings")}
        </button>
        <button type="button" className="btn big home-btn" data-testid="switch-learner" onClick={() => app.signOut()}>
          <Icon name="users" /> {translate("switchLearner")}
        </button>
      </div>

      <div className="progress-card">
        <h2>{translate("progressLabel")}</h2>
        <div className="progress-line">
          <div className="progress-bar" role="progressbar" aria-valuemin={0} aria-valuemax={TOTAL_SCENARIOS} aria-valuenow={passed.length} aria-label={translate("progressLabel")}>
            <div className="progress-fill" style={{ width: `${(passed.length / TOTAL_SCENARIOS) * 100}%` }} />
          </div>
          <strong data-testid="progress-text">{translate("progress", { n: String(passed.length), total: String(TOTAL_SCENARIOS) })}</strong>
        </div>
        <h2>{translate("badges")}</h2>
        <div className="badge-row" data-testid="badges">
          {passedScenarios.length === 0 && <span className="muted">{translate("noBadges")}</span>}
          {passedScenarios.map((scenario) => (
            <span key={scenario.id} className="badge" data-testid={`badge-${scenario.id}`} title={`${localize(scenario.title, lang)}: ${localize(scenario.keyLesson, lang)}`} role="img" aria-label={`${translate("badgeFor", { title: localize(scenario.title, lang) })}. ${localize(scenario.keyLesson, lang)}`}>
              <Icon name="medal" size={2.4} />
              <b>{scenario.number}</b>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
