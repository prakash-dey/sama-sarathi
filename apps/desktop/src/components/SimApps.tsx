import type { SimulatedAppKind } from "@saarthi/core";
import type { ComponentType } from "react";
import { readText, type ScreenProps } from "../lib/screen-props";
import { useT } from "../ui-strings";
import { AiChatApp } from "./sim/AiChatApp";
import { BrowserApp } from "./sim/BrowserApp";
import { ChatApp } from "./sim/ChatApp";
import { DesktopApp } from "./sim/DesktopApp";
import { FileManagerApp } from "./sim/FileManagerApp";
import { MailApp } from "./sim/MailApp";
import type { SimAppProps } from "./sim/shared";
import { UpiApp } from "./sim/UpiApp";

/** One renderer per app shape in docs/SCREENS.md. */
const RENDERERS: Record<SimulatedAppKind, ComponentType<SimAppProps>> = {
  chat: ChatApp,
  mail: MailApp,
  browser: BrowserApp,
  upi: UpiApp,
  "ai-chat": AiChatApp,
  "file-manager": FileManagerApp,
  desktop: DesktopApp,
};

function isSimulatedApp(value: string): value is SimulatedAppKind {
  return Object.prototype.hasOwnProperty.call(RENDERERS, value);
}

function NeutralCard() {
  const translate = useT();
  return (
    <div className="sim neutral" data-testid="sim-neutral">
      <span className="neutral-icon" aria-hidden="true">
        🖥️
      </span>
      <p>{translate("neutralApp")}</p>
    </div>
  );
}

/**
 * Renders the simulated app for a scenario node. The capstone may override the scenario's app per node
 * with `screen.app`. No screen: a neutral card.
 */
export function SimApp({ app, screen }: { app: SimulatedAppKind; screen: ScreenProps | undefined }) {
  if (!screen) return <NeutralCard />;
  const override = readText(screen["app"]);
  const kind = isSimulatedApp(override) ? override : app;
  const Renderer = RENDERERS[kind];
  return <Renderer screen={screen} />;
}
