import type { CentreSettings } from "@saarthi/core";
import { useState, type FormEvent } from "react";
import { useApp } from "../app-context";
import { useFT } from "./facilitator-strings";
import { verifyPassword } from "./password";

/** Asks for the facilitator password; calls `onUnlocked` when it is right. */
export function PasswordPrompt({ settings, onUnlocked }: { settings: CentreSettings; onUnlocked: () => void }) {
  const app = useApp();
  const translate = useFT();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setChecking(true);
    try {
      if (await verifyPassword(password, settings.facilitatorPasswordHash)) onUnlocked();
      else setError(translate("wrongPassword"));
    } catch {
      setError(translate("passwordUnavailable"));
    } finally {
      setChecking(false);
    }
  };

  return (
    <section className="screen narrow" data-testid="screen-facilitator-login">
      <h1>{translate("facilitatorTitle")}</h1>
      <form className="stack" onSubmit={(event) => void submit(event)}>
        <label className="label">
          {translate("password")}
          <input className="field" type="password" autoFocus data-testid="facilitator-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        {error !== "" && (
          <p className="error" role="alert" data-testid="facilitator-login-error">
            {error}
          </p>
        )}
        <div className="row">
          <button type="submit" className="btn primary big" data-testid="facilitator-login" disabled={checking || password === ""}>
            {translate("enter")}
          </button>
          <button type="button" className="btn big" onClick={() => app.navigate({ name: "welcome" })}>
            {translate("back")}
          </button>
        </div>
      </form>
    </section>
  );
}
