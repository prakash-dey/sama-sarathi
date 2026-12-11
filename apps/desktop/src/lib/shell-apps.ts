import type { SimulatedAppKind } from "@saarthi/core";
import type { IconName } from "../components/icons";
import type { UiKey } from "../ui-strings";

export interface ShellApp {
  icon: IconName;
  /** UI string key for the app's name (title bar and tooltips). */
  name: UiKey;
}

/** What the practice desktop shows for each simulated app: its icon in the title bar and the taskbar, and its name. */
export const SHELL_APPS: Record<SimulatedAppKind, ShellApp> = {
  chat: { icon: "chat", name: "appChat" },
  mail: { icon: "mail", name: "appMail" },
  browser: { icon: "browser", name: "appBrowser" },
  upi: { icon: "card", name: "appPay" },
  "ai-chat": { icon: "assistant", name: "appAiChat" },
  "file-manager": { icon: "folderOpen", name: "appFiles" },
  desktop: { icon: "desktop", name: "appDesktop" },
};

/** Shown when a story step has no screen yet. */
export const NEUTRAL_SHELL_APP: ShellApp = { icon: "desktop", name: "practiceDesktop" };

/** Apps pinned to the taskbar, in order (the desktop itself is not an app you pin). */
export const TASKBAR_PINNED: readonly SimulatedAppKind[] = ["browser", "file-manager", "mail", "chat", "upi", "ai-chat"];

/** The taskbar clock: a fixed time so practice stories look the same every day. */
export const SHELL_CLOCK_TEXT = "10:30";

/** Marks the element a Ruko spotlight rings. Sim apps put it on the one thing the screen is about. */
export const RUKO_TARGET_ATTRIBUTE = "data-ruko-target";
/** Spread onto the one element a screen's Ruko spotlight should ring. */
export const RUKO_TARGET_PROPS = { [RUKO_TARGET_ATTRIBUTE]: "true" } as const;
