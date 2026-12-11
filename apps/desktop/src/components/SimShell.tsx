import type { SimulatedAppKind } from "@saarthi/core";
import { useRef, type ReactNode } from "react";
import { NEUTRAL_SHELL_APP, SHELL_APPS, SHELL_CLOCK_TEXT, TASKBAR_PINNED, type ShellApp } from "../lib/shell-apps";
import { useT } from "../ui-strings";
import { Icon } from "./icons";
import { RukoSpotlight } from "./RukoSpotlight";

/** The taskbar along the bottom of a generic practice computer: pinned app icons, a clock and the privacy chip. */
export function ShellTaskbar({ activeApp }: { activeApp: SimulatedAppKind | null }) {
  const translate = useT();
  return (
    <div className="shell-taskbar" data-testid="shell-taskbar" role="toolbar" aria-label={translate("taskbarLabel")}>
      <ul className="shell-taskbar-apps">
        {TASKBAR_PINNED.map((kind) => {
          const app = SHELL_APPS[kind];
          const active = kind === activeApp;
          return (
            <li key={kind} className={`shell-taskbar-app${active ? " is-active" : ""}`} data-testid={`shell-taskbar-${kind}`} title={translate(app.name)} aria-hidden="true">
              <Icon name={app.icon} size={1.35} />
            </li>
          );
        })}
      </ul>
      <span className="shell-privacy-chip" data-testid="privacy-chip">
        <Icon name="shield" size={1} />
        <span>{translate("privacyChip")}</span>
      </span>
      <span className="shell-clock" aria-hidden="true">
        {SHELL_CLOCK_TEXT}
      </span>
    </div>
  );
}

interface SimShellProps {
  /** Which app is showing; null for the neutral "look and listen" screen. */
  kind: SimulatedAppKind | null;
  /** The Ruko spotlight is up. */
  ruko: boolean;
  children: ReactNode;
}

/** The three window buttons only look like buttons: the learner never operates the simulation directly. */
function WindowControls() {
  return (
    <span className="shell-window-controls" aria-hidden="true">
      <span className="shell-window-control">
        <Icon name="minimise" size={0.9} />
      </span>
      <span className="shell-window-control">
        <Icon name="maximise" size={0.8} />
      </span>
      <span className="shell-window-control is-close">
        <Icon name="close" size={0.9} />
      </span>
    </span>
  );
}

/**
 * A generic practice computer around a simulated app: wallpaper, one window with a title bar, and a taskbar.
 * It looks like a laptop without borrowing any real product's logo. The capstone's own desktop screen draws
 * the whole computer itself, so for that app the shell only adds the Ruko spotlight.
 */
export function SimShell({ kind, ruko, children }: SimShellProps) {
  const translate = useT();
  const windowBodyRef = useRef<HTMLDivElement>(null);
  const captionHostRef = useRef<HTMLDivElement>(null);
  const app: ShellApp = kind ? SHELL_APPS[kind] : NEUTRAL_SHELL_APP;
  const framed = kind !== "desktop";
  if (!framed) {
    return (
      <div className="practice-shell is-bare" data-testid="practice-shell" data-app={kind ?? "neutral"}>
        <div className="shell-caption-strip" ref={captionHostRef} />
        <div className="shell-bare-body" ref={windowBodyRef}>
          {children}
          {ruko && <RukoSpotlight containerRef={windowBodyRef} captionHostRef={captionHostRef} />}
        </div>
      </div>
    );
  }
  return (
    <div className="practice-shell" data-testid="practice-shell" data-app={kind ?? "neutral"} aria-label={translate("practiceDesktop")}>
      <div className="shell-wallpaper" aria-hidden="true" />
      <div className="shell-stage">
        <div className="shell-caption-strip" ref={captionHostRef} />
        <div className="shell-window" data-testid="shell-window">
          <div className="shell-titlebar" data-testid="shell-titlebar">
            <Icon name={app.icon} size={1} />
            <span className="shell-title" data-testid="shell-title">
              {translate(app.name)}
            </span>
            <WindowControls />
          </div>
          <div className="shell-window-body" ref={windowBodyRef}>
            {children}
            {ruko && <RukoSpotlight containerRef={windowBodyRef} captionHostRef={captionHostRef} />}
          </div>
        </div>
      </div>
      <ShellTaskbar activeApp={kind} />
    </div>
  );
}
