import { localize, summariseSkills } from "@saarthi/core";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "../app-context";
import { describeMemory } from "../lib/memory-text";
import { uiText, useT } from "../ui-strings";
import { Icon } from "../components/icons";

export function Memory() {
  const app = useApp();
  const translate = useT();
  const { memory, lang, content } = app;
  const { tasks } = content;
  const [confirming, setConfirming] = useState(false);
  const skills = useMemo(() => summariseSkills(memory), [memory]);
  const visible = useMemo(() => memory.filter((record) => record.item.kind !== "lastSession" || record.item.taskId !== undefined || record.item.scenarioId !== undefined), [memory]);

  useEffect(() => {
    app.say(uiText("memorySay"));
  }, []);

  return (
    <section className="screen" data-testid="screen-memory">
      <div className="screen-head">
        <h1>{translate("memoryTitle")}</h1>
        <button type="button" className="btn" data-testid="back-home" onClick={() => app.navigate({ name: "home" })}>
          <Icon name="back" /> {translate("home")}
        </button>
      </div>

      {skills.length > 0 && (
        <div className="panel">
          <h2>{translate("skillsTitle")}</h2>
          <ul className="plain-list" data-testid="skills">
            {skills.map((skill) => {
              const title = tasks.find((task) => task.id === skill.taskId)?.title;
              return (
                <li key={skill.taskId} className="memory-row" data-testid={`skill-${skill.taskId}`}>
                  <span>
                    {title ? localize(title, lang) : skill.taskId} · {translate("timesDone", { n: String(skill.timesDone) })}
                  </span>
                  {skill.learned && (
                    <span className="chip" data-testid={`learned-${skill.taskId}`}>
                      <Icon name="star" size={1} /> {translate("learned")}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {visible.length === 0 ? (
        <p className="notice" data-testid="memory-empty">
          {translate("memoryEmpty")}
        </p>
      ) : (
        <ul className="plain-list" data-testid="memory-list">
          {visible.map((record) => (
            <li key={record.id} className="memory-row" data-testid="memory-item">
              <span>{localize(describeMemory(record, content), lang)}</span>
              <button type="button" className="btn small danger" data-testid="memory-delete" onClick={() => void app.forget(record.id)}>
                {translate("delete")}
              </button>
            </li>
          ))}
        </ul>
      )}

      {visible.length > 0 &&
        (confirming ? (
          <div className="panel risk" role="alertdialog" data-testid="forget-confirm">
            <p className="lead">{translate("forgetSure")}</p>
            <div className="row">
              <button
                type="button"
                className="btn danger big"
                data-testid="forget-yes"
                onClick={() => {
                  void app.forgetAll();
                  setConfirming(false);
                }}
              >
                {translate("yesForget")}
              </button>
              <button type="button" className="btn big" onClick={() => setConfirming(false)}>
                {translate("cancel")}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn danger big" data-testid="forget-all" onClick={() => setConfirming(true)}>
            {translate("forgetAll")}
          </button>
        ))}
    </section>
  );
}
