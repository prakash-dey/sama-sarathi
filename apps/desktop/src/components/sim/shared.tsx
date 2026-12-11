import type { ReactNode } from "react";
import { useApp } from "../../app-context";
import { readLocalized, type ScreenProps } from "../../lib/screen-props";

/** Reads a learner-facing screen field (string or { en, hi }) in the learner's language. */
export function useScreenText(): (value: unknown) => string {
  const { lang } = useApp();
  return (value) => readLocalized(value, lang);
}

export interface SimAppProps {
  screen: ScreenProps;
}

/** A button on a simulated screen. Inert on purpose: the learner chooses with Saarthi's own buttons. */
export function FakeButton({ children, tone = "plain", testId }: { children: ReactNode; tone?: "plain" | "primary" | "danger"; testId?: string }) {
  return (
    <span className={`fake-btn ${tone}`} data-testid={testId}>
      {children}
    </span>
  );
}
