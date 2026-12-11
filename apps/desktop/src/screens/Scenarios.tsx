import { scenarioProgress, localize } from "@saarthi/core";
import { useEffect, useMemo } from "react";
import { useApp } from "../app-context";
import { CURRICULUM, unlockedIds } from "../curriculum";
import { Icon, type IconName } from "../components/icons";
import { uiText, useT } from "../ui-strings";

export function Scenarios() {
  const app = useApp();
  const translate = useT();
  const { lang, memory, content } = app;
  const { scenarios } = content;
  const { completed, passed } = useMemo(() => scenarioProgress(memory), [memory]);
  const unlocked = useMemo(() => unlockedIds(scenarios, passed), [scenarios, passed]);

  useEffect(() => {
    app.say(uiText("scenariosSay"));
  }, []);

  return (
    <section className="screen" data-testid="screen-scenarios">
      <div className="screen-head">
        <h1>{translate("scenariosTitle")}</h1>
        <button type="button" className="btn" data-testid="back-home" onClick={() => app.navigate({ name: "home" })}>
          <Icon name="back" /> {translate("home")}
        </button>
      </div>
      <ol className="scenario-list">
        {CURRICULUM.map((slot) => {
          const content = scenarios.find((scenario) => scenario.number === slot.number);
          if (!content) {
            return (
              <li key={slot.number} className="scenario-row soon" data-testid={`slot-${slot.number}`} data-status="soon">
                <span className="slot-num">{slot.number}</span>
                <span className="slot-title">
                  <strong>{translate("comingSoon")}</strong>
                  <small>{localize(slot.title, lang)}</small>
                </span>
              </li>
            );
          }
          const isPassed = passed.includes(content.id);
          const isUnlocked = unlocked.has(content.id);
          const status = isPassed ? "passed" : completed.includes(content.id) ? "done" : isUnlocked ? "new" : "locked";
          const label = { passed: translate("statusPassed"), done: translate("statusDone"), new: translate("statusNew"), locked: translate("statusLocked") }[status];
          const STATUS_ICONS: Record<typeof status, IconName> = { passed: "medal", done: "check", new: "play", locked: "lock" };
          const icon = STATUS_ICONS[status];
          return (
            <li key={content.id} className={`scenario-row ${status}`} data-testid={`slot-${slot.number}`} data-status={status}>
              <span className="slot-num">{content.number}</span>
              <span className="slot-title">
                <strong>{localize(content.title, lang)}</strong>
                <small>
                  {label} · {translate("minutes", { n: String(content.durationMin) })}
                </small>
              </span>
              <button
                type="button"
                className="btn primary"
                data-testid={`play-${content.id}`}
                disabled={status === "locked"}
                aria-label={`${translate("storyNumber", { n: String(content.number) })}: ${localize(content.title, lang)}. ${label}`}
                onClick={() => app.navigate({ name: "player", id: content.id })}
              >
                <Icon name={icon} /> {status === "locked" ? translate("statusLocked") : translate("start")}
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
