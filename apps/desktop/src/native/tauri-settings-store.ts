import type { CentreSettings, SettingsStore } from "@saarthi/core";
import { invoke } from "@tauri-apps/api/core";
import { CENTRE_SETTINGS_NATIVE_KEY } from "../config";
import { isCentreSettings } from "../facilitator/centre-settings";
import { COMMANDS } from "./bridge-names";

/** SettingsStore over the encrypted settings table in the Rust shell. */
export class TauriSettingsStore implements SettingsStore {
  async getCentreSettings(): Promise<CentreSettings | null> {
    const stored = await invoke<unknown>(COMMANDS.settingsGet, { key: CENTRE_SETTINGS_NATIVE_KEY });
    return isCentreSettings(stored) ? stored : null;
  }

  saveCentreSettings(settings: CentreSettings): Promise<void> {
    return invoke<void>(COMMANDS.settingsSave, { key: CENTRE_SETTINGS_NATIVE_KEY, value: settings });
  }
}
