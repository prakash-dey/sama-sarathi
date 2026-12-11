//! IPC commands. Each is a thin wrapper over `AppState`; all return `Result<_, String>` with short
//! messages (see `errors`). Command names are listed in `build.rs` and granted in `capabilities/`.

use crate::app_state::{AppState, AppWarning};
use crate::errors::{store_message, task_message};
use crate::overlay::{self, CompanionMemory};
use crate::{dev_keys, usb};
use saarthi_contracts::{
    CheckContext, CheckResult, CheckSpec, InstalledVersions, Lang, LearnerStore, OsId, PackManifest, ScreenRect, UiTarget,
};
use saarthi_store::export::write_export;
use saarthi_store::{removable_drive_roots, ActiveContent, ACTIVE_CONTENT_MAX_TOTAL_BYTES};
use serde_json::Value;
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Manager, State};

/// Header carrying the percent-encoded pack-relative path of `packs_write_staged`
/// (the file bytes travel as the raw request body, so they are never JSON-encoded).
pub const RELATIVE_PATH_HEADER: &str = "x-saarthi-relative-path";

#[tauri::command]
pub async fn app_take_warnings(state: State<'_, AppState>) -> Result<Vec<AppWarning>, String> {
    Ok(state.take_warnings())
}

// --- System ----------------------------------------------------------------------------------

#[tauri::command]
pub async fn system_os(state: State<'_, AppState>) -> Result<OsId, String> {
    Ok(state.watcher.os())
}

/// UI Automation / COM calls can be slow, so they never run on the async executor threads.
#[tauri::command]
pub async fn system_evaluate(app: AppHandle, check: CheckSpec, context: CheckContext) -> Result<CheckResult, String> {
    tauri::async_runtime::spawn_blocking(move || app.state::<AppState>().watcher.evaluate(&check, &context))
        .await
        .map_err(|error| task_message("check", error))
}

#[tauri::command]
pub async fn system_locate(app: AppHandle, target: UiTarget, lang: Lang) -> Result<Option<ScreenRect>, String> {
    tauri::async_runtime::spawn_blocking(move || app.state::<AppState>().watcher.locate(&target, lang))
        .await
        .map_err(|error| task_message("locate", error))
}

// --- Learner store ---------------------------------------------------------------------------

#[tauri::command]
pub async fn store_list_profiles(state: State<'_, AppState>) -> Result<Vec<Value>, String> {
    state.learner_store.list_profiles().map_err(store_message)
}

#[tauri::command]
pub async fn store_save_profile(state: State<'_, AppState>, profile: Value) -> Result<(), String> {
    state.learner_store.save_profile(&profile).map_err(store_message)
}

#[tauri::command]
pub async fn store_delete_profile(state: State<'_, AppState>, learner_id: String) -> Result<(), String> {
    state.learner_store.delete_profile(&learner_id).map_err(store_message)
}

#[tauri::command]
pub async fn store_append_memory(state: State<'_, AppState>, record: Value) -> Result<(), String> {
    state.learner_store.append_memory(&record).map_err(store_message)
}

#[tauri::command]
pub async fn store_list_memory(state: State<'_, AppState>, learner_id: String) -> Result<Vec<Value>, String> {
    state.learner_store.list_memory(&learner_id).map_err(store_message)
}

#[tauri::command]
pub async fn store_delete_memory(state: State<'_, AppState>, learner_id: String, record_id: String) -> Result<(), String> {
    state.learner_store.delete_memory(&learner_id, &record_id).map_err(store_message)
}

#[tauri::command]
pub async fn store_delete_all_memory(state: State<'_, AppState>, learner_id: String) -> Result<(), String> {
    state.learner_store.delete_all_memory(&learner_id).map_err(store_message)
}

// --- Packs -----------------------------------------------------------------------------------

#[tauri::command]
pub async fn packs_versions(state: State<'_, AppState>) -> Result<InstalledVersions, String> {
    state.pack_store.versions().map_err(store_message)
}

