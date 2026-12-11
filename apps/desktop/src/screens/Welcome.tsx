import { localize, type Lang, type LearnerProfile } from "@saarthi/core";
import { useEffect, useState, type FormEvent } from "react";
import { useApp } from "../app-context";
import { Avatar } from "../components/Avatars";
import { Icon } from "../components/icons";
import { AVATAR_IDS, DEFAULT_LANG, DEFAULT_PREFS, DEMO_SHORTCUT, LANG_CHOICES, NAME_MAX_LENGTH, PIN_LENGTH } from "../config";
import { facilitatorText } from "../facilitator/facilitator-strings";
import { generateLearnerCode } from "../lib/learner-code";
import { hashPin, newId } from "../services/store";
import { uiText, useT } from "../ui-strings";

type Mode = "pick" | "lang" | "avatar" | "name" | { pin: LearnerProfile };

export function Welcome() {
  const app = useApp();
  const translate = useT();
  const [profiles, setProfiles] = useState<LearnerProfile[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [mode, setMode] = useState<Mode>("pick");
  const [lang, setLang] = useState<Lang>(DEFAULT_LANG);
  const [avatar, setAvatar] = useState<string>(AVATAR_IDS[0] ?? "sun");
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const { store, say, setGuestLang } = app;
  useEffect(() => {
    void store.listProfiles().then((stored) => {
      setProfiles(stored);
      setLoaded(true);
    });
  }, [store]);

  // Demo mode (F19) is for facilitators and funders: a keyboard shortcut, not a button learners might press.
  const { navigate } = app;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey === DEMO_SHORTCUT.ctrl && event.shiftKey === DEMO_SHORTCUT.shift && event.key.toLowerCase() === DEMO_SHORTCUT.key) {
        event.preventDefault();
        navigate({ name: "demo" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);

  useEffect(() => {
    say(uiText("welcomeSay"));
    // greet once when the screen opens
  }, []);

  const chooseLang = (chosen: Lang) => {
    setLang(chosen);
    setGuestLang(chosen);
    setMode("avatar");
  };

  const select = (learner: LearnerProfile) => {
    setGuestLang(learner.prefs.lang);
    if (learner.pinHash) {
      setPin("");
      setError("");
      setMode({ pin: learner });
    } else app.signIn(learner);
  };

  const submitPin = async (event: FormEvent, learner: LearnerProfile) => {
    event.preventDefault();
    try {
      if ((await hashPin(pin)) === learner.pinHash) app.signIn(learner);
      else setError(translate("wrongPin"));
    } catch {
      setError(translate("pinUnavailable"));
    }
  };

  const create = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed === "") return;
    if (pin !== "" && !new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin)) {
      setError(translate("pinError"));
      return;
    }
    let pinHash: string | undefined;
    if (pin !== "") {
      try {
        pinHash = await hashPin(pin);
      } catch {
        setError(translate("pinUnavailable"));
        return;
      }
    }
    const profile: LearnerProfile = {
      id: newId("l"),
      name: trimmed,
      avatar,
      prefs: { ...DEFAULT_PREFS, lang },
      createdAt: new Date().toISOString(),
      code: generateLearnerCode(new Set(profiles.map((existing) => existing.code))),
      allowFacilitatorDetail: false,
      ...(pinHash ? { pinHash } : {}),
    };
    await store.saveProfile(profile);
    // First run continues with the spoken explanation, then the pre-check, then story 1.
    app.signIn(profile, { name: "intro" });
  };

  const remove = async (id: string) => {
    await store.deleteProfile(id);
    setProfiles((previous) => previous.filter((learner) => learner.id !== id));
    setConfirmDelete(null);
  };

  // The toggle cycles through every language and is labelled with the one it switches to.
  const nextLang = LANG_CHOICES[(LANG_CHOICES.findIndex((choice) => choice.lang === app.lang) + 1) % LANG_CHOICES.length];
  const langToggle = (
    <button type="button" className="btn small lang-toggle" data-testid="lang-toggle" onClick={() => nextLang && setGuestLang(nextLang.lang)}>
      <Icon name="browser" /> {nextLang?.label}
    </button>
  );

  if (typeof mode === "object") {
    const learner = mode.pin;
    return (
      <section className="screen narrow" data-testid="screen-pin">
        <h1>{translate("enterPin")}</h1>
        <div className="center-col">
          <Avatar id={learner.avatar} size={96} />
          <strong className="big-name">{learner.name}</strong>
        </div>
        <form onSubmit={(event) => void submitPin(event, learner)} className="stack">
          <input
            className="field pin-field"
            data-testid="pin-input"
            type="password"
            inputMode="numeric"
            maxLength={PIN_LENGTH}
            autoFocus
            aria-label={translate("enterPin")}
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, ""))}
          />
          {error !== "" && (
            <p className="error" role="alert" data-testid="pin-error">
              {error}
            </p>
          )}
          <div className="row">
            <button type="submit" className="btn primary big" data-testid="pin-submit">
              {translate("open")}
            </button>
            <button type="button" className="btn big" onClick={() => setMode("pick")}>
              {translate("back")}
            </button>
          </div>
        </form>
      </section>
    );
  }

  if (mode === "lang") {
    return (
      <section className="screen narrow" data-testid="screen-new-lang">
        <h1>{translate("chooseLanguage")}</h1>
        <p className="muted">{translate("stepLanguage")}</p>
        <div className="row big-row">
          {LANG_CHOICES.map((choice) => (
            <button key={choice.lang} type="button" className={`btn huge${choice.lang === lang ? " primary" : ""}`} data-testid={`lang-${choice.lang}`} lang={choice.lang === "en" ? "en" : "hi"} aria-pressed={choice.lang === lang} onClick={() => chooseLang(choice.lang)}>
              {choice.label}
            </button>
          ))}
        </div>
        <button type="button" className="btn" onClick={() => setMode("pick")}>
          {translate("back")}
        </button>
      </section>
    );
  }

  if (mode === "avatar") {
    return (
      <section className="screen narrow" data-testid="screen-new-avatar">
        <h1>{translate("chooseAvatar")}</h1>
        <p className="muted">{translate("stepAvatar")}</p>
        <div className="avatar-grid" role="radiogroup" aria-label={translate("chooseAvatar")}>
          {AVATAR_IDS.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={avatar === id}
              aria-label={id}
              data-testid={`avatar-${id}`}
              className={`avatar-choice${avatar === id ? " selected" : ""}`}
              onClick={() => setAvatar(id)}
            >
              <Avatar id={id} size={84} />
            </button>
          ))}
        </div>
        <div className="row">
          <button type="button" className="btn primary big" data-testid="avatar-next" onClick={() => setMode("name")}>
            {translate("next")}
          </button>
          <button type="button" className="btn big" onClick={() => setMode("lang")}>
            {translate("back")}
          </button>
        </div>
      </section>
    );
  }

  if (mode === "name") {
    return (
      <section className="screen narrow" data-testid="screen-new-name">
        <h1>{translate("yourName")}</h1>
        <p className="muted">{translate("stepName")}</p>
        <form onSubmit={(event) => void create(event)} className="stack">
          <div className="center-col">
            <Avatar id={avatar} size={96} />
          </div>
          <label className="label">
            {translate("yourName")}
            <input className="field" data-testid="name-input" autoFocus maxLength={NAME_MAX_LENGTH} placeholder={translate("namePlaceholder")} value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label className="label">
            {translate("pinOptional")}
            <input
              className="field pin-field"
              data-testid="new-pin-input"
              type="password"
              inputMode="numeric"
              maxLength={PIN_LENGTH}
              value={pin}
              onChange={(event) => setPin(event.target.value.replace(/\D/g, ""))}
            />
          </label>
          {error !== "" && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="row">
            <button type="submit" className="btn primary big" data-testid="create-profile" disabled={name.trim() === ""}>
              {translate("createProfile")}
            </button>
            <button type="button" className="btn big" onClick={() => setMode("avatar")}>
              {translate("back")}
            </button>
          </div>
        </form>
      </section>
    );
  }

  return (
    <section className="screen" data-testid="screen-welcome">
      <div className="screen-head">
        <h1>{translate("welcomeTitle")}</h1>
        {langToggle}
      </div>
      <div className="tile-grid" data-testid="profile-grid">
        {profiles.map((learner) => (
          <div key={learner.id} className="tile-wrap">
            <button type="button" className="tile" data-testid={`profile-${learner.name}`} onClick={() => select(learner)}>
              <Avatar id={learner.avatar} size={96} />
              <span className="tile-name">{learner.name}</span>
              {learner.pinHash && <Icon name="lock" />}
            </button>
            {confirmDelete === learner.id ? (
              <div className="confirm-inline" role="alert">
                <span>{translate("deleteLearnerSure")}</span>
                <button type="button" className="btn small danger" data-testid={`confirm-delete-${learner.name}`} onClick={() => void remove(learner.id)}>
                  {translate("yes")}
                </button>
                <button type="button" className="btn small" onClick={() => setConfirmDelete(null)}>
                  {translate("no")}
                </button>
              </div>
            ) : (
              <button type="button" className="btn small subtle" data-testid={`delete-${learner.name}`} onClick={() => setConfirmDelete(learner.id)}>
                {translate("deleteLearner")}
              </button>
            )}
          </div>
        ))}
        <button type="button" className="tile tile-new" data-testid="new-learner" disabled={!loaded} onClick={() => setMode("lang")}>
          <span className="plus" aria-hidden="true">
            +
          </span>
          <span className="tile-name">{translate("newLearner")}</span>
        </button>
      </div>
      <button type="button" className="btn small subtle teacher-entry" data-testid="teacher-entry" onClick={() => app.navigate({ name: "facilitator" })}>
        {localize(facilitatorText("teacher"), app.lang)}
      </button>
    </section>
  );
}
