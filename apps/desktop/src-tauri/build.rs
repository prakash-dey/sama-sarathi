use tauri_build::{AppManifest, Attributes};

/// Every command the webview may call. Listing them here makes Tauri require a permission
/// (`allow-<command>`) in a capability file before a window can invoke one: nothing is implicit.
const APP_COMMANDS: &[&str] = &[
    "app_take_warnings",
    "system_os",
    "system_evaluate",
    "system_locate",
    "store_list_profiles",
    "store_save_profile",
    "store_delete_profile",
    "store_append_memory",
    "store_list_memory",
    "store_delete_memory",
    "store_delete_all_memory",
    "packs_versions",
    "packs_begin_staging",
    "packs_write_staged",
    "packs_commit_content",
    "packs_discard_staging",
    "packs_rollback_content",
    "packs_schedule_app_install",
    "usb_list_packs",
    "usb_read_file",
    "pointer_show",
    "pointer_hide",
    "companion_mode",
    "settings_get",
    "settings_save",
    "export_write_usb",
    "content_read_active",
    "app_dev_trusted_key",
    "speech_status",
    "speech_speak",
    "speech_stop",
    "speech_listen_start",
    "speech_listen_stop",
    "speech_listen_level",
    "voice_packs_versions",
    "voice_packs_begin_staging",
    "voice_packs_write_staged",
    "voice_packs_commit_content",
    "voice_packs_discard_staging",
    "voice_packs_rollback_content",
];

fn main() {
    tauri_build::try_build(Attributes::new().app_manifest(AppManifest::new().commands(APP_COMMANDS)))
        .expect("failed to run tauri-build");
}