#[tauri::command]
pub async fn packs_begin_staging(state: State<'_, AppState>, manifest: PackManifest) -> Result<(), String> {
    state.pack_store.begin_staging(&manifest).map_err(store_message)
}

/// Raw body = file bytes; the relative path is in the `RELATIVE_PATH_HEADER` header.
#[tauri::command]
pub async fn packs_write_staged(state: State<'_, AppState>, request: Request<'_>) -> Result<(), String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("invalid request".to_string());
    };
    let encoded_path = request.headers().get(RELATIVE_PATH_HEADER).and_then(|value| value.to_str().ok()).ok_or("invalid request")?;
    let relative_path = percent_encoding::percent_decode_str(encoded_path).decode_utf8().map_err(|_| "invalid request")?;
    state.pack_store.write_staged(&relative_path, bytes).map_err(store_message)
}

#[tauri::command]
pub async fn packs_commit_content(state: State<'_, AppState>) -> Result<(), String> {
    state.pack_store.commit_content().map_err(store_message)
}

#[tauri::command]
pub async fn packs_discard_staging(state: State<'_, AppState>) -> Result<(), String> {
    state.pack_store.discard_staging().map_err(store_message)
}

#[tauri::command]
pub async fn packs_rollback_content(state: State<'_, AppState>) -> Result<(), String> {
    state.pack_store.rollback_content().map_err(store_message)
}

#[tauri::command]
pub async fn packs_schedule_app_install(state: State<'_, AppState>, manifest: PackManifest) -> Result<(), String> {
    state.pack_store.schedule_app_install(&manifest).map_err(store_message)
}

// --- USB -------------------------------------------------------------------------------------

#[tauri::command]
pub async fn usb_list_packs() -> Result<Vec<String>, String> {
    usb::list_packs(&removable_drive_roots()).map_err(store_message)
}

#[tauri::command]
pub async fn usb_read_file(pack_ref: String, relative_path: String) -> Result<Response, String> {
    usb::read_file(&removable_drive_roots(), &pack_ref, &relative_path).map(Response::new).map_err(store_message)
}

// --- Facilitator: settings, export, runtime content, dev key --------------------------------------

#[tauri::command]
pub async fn settings_get(state: State<'_, AppState>, key: String) -> Result<Option<Value>, String> {
    state.learner_store.get_setting(&key).map_err(store_message)
}

#[tauri::command]
pub async fn settings_save(state: State<'_, AppState>, key: String, value: Value) -> Result<(), String> {
    state.learner_store.save_setting(&key, &value).map_err(store_message)
}

/// Returns the index of the drive written to, or None if no USB drive is connected. No path leaves Rust.
#[tauri::command]
pub async fn export_write_usb(file_name: String, json: String) -> Result<Option<usize>, String> {
    write_export(&removable_drive_roots(), &file_name, &json).map_err(store_message)
}

/// The installed content pack's JSON files, or None while only the bundled content is in use.
#[tauri::command]
pub async fn content_read_active(state: State<'_, AppState>) -> Result<Option<ActiveContent>, String> {
    state.pack_store.read_active_content(ACTIVE_CONTENT_MAX_TOTAL_BYTES).map_err(store_message)
}

/// Debug builds only: the development update-signing public key (base64), if the file exists.
#[tauri::command]
pub async fn app_dev_trusted_key() -> Result<Option<String>, String> {
    Ok(dev_keys::read_dev_public_key())
}

// --- Windows: pointer overlay and companion mode -----------------------------------------------

#[tauri::command]
pub async fn pointer_show(app: AppHandle, rect: ScreenRect) -> Result<(), String> {
    overlay::show_pointer(&app, rect)
}

#[tauri::command]
pub async fn pointer_hide(app: AppHandle) -> Result<(), String> {
    overlay::hide_pointer(&app)
}

#[tauri::command]
pub async fn companion_mode(app: AppHandle, memory: State<'_, CompanionMemory>, enabled: bool) -> Result<(), String> {
    overlay::set_companion_mode(&app, &memory, enabled)
}
