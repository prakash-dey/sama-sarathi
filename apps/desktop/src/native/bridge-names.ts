/**
 * Names shared by every class that talks to the Rust shell. They must match `build.rs`
 * (commands) and `lib.rs` / `overlay.rs` (events) in apps/desktop/src-tauri.
 */
export const COMMANDS = {
  takeWarnings: "app_take_warnings",
  systemOs: "system_os",
  systemEvaluate: "system_evaluate",
  systemLocate: "system_locate",
  storeListProfiles: "store_list_profiles",
  storeSaveProfile: "store_save_profile",
  storeDeleteProfile: "store_delete_profile",
  storeAppendMemory: "store_append_memory",
  storeListMemory: "store_list_memory",
  storeDeleteMemory: "store_delete_memory",
  storeDeleteAllMemory: "store_delete_all_memory",
  packsVersions: "packs_versions",
  packsBeginStaging: "packs_begin_staging",
  packsWriteStaged: "packs_write_staged",
  packsCommitContent: "packs_commit_content",
  packsDiscardStaging: "packs_discard_staging",
  packsRollbackContent: "packs_rollback_content",
  packsScheduleAppInstall: "packs_schedule_app_install",
  usbListPacks: "usb_list_packs",
  usbReadFile: "usb_read_file",
  pointerShow: "pointer_show",
  pointerHide: "pointer_hide",
  companionMode: "companion_mode",
  settingsGet: "settings_get",
  settingsSave: "settings_save",
  exportWriteUsb: "export_write_usb",
  contentReadActive: "content_read_active",
  devTrustedKey: "app_dev_trusted_key",
  speechStatus: "speech_status",
  speechSpeak: "speech_speak",
  speechStop: "speech_stop",
  speechListenStart: "speech_listen_start",
  speechListenStop: "speech_listen_stop",
  speechListenLevel: "speech_listen_level",
} as const;

/** The voice pack store has the same operations as the content pack store, on its own root. */
export const VOICE_PACK_COMMANDS = {
  versions: "voice_packs_versions",
  beginStaging: "voice_packs_begin_staging",
  writeStaged: "voice_packs_write_staged",
  commitContent: "voice_packs_commit_content",
  discardStaging: "voice_packs_discard_staging",
  rollbackContent: "voice_packs_rollback_content",
} as const;

/** Id of the signed pack that carries the speech models (separate from "saarthi-content"). */
export const VOICE_PACK_ID = "saarthi-voice";

export const EVENTS = {
  system: "system-event",
  appWarning: "app-warning",
  pointerTarget: "pointer-target",
} as const;

/** Header carrying the percent-encoded pack-relative path of `packs_write_staged` (bytes are the raw body). */
export const RELATIVE_PATH_HEADER = "x-saarthi-relative-path";

/** Codes of startup problems the shell reports; the wording is in ui-strings.ts. */
export type AppWarningCode = "learner-store-unreadable" | "content-pack-invalid";
