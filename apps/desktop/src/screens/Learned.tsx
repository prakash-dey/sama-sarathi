import { scenarioProgress, localize } from "@saarthi/core";
import { useEffect, useMemo } from "react";
import { useApp } from "../app-context";
import { uiText, useT } from "../ui-strings";
import { Icon } from "../components/icons";

/** "What I learned": the key lesson of every story the learner passed, from their scenario memory. */
export function Learned() {
  const app = useApp();
  const translate = useT();
  const { memory, lang, content } = app;
  const { passed } = useMemo(() => scenarioProgress(memory), [memory]);
  const lessons = content.scenarios.filter((scenario) => passed.includes(scenario.id));

  useEffect(() => {
    app.say(uiText("learnedSay"));
  }, []);

  return (
    <section className="screen" data-testid="screen-learned">
      <div className="screen-head">
        <h1>{translate("learnedButton")}</h1>
        <button type="button" className="btn" data-testid="back-home" onClick={() => app.navigate({ name: "home" })}>
          <Icon name="back" /> {translate("home")}
        </button>
      </div>
      {lessons.length === 0 ? (
        <p className="notice" data-testid="learned-empty">
          {translate("learnedEmpty")}
        </p>
      ) : (
        <ul className="plain-list" data-testid="learned-list">
          {lessons.map((scenario) => (
            <li key={scenario.id} className="lesson-card" data-testid={`lesson-${scenario.id}`}>
              <span className="badge" aria-hidden="true">
                <Icon name="medal" size={2.4} /><b>{scenario.number}</b>
              </span>
              <span>
                <strong>{localize(scenario.title, lang)}</strong>
                <p className="lesson">{localize(scenario.keyLesson, lang)}</p>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
