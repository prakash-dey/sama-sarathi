import { useEffect } from "react";
import { useApp } from "../app-context";

/**
 * Applies the centre's default language at start-up and, in the desktop app, sends a brand-new
 * install to the facilitator set-up. The browser build (practice only, used for development and
 * tests) skips the forced set-up; the "Teacher" button still offers it.
 */
export function FirstLaunchGate() {
  const { runtime, navigate, setGuestLang } = useApp();
  useEffect(() => {
    let cancelled = false;
    void runtime.settings
      .getCentreSettings()
      .then((settings) => {
        if (cancelled) return;
        if (settings) setGuestLang(settings.defaultLang);
        else if (runtime.guidesRealDesktop) navigate({ name: "setup" });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [runtime, navigate, setGuestLang]);
  return null;
}
