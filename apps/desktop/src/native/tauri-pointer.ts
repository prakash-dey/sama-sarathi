import type { ScreenRect } from "@saarthi/core";
import { invoke } from "@tauri-apps/api/core";
import { COMMANDS } from "./bridge-names";
import type { CompanionWindow, PointerPresenter } from "./ports";

function sameRect(first: ScreenRect | null, second: ScreenRect | null): boolean {
  if (first === null || second === null) return first === second;
  return first.x === second.x && first.y === second.y && first.width === second.width && first.height === second.height;
}

/** Draws the ring in the click-through overlay window above every other app. */
export class TauriPointer implements PointerPresenter {
  private shown: ScreenRect | null = null;

  async point(rect: ScreenRect | null): Promise<void> {
    // The task screen re-locates several times a second; only talk to the shell on change.
    if (sameRect(this.shown, rect)) return;
    this.shown = rect;
    if (rect) await invoke<void>(COMMANDS.pointerShow, { rect });
    else await invoke<void>(COMMANDS.pointerHide);
  }
}

/** Compact always-on-top panel so the learner can use other apps while being guided. */
export class TauriCompanion implements CompanionWindow {
  enter(): Promise<void> {
    return invoke<void>(COMMANDS.companionMode, { enabled: true });
  }

  leave(): Promise<void> {
    return invoke<void>(COMMANDS.companionMode, { enabled: false });
  }
}
