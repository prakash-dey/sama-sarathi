import type { CentreSettings, Lang } from "@saarthi/core";
import { useEffect, useState, type FormEvent } from "react";
import { useApp } from "../app-context";
import { CENTRE_NAME_MAX_LENGTH, DEFAULT_LANG, FACILITATOR_PASSWORD_MIN_LENGTH } from "../config";
import { AudioCheck } from "./AudioCheck";
import { facilitatorText, useFT } from "./facilitator-strings";
import { hashPassword } from "./password";
import { setupFormProblem } from "./setup-validation";

const LANG_CHOICES: { lang: Lang; label: string }[] = [
  { lang: "hi", label: "हिन्दी" },
  { lang: "en", label: "English" },
];

/** First launch: facilitator password, centre name, default language, then the speaker and mic check. */
export function Setup() {
  const app = useApp();
  const translate = useFT();
  const [step, setStep] = useState<"details" | "audio">("details");
  const [saved, setSaved] = useState<CentreSettings | null>(null);
  const [centreName, setCentreName] = useState("");
  const [defaultLang, setDefaultLang] = useState<Lang>(DEFAULT_LANG);
  const [password, setPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    app.say(facilitatorText("setupSay"));
    // greet once when the screen opens
  }, []);

  const submitDetails = async (event: FormEvent) => {
    event.preventDefault();
    const problem = setupFormProblem({ centreName, password, repeatPassword });
    if (problem) {
      setError(translate(problem, { count: String(FACILITATOR_PASSWORD_MIN_LENGTH) }));
      return;
    }
    try {
      const settings: CentreSettings = {
        centreName: centreName.trim(),
        defaultLang,
        facilitatorPasswordHash: await hashPassword(password),
        onlineUpdatesEnabled: false,
        createdAt: new Date().toISOString(),
      };
      await app.runtime.settings.saveCentreSettings(settings);
      app.setGuestLang(defaultLang);
      setSaved(settings);
      setStep("audio");
    } catch {
      setError(translate("setupSaveError"));
    }
  };

  const markSpeakerHeard = () => {
    if (!saved) return;
    const next: CentreSettings = { ...saved, audioCheckPassedAt: new Date().toISOString() };
    setSaved(next);
    void app.runtime.settings.saveCentreSettings(next);
  };

  if (step === "audio") return <AudioCheck onSpeakerHeard={markSpeakerHeard} onDone={() => app.navigate({ name: "welcome" })} />;

  return (
    <section className="screen narrow" data-testid="screen-setup">
      <h1>{translate("setupTitle")}</h1>
      <p className="muted">{translate("setupIntro")}</p>
      <form className="stack" onSubmit={(event) => void submitDetails(event)}>
        <label className="label">
          {translate("centreName")}
          <input className="field" autoFocus data-testid="setup-centre-name" maxLength={CENTRE_NAME_MAX_LENGTH} value={centreName} onChange={(event) => setCentreName(event.target.value)} />
        </label>
        <div className="label">
          {translate("defaultLanguage")}
          <div className="row">
            {LANG_CHOICES.map((choice) => (
              <button
                key={choice.lang}
                type="button"
                lang={choice.lang}
                className={`btn big choice${defaultLang === choice.lang ? " active" : ""}`}
                aria-pressed={defaultLang === choice.lang}
                data-testid={`setup-lang-${choice.lang}`}
                onClick={() => setDefaultLang(choice.lang)}
              >
                {choice.label}
              </button>
            ))}
          </div>
        </div>
        <label className="label">
          {translate("newPassword")}
          <input className="field" type="password" data-testid="setup-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        <label className="label">
          {translate("repeatPassword")}
          <input className="field" type="password" data-testid="setup-password-repeat" value={repeatPassword} onChange={(event) => setRepeatPassword(event.target.value)} />
        </label>
        <p className="muted">{translate("passwordWarning")}</p>
        {error !== "" && (
          <p className="error" role="alert" data-testid="setup-error">
            {error}
          </p>
        )}
        <button type="submit" className="btn primary big" data-testid="setup-next">
          {translate("next")}
        </button>
      </form>
    </section>
  );
}
