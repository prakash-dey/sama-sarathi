import type { Lang } from "@saarthi/core";
import { useEffect } from "react";
import { useApp } from "../app-context";
import { TEXT_SCALES, VOICE_RATES } from "../config";
import { uiText, useT, type UiKey } from "../ui-strings";
import { Icon } from "../components/icons";

const LANG_CHOICES: { lang: Lang; label: string }[] = [
  { lang: "hi", label: "हिन्दी" },
  { lang: "en", label: "English" },
];
const RATE_LABELS: Record<(typeof VOICE_RATES)[number], UiKey> = { 0.75: "slow", 1: "normal", 1.25: "fast" };

export function Settings() {
  const app = useApp();
  const translate = useT();
  const prefs = app.learner?.prefs;

  useEffect(() => {
    app.say(uiText("settingsTitle"));
  }, []);

  if (!prefs) return null;
  const choice = (label: string, active: boolean, testId: string, onPick: () => void, language?: Lang) => (
    <button key={testId} type="button" className={`btn big choice${active ? " active" : ""}`} aria-pressed={active} data-testid={testId} lang={language} onClick={onPick}>
      {label}
    </button>
  );

  return (
    <section className="screen" data-testid="screen-settings">
      <div className="screen-head">
        <h1>{translate("settingsTitle")}</h1>
        <button type="button" className="btn" data-testid="back-home" onClick={() => app.navigate({ name: "home" })}>
          <Icon name="back" /> {translate("home")}
        </button>
      </div>

      <div className="setting">
        <h2>{translate("language")}</h2>
        <div className="row">{LANG_CHOICES.map((entry) => choice(entry.label, prefs.lang === entry.lang, `set-lang-${entry.lang}`, () => void app.updatePrefs({ lang: entry.lang }), entry.lang))}</div>
      </div>
      <div className="setting">
        <h2>{translate("voiceSpeed")}</h2>
        <div className="row">{VOICE_RATES.map((rate) => choice(translate(RATE_LABELS[rate]), prefs.voiceRate === rate, `set-rate-${rate}`, () => void app.updatePrefs({ voiceRate: rate })))}</div>
      </div>
      <div className="setting">
        <h2>{translate("textSize")}</h2>
        <div className="row">{TEXT_SCALES.map((scale) => choice(`${Math.round(scale * 100)}%`, prefs.textScale === scale, `set-scale-${scale}`, () => void app.updatePrefs({ textScale: scale })))}</div>
      </div>
      <div className="setting">
        <h2>{translate("audio")}</h2>
        <div className="row">
          {choice(translate("on"), prefs.audio, "set-audio-on", () => void app.updatePrefs({ audio: true }))}
          {choice(translate("off"), !prefs.audio, "set-audio-off", () => void app.updatePrefs({ audio: false }))}
        </div>
      </div>
      <div className="setting">
        <h2>{translate("highContrast")}</h2>
        <div className="row">
          {choice(translate("on"), prefs.highContrast, "set-contrast-on", () => void app.updatePrefs({ highContrast: true }))}
          {choice(translate("off"), !prefs.highContrast, "set-contrast-off", () => void app.updatePrefs({ highContrast: false }))}
        </div>
      </div>
      <div className="setting">
        <h2>{translate("consentSetting")}</h2>
        <div className="row">
          {choice(translate("on"), app.learner?.allowFacilitatorDetail === true, "set-consent-on", () => void app.updateProfile({ allowFacilitatorDetail: true }))}
          {choice(translate("off"), app.learner?.allowFacilitatorDetail !== true, "set-consent-off", () => void app.updateProfile({ allowFacilitatorDetail: false }))}
        </div>
      </div>
    </section>
  );
}
