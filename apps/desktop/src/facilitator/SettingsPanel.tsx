import type { CentreSettings, Lang } from "@saarthi/core";
import { useState, type FormEvent } from "react";
import { useApp } from "../app-context";
import { CENTRE_NAME_MAX_LENGTH, FACILITATOR_PASSWORD_MIN_LENGTH } from "../config";
import { useFT, type FacilitatorKey } from "./facilitator-strings";
import { hashPassword, verifyPassword } from "./password";
import { passwordProblem } from "./setup-validation";

const LANG_CHOICES: { lang: Lang; label: string }[] = [
  { lang: "hi", label: "हिन्दी" },
  { lang: "en", label: "English" },
];

interface SettingsPanelProps {
  settings: CentreSettings;
  onSaved: (settings: CentreSettings) => void;
}

/** Centre name, default language, online updates and password. */
export function SettingsPanel({ settings, onSaved }: SettingsPanelProps) {
  const app = useApp();
  const translate = useFT();
  const [centreName, setCentreName] = useState(settings.centreName);
  const [notice, setNotice] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState<{ text: string; isError: boolean } | null>(null);

  const save = async (next: CentreSettings) => {
    await app.runtime.settings.saveCentreSettings(next);
    onSaved(next);
    setNotice(translate("saved"));
  };

  const saveName = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = centreName.trim();
    if (trimmed === "") return;
    await save({ ...settings, centreName: trimmed });
  };

  const problemText = (key: FacilitatorKey): string => translate(key, { count: String(FACILITATOR_PASSWORD_MIN_LENGTH) });

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    const problem = passwordProblem(newPassword, repeatPassword);
    if (problem) {
      setPasswordMessage({ text: problemText(problem), isError: true });
      return;
    }
    if (!(await verifyPassword(currentPassword, settings.facilitatorPasswordHash))) {
      setPasswordMessage({ text: translate("wrongPassword"), isError: true });
      return;
    }
    await save({ ...settings, facilitatorPasswordHash: await hashPassword(newPassword) });
    setCurrentPassword("");
    setNewPassword("");
    setRepeatPassword("");
    setPasswordMessage({ text: translate("passwordChanged"), isError: false });
  };

  return (
    <div className="stack" data-testid="facilitator-settings">
      <form className="panel stack" onSubmit={(event) => void saveName(event)}>
        <h2>{translate("settingsCentre")}</h2>
        <label className="label">
          {translate("centreName")}
          <input className="field" data-testid="settings-centre-name" maxLength={CENTRE_NAME_MAX_LENGTH} value={centreName} onChange={(event) => setCentreName(event.target.value)} />
        </label>
        <button type="submit" className="btn primary" data-testid="settings-save-name" disabled={centreName.trim() === ""}>
          {translate("saveSettings")}
        </button>
      </form>

      <div className="panel stack">
        <h2>{translate("defaultLanguage")}</h2>
        <div className="row">
          {LANG_CHOICES.map((choice) => (
            <button
              key={choice.lang}
              type="button"
              lang={choice.lang}
              className={`btn big choice${settings.defaultLang === choice.lang ? " active" : ""}`}
              aria-pressed={settings.defaultLang === choice.lang}
              data-testid={`settings-lang-${choice.lang}`}
              onClick={() => void save({ ...settings, defaultLang: choice.lang })}
            >
              {choice.label}
            </button>
          ))}
        </div>
      </div>

      <div className="panel stack">
        <h2>{translate("onlineUpdates")}</h2>
        <p>{translate("onlineUpdatesExplain")}</p>
        <label className="row">
          <input
            type="checkbox"
            data-testid="settings-online-updates"
            checked={settings.onlineUpdatesEnabled}
            onChange={(event) => void save({ ...settings, onlineUpdatesEnabled: event.target.checked })}
          />
          <span>{translate("onlineUpdates")}</span>
        </label>
      </div>

      <form className="panel stack" onSubmit={(event) => void changePassword(event)}>
        <h2>{translate("changePassword")}</h2>
        <label className="label">
          {translate("currentPassword")}
          <input className="field" type="password" data-testid="settings-current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
        </label>
        <label className="label">
          {translate("newPassword")}
          <input className="field" type="password" data-testid="settings-new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
        </label>
        <label className="label">
          {translate("repeatPassword")}
          <input className="field" type="password" data-testid="settings-repeat-password" value={repeatPassword} onChange={(event) => setRepeatPassword(event.target.value)} />
        </label>
        {passwordMessage && (
          <p className={passwordMessage.isError ? "error" : "notice"} role="alert" data-testid="settings-password-message">
            {passwordMessage.text}
          </p>
        )}
        <button type="submit" className="btn primary" data-testid="settings-change-password">
          {translate("changePassword")}
        </button>
      </form>
      {notice !== "" && (
        <p className="notice" role="status" data-testid="settings-notice">
          {notice}
        </p>
      )}
    </div>
  );
}
