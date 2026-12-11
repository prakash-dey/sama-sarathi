import type { CheckContext, CheckResult, CheckSpec, Lang, OsId, ScreenRect, SystemAdapter, SystemEvent, UiTarget } from "@saarthi/core";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { COMMANDS, EVENTS } from "./bridge-names";

/** SystemAdapter backed by the Rust watcher (UI Automation, Shell, file watching on Windows 11). */
export class TauriAdapter implements SystemAdapter {
  private constructor(readonly os: OsId) {}

  /** The OS never changes while the app runs, so it is read once. */
  static async create(): Promise<TauriAdapter> {
    return new TauriAdapter(await invoke<OsId>(COMMANDS.systemOs));
  }

  evaluate(check: CheckSpec, context: CheckContext): Promise<CheckResult> {
    return invoke<CheckResult>(COMMANDS.systemEvaluate, { check, context });
  }

  locate(target: UiTarget, lang: Lang): Promise<ScreenRect | null> {
    return invoke<ScreenRect | null>(COMMANDS.systemLocate, { target, lang });
  }

  subscribe(listener: (event: SystemEvent) => void): () => void {
    let unsubscribed = false;
    let stopListening: UnlistenFn | null = null;
    void listen<SystemEvent>(EVENTS.system, (message) => listener(message.payload)).then((unlisten) => {
      // The caller may have unsubscribed before the listener finished registering.
      if (unsubscribed) unlisten();
      else stopListening = unlisten;
    });
    return () => {
      unsubscribed = true;
      stopListening?.();
      stopListening = null;
    };
  }
}
