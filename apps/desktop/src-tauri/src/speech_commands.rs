//! IPC commands for local speech and the voice pack store. Names are listed in `build.rs` and
//! granted in `capabilities/`. Messages are short and fixed (see `errors`); details go to the log.

use crate::app_state::AppState;
use crate::commands::RELATIVE_PATH_HEADER;
use crate::errors::{store_message, task_message};
use saarthi_contracts::{InstalledVersions, Lang};
use saarthi_speech::{Availability, SpeechError, Transcript};
use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, Manager, State};

/// What the webview is told when a speech feature cannot run; it then falls back or stays silent.
const UNAVAILABLE_MESSAGE: &str = "speech unavailable";

fn speech_message(operation: &str, error: SpeechError) -> String {
    match error {
        SpeechError::Unavailable(_) => {
            log::info!("{operation}: {error}");
            UNAVAILABLE_MESSAGE.to_string()
        }
        other => task_message(operation, other),
    }
}

// --- Speech ------------------------------------------------------------------------------------

#[tauri::command]
pub async fn speech_status(state: State<'_, AppState>) -> Result<Availability, String> {
    Ok(state.speech.availability())
}

/// Resolves when the line has been spoken (or replaced by a newer one). Synthesis and playback
/// block, so they run off the async executor.
#[tauri::command]
pub async fn speech_speak(app: AppHandle, text: String, lang: Lang, rate: f32, clip_id: Option<String>) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || app.state::<AppState>().speech.speak(&text, lang, rate, clip_id.as_deref()))
        .await
        .map_err(|error| task_message("speak", error))?
        .map_err(|error| speech_message("speak", error))
}

#[tauri::command]
pub async fn speech_stop(state: State<'_, AppState>) -> Result<(), String> {
    state.speech.stop();
    Ok(())
}

#[tauri::command]
pub async fn speech_listen_start(app: AppHandle, lang: Lang) -> Result<(), String> {
    // Opening the microphone can take a moment on Windows.
    tauri::async_runtime::spawn_blocking(move || app.state::<AppState>().speech.listen_start(lang))
        .await
        .map_err(|error| task_message("listen", error))?
        .map_err(|error| speech_message("listen", error))
}

/// Transcribes on a blocking thread; the recording is gone from disk and memory when this returns.
#[tauri::command]
pub async fn speech_listen_stop(app: AppHandle) -> Result<Option<Transcript>, String> {
    tauri::async_runtime::spawn_blocking(move || app.state::<AppState>().speech.listen_stop())
        .await
        .map_err(|error| task_message("transcribe", error))?
        .map_err(|error| speech_message("transcribe", error))
}

#[tauri::command]
pub async fn speech_listen_level(state: State<'_, AppState>) -> Result<f32, String> {
    Ok(state.speech.listen_level())
}

// --- Voice pack store (same operations as `packs_*`, separate root, no app installs) ------------

#[tauri::command]
pub async fn voice_packs_versions(state: State<'_, AppState>) -> Result<InstalledVersions, String> {
    state.voice_pack_store.versions().map_err(store_message)
}

#[tauri::command]
pub async fn voice_packs_begin_staging(state: State<'_, AppState>, manifest: saarthi_contracts::PackManifest) -> Result<(), String> {
    state.voice_pack_store.begin_staging(&manifest).map_err(store_message)
}

/// Raw body = file bytes; the relative path is in the `RELATIVE_PATH_HEADER` header.
#[tauri::command]
pub async fn voice_packs_write_staged(state: State<'_, AppState>, request: Request<'_>) -> Result<(), String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("invalid request".to_string());
    };
    let encoded_path = request.headers().get(RELATIVE_PATH_HEADER).and_then(|value| value.to_str().ok()).ok_or("invalid request")?;
    let relative_path = percent_encoding::percent_decode_str(encoded_path).decode_utf8().map_err(|_| "invalid request")?;
    state.voice_pack_store.write_staged(&relative_path, bytes).map_err(store_message)
}

#[tauri::command]
pub async fn voice_packs_commit_content(state: State<'_, AppState>) -> Result<(), String> {
    state.voice_pack_store.commit_content().map_err(store_message)
}

#[tauri::command]
pub async fn voice_packs_discard_staging(state: State<'_, AppState>) -> Result<(), String> {
    state.voice_pack_store.discard_staging().map_err(store_message)
}

#[tauri::command]
pub async fn voice_packs_rollback_content(state: State<'_, AppState>) -> Result<(), String> {
    state.voice_pack_store.rollback_content().map_err(store_message)
}
