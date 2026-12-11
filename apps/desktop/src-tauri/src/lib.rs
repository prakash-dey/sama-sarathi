//! Saarthi desktop shell (Tauri 2). The webview gets only the commands listed in `build.rs`
//! and granted in `capabilities/`; no network, shell or file-system plugin is installed.

mod app_state;
mod commands;
mod dev_keys;
mod errors;
mod overlay;
mod self_test;
mod speech_commands;
mod usb;

use app_state::{platform_key_protector, AppState};
use saarthi_contracts::SYSTEM_EVENT_NAME;
use saarthi_system::KnownFolderPaths;
use tauri::{Emitter, Manager};

/// Event telling the UI about a startup problem (also available via `app_take_warnings`).
const APP_WARNING_EVENT: &str = "app-warning";
const DEFAULT_LOG_FILTER: &str = "warn";

pub fn run() {
    if std::env::args().any(|argument| argument == self_test::SELF_TEST_FLAG) {
        std::process::exit(self_test::run());
    }
    env_logger::Builder::from_env(env_logger::Env::default().default_filter_or(DEFAULT_LOG_FILTER)).init();
    tauri::Builder::default()
        .setup(|app| {
            let data_directory = app.path().app_data_dir()?;
            let version = app.package_info().version.to_string();
            let state = AppState::open(&data_directory, KnownFolderPaths::from_system(), &version, &*platform_key_protector())?;
            forward_system_events(app.handle(), &state);
            for warning in state.peek_warnings() {
                app.emit(APP_WARNING_EVENT, warning)?;
            }
            app.manage(state);
            app.manage(overlay::CompanionMemory::default());
            overlay::create_pointer_window(app.handle())?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::app_take_warnings,
            commands::system_os,
            commands::system_evaluate,
            commands::system_locate,
            commands::store_list_profiles,
            commands::store_save_profile,
            commands::store_delete_profile,
            commands::store_append_memory,
            commands::store_list_memory,
            commands::store_delete_memory,
            commands::store_delete_all_memory,
            commands::packs_versions,
            commands::packs_begin_staging,
            commands::packs_write_staged,
            commands::packs_commit_content,
            commands::packs_discard_staging,
            commands::packs_rollback_content,
            commands::packs_schedule_app_install,
            commands::usb_list_packs,
            commands::usb_read_file,
            commands::pointer_show,
            commands::pointer_hide,
            commands::companion_mode,
            commands::settings_get,
            commands::settings_save,
            commands::export_write_usb,
            commands::content_read_active,
            commands::app_dev_trusted_key,
            speech_commands::speech_status,
            speech_commands::speech_speak,
            speech_commands::speech_stop,
            speech_commands::speech_listen_start,
            speech_commands::speech_listen_stop,
            speech_commands::speech_listen_level,
            speech_commands::voice_packs_versions,
            speech_commands::voice_packs_begin_staging,
            speech_commands::voice_packs_write_staged,
            speech_commands::voice_packs_commit_content,
            speech_commands::voice_packs_discard_staging,
            speech_commands::voice_packs_rollback_content,
        ])
        .run(tauri::generate_context!())
        .expect("error while running the Saarthi desktop shell");
}

/// A background thread turns the watcher's channel into Tauri events for the webview.
fn forward_system_events(app: &tauri::AppHandle, state: &AppState) {
    let (sender, receiver) = std::sync::mpsc::channel();
    state.watcher.subscribe(sender);
    let handle = app.clone();
    std::thread::spawn(move || {
        for event in receiver {
            if let Err(error) = handle.emit(SYSTEM_EVENT_NAME, event) {
                log::warn!("could not forward system event: {error}");
            }
        }
    });
}
