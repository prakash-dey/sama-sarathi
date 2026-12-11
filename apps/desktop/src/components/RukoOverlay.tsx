import { useT } from "../ui-strings";

/** The full-screen "Ruko!" interruption (F8) shown before a risky choice. */
export function RukoOverlay() {
  const translate = useT();
  return (
    <div className="ruko-overlay" data-testid="ruko-overlay" role="alert">
      <div className="ruko-hand" aria-hidden="true">
        ✋
      </div>
      <div className="ruko-text">{translate("ruko")}</div>
    </div>
  );
}
