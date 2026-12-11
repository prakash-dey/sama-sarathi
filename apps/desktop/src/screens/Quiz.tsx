import { localize, type LocalizedText, type MemoryRecord, type Quiz as QuizData, type QuizAnswer, type QuizQuestion } from "@saarthi/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "../app-context";
import { matchSpokenOption } from "../lib/spoken-answer";
import { uiText, useT } from "../ui-strings";

interface QuizProps {
  quizId: "pre" | "post";
  /** After the first-run pre-check the learner goes straight into the first story. */
  firstRun?: boolean;
  /** Replaces the quiz from the app content; tests pass a small fixture. */
  quizOverride?: QuizData;
}

/** The numbered, spoken form of a question: the prompt, then "1. first answer", "2. ...". */
function questionLines(question: QuizQuestion): LocalizedText[] {
  return [question.prompt, ...question.options.map((option, index) => ({ en: `${index + 1}. ${option.label.en}`, hi: `${index + 1}. ${option.label.hi}` }))];
}

/**
 * The 10-question check (F15), answered by tap or voice. It is an assessment, so there is no
 * right/wrong feedback while answering; the summary comes at the end.
 */
export function Quiz({ quizId, firstRun = false, quizOverride }: QuizProps) {
  const app = useApp();
  const { scenarios } = app.content;
  const quizData = quizOverride ?? app.content.quiz;
  const translate = useT();
  const { lang, speechInput, memory } = app;
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<QuizAnswer[]>([]);
  const [listening, setListening] = useState(false);
  const [notHeard, setNotHeard] = useState(false);
  const savedRef = useRef(false);

  const total = quizData.questions.length;
  const finished = answers.length >= total;
  const question = finished ? undefined : quizData.questions[index];
  const score = answers.filter((answer) => answer.correct).length;
  const intro = quizId === "pre" ? uiText("quizPreSay") : uiText("quizPostSay");

  useEffect(() => {
    if (!question) return;
    app.say(index === 0 ? [intro, ...questionLines(question)] : questionLines(question));
    setNotHeard(false);
    // Speak each new question once.
  }, [index, question === undefined]);

  const choose = useCallback(
    (optionId: string) => {
      const current = quizData.questions[answers.length];
      const option = current?.options.find((candidate) => candidate.id === optionId);
      if (!current || !option) return;
      const next: QuizAnswer[] = [...answers, { questionId: current.id, optionId, correct: option.correct }];
      setAnswers(next);
      setIndex(next.length);
    },
    [answers, quizData],
  );

  // Keyboard-only learners press 1..n to answer.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      const picked = question?.options[Number(event.key) - 1];
      if (picked) choose(picked.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [question, choose]);

  useEffect(() => {
    if (!finished || savedRef.current || total === 0) return;
    savedRef.current = true;
    void app.remember({ kind: "quiz", quizId, score, total, answers });
    app.say(uiText(quizId === "pre" ? "quizScorePre" : "quizScorePost", { score: String(score), total: String(total) }));
  }, [finished]);

  const toggleListening = async () => {
    if (!speechInput || !question) return;
    if (!listening) {
      setNotHeard(false);
      setListening(true);
      try {
        await speechInput.startListening(lang);
      } catch {
        setListening(false);
      }
      return;
    }
    setListening(false);
    const transcript = await speechInput.stopListening();
    const matched = transcript ? matchSpokenOption(transcript.text, question.options, lang) : null;
    if (matched) choose(matched);
    else {
      setNotHeard(true);
      app.say(uiText("quizNotHeard"));
    }
  };

  const title = translate(quizId === "pre" ? "quizPreTitle" : "quizPostTitle");

  if (finished) {
    const before = quizId === "post" ? latestPreScore(memory) : null;
    const firstScenario = scenarios[0];
    return (
      <section className="screen narrow" data-testid="screen-quiz-summary">
        <h1>{translate("quizSummaryTitle")}</h1>
        <div className="panel done">
          <p className="lead" data-testid="quiz-score">
            {translate(quizId === "pre" ? "quizScorePre" : "quizScorePost", { score: String(score), total: String(total) })}
          </p>
          {before && (
            <p data-testid="quiz-before">{translate("quizBefore", { score: String(before.score), total: String(before.total) })}</p>
          )}
        </div>
        <div className="row">
          {firstRun && firstScenario ? (
            <button type="button" className="btn primary huge" data-testid="quiz-continue" autoFocus onClick={() => app.navigate({ name: "player", id: firstScenario.id })}>
              {translate("quizStartStory")} ▶
            </button>
          ) : (
            <button type="button" className="btn primary huge" data-testid="quiz-continue" autoFocus onClick={() => app.navigate({ name: "home" })}>
              {translate("home")}
            </button>
          )}
        </div>
      </section>
    );
  }

  if (!question) return <section className="screen" data-testid="screen-quiz-empty" />;

  return (
    <section className="screen narrow" data-testid="screen-quiz" data-quiz={quizId}>
      <div className="screen-head">
        <h1>{title}</h1>
        <strong className="step-counter" data-testid="quiz-counter">
          {translate("quizQuestionOf", { a: String(index + 1), b: String(total) })}
        </strong>
      </div>
      <h2 className="quiz-prompt" data-testid="quiz-prompt" lang={lang}>
        {localize(question.prompt, lang)}
      </h2>
      <div className="options" data-testid="quiz-options" role="group" aria-label={translate("quizOptions")}>
        {question.options.map((option, optionIndex) => (
          <button key={option.id} type="button" className="btn option" data-testid={`quiz-option-${option.id}`} onClick={() => choose(option.id)}>
            <span className="option-number" aria-hidden="true">
              {optionIndex + 1}
            </span>
            {localize(option.label, lang)}
          </button>
        ))}
      </div>
      {speechInput?.available && (
        <div className="row">
          <button type="button" className={`btn big${listening ? " primary" : ""}`} data-testid="quiz-mic" aria-pressed={listening} onClick={() => void toggleListening()}>
            <span aria-hidden="true">🎤</span> {translate(listening ? "quizListening" : "quizSpeak")}
          </button>
          {notHeard && (
            <p className="notice" role="status" data-testid="quiz-not-heard">
              {translate("quizNotHeard")}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function latestPreScore(memory: MemoryRecord[]): { score: number; total: number } | null {
  const records = memory.filter((record) => record.item.kind === "quiz" && record.item.quizId === "pre").sort((first, second) => (first.at < second.at ? 1 : -1));
  const item = records[0]?.item;
  return item && item.kind === "quiz" ? { score: item.score, total: item.total } : null;
}
