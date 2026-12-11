import type { LocalizedText } from "@saarthi/core";
import { useEffect, useState } from "react";
import { useApp } from "../app-context";
import { Icon, type IconName } from "../components/icons";
import { uiText, useT, type UiKey } from "../ui-strings";

interface IntroSlide {
  icon: IconName;
  title: UiKey;
  body: UiKey;
  /** Label for the icon when it carries meaning (the eye is what the learner will see on the Task screen). */
  iconLabel?: UiKey;
}

/** Three short slides, about ten seconds spoken each: what Saarthi watches, remembers, and how to pause her. */
const INTRO_SLIDES: readonly IntroSlide[] = [
  { icon: "eye", title: "introTitleWatch", body: "introBodyWatch", iconLabel: "introEyeLabel" },
  { icon: "memory", title: "introTitleMemory", body: "introBodyMemory" },
  { icon: "pause", title: "introTitlePause", body: "introBodyPause" },
];

/** The heading is on screen; Saarthi speaks (and captions) the explanation itself. */
function slideLines(slide: IntroSlide): LocalizedText[] {
  return [uiText(slide.body)];
}

/** First run: the captioned, spoken explanation and the consent choice (default off). */
export function Intro() {
  const app = useApp();
  const translate = useT();
  const [slideIndex, setSlideIndex] = useState(0);
  const slide = INTRO_SLIDES[slideIndex];
  const last = slideIndex === INTRO_SLIDES.length - 1;
  const consent = app.learner?.allowFacilitatorDetail ?? false;

  useEffect(() => {
    if (slide) app.say(slideLines(slide));
  }, [slideIndex]);

  if (!slide) return null;
  return (
    <section className="screen narrow" data-testid="screen-intro" data-slide={slideIndex + 1}>
      <p className="muted" data-testid="intro-progress">
        {translate("introSlideOf", { a: String(slideIndex + 1), b: String(INTRO_SLIDES.length) })}
      </p>
      <div className="intro-slide">
        <span className="intro-icon" data-testid={`intro-icon-${slideIndex + 1}`} {...(slide.iconLabel ? { role: "img", "aria-label": translate(slide.iconLabel) } : { "aria-hidden": true })}>
          <Icon name={slide.icon} size={5} />
        </span>
        <h1 data-testid="intro-title">{translate(slide.title)}</h1>
        <p className="lead" data-testid="intro-body">
          {translate(slide.body)}
        </p>
      </div>

      {last && (
        <div className="panel consent" data-testid="consent-panel">
          <button
            type="button"
            role="switch"
            aria-checked={consent}
            className={`consent-toggle${consent ? " on" : ""}`}
            data-testid="consent-toggle"
            onClick={() => void app.updateProfile({ allowFacilitatorDetail: !consent })}
          >
            <span className="switch-track" aria-hidden="true">
              <span className="switch-thumb" />
            </span>
            <span>{translate("consentLabel")}</span>
            <strong>{consent ? translate("on") : translate("off")}</strong>
          </button>
          <p className="muted">{translate("consentHint")}</p>
        </div>
      )}

      <div className="row">
        {slideIndex > 0 && (
          <button type="button" className="btn big" data-testid="intro-back" onClick={() => setSlideIndex(slideIndex - 1)}>
            {translate("back")}
          </button>
        )}
        {last ? (
          <button type="button" className="btn primary huge" data-testid="intro-start" autoFocus onClick={() => app.navigate({ name: "quiz", quizId: "pre", firstRun: true })}>
            {translate("startLearning")} <Icon name="play" />
          </button>
        ) : (
          <button type="button" className="btn primary huge" data-testid="intro-next" autoFocus onClick={() => setSlideIndex(slideIndex + 1)}>
            {translate("next")} <Icon name="play" />
          </button>
        )}
      </div>
    </section>
  );
}
