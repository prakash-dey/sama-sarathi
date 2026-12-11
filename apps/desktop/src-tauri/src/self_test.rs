//! `saarthi-desktop --self-test`: exercises the native side without opening a window, in a
//! throw-away data directory. Run by CI (`pnpm desktop:self-test`).

use crate::app_state::{platform_key_protector, AppState};
use saarthi_contracts::{CheckContext, CheckSpec, CheckStatus, KnownFolder, Lang, LearnerStore};
use saarthi_store::removable_drive_roots;
use saarthi_system::KnownFolderPaths;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::fs;
use std::path::Path;

pub const SELF_TEST_FLAG: &str = "--self-test";
const SELF_TEST_PASSED: &str = "SELF-TEST OK";
const SELF_TEST_DIRECTORY_PREFIX: &str = "saarthi-self-test";
const SELF_TEST_APP_VERSION: &str = "0.0.0";

/// Process exit code: 0 on success, 1 on any failure.
pub fn run() -> i32 {
    let directory = std::env::temp_dir().join(format!("{SELF_TEST_DIRECTORY_PREFIX}-{}", std::process::id()));
    let outcome = run_in(&directory);
    let _ = fs::remove_dir_all(&directory);
    match outcome {
        Ok(()) => {
            println!("{SELF_TEST_PASSED}");
            0
        }
        Err(message) => {
            eprintln!("SELF-TEST FAILED: {message}");
            1
        }
    }
}

fn run_in(directory: &Path) -> Result<(), String> {
    let folders = KnownFolderPaths::from_paths(KnownFolder::ALL.map(|folder| (folder, directory.join("folders").join(format!("{folder:?}")))));
    for (_, path) in folders.iter() {
        fs::create_dir_all(path).map_err(|error| format!("create test folder: {error}"))?;
    }
    let state = AppState::open(&directory.join("data"), folders, SELF_TEST_APP_VERSION, &*platform_key_protector())
        .map_err(|error| format!("open state: {error}"))?;
    check_learner_store(&state)?;
    check_system(&state)?;
    let packs = crate::usb::list_packs(&removable_drive_roots()).map_err(|error| format!("list usb packs: {error}"))?;
    println!("usb packs found: {}", packs.len());
    state.pack_store.versions().map_err(|error| format!("pack versions: {error}"))?;
    check_speech_is_off_without_sidecars(&state)
}

/// CI has no Piper/whisper/voice pack: speech must say so instead of failing.
fn check_speech_is_off_without_sidecars(state: &AppState) -> Result<(), String> {
    let availability = state.speech.availability();
    expect(availability.tts_languages.is_empty() && !availability.stt_available, "speech reports unavailable without sidecars")?;
    expect(state.speech.listen_start(Lang::En).is_err(), "listening is refused without a speech model")
}

fn check_learner_store(state: &AppState) -> Result<(), String> {
    let profile = json!({ "id": "self-test-learner", "name": "Test" });
    state.learner_store.save_profile(&profile).map_err(|error| format!("save profile: {error}"))?;
    let profiles = state.learner_store.list_profiles().map_err(|error| format!("list profiles: {error}"))?;
    expect(profiles == vec![profile], "saved profile is listed")?;
    let record = json!({ "id": "m1", "learnerId": "self-test-learner", "at": "2026-01-01T00:00:00.000Z", "item": { "kind": "question", "text": "hello" } });
    state.learner_store.append_memory(&record).map_err(|error| format!("append memory: {error}"))?;
    let memory: Vec<Value> = state.learner_store.list_memory("self-test-learner").map_err(|error| format!("list memory: {error}"))?;
    expect(memory == vec![record], "appended memory is listed")
}

fn check_system(state: &AppState) -> Result<(), String> {
    let context = CheckContext { vars: BTreeMap::new(), step_started_at: 0, lang: Lang::En };
    let created: CheckSpec =
        serde_json::from_value(json!({ "kind": "created", "in": "documents", "itemType": "folder" })).map_err(|error| error.to_string())?;
    let created_result = state.watcher.evaluate(&created, &context);
    println!("created check: {:?}", created_result.status);
    let ask: CheckSpec = serde_json::from_value(json!({ "kind": "askLearner" })).map_err(|error| error.to_string())?;
    let ask_result = state.watcher.evaluate(&ask, &context);
    println!("askLearner check: {:?}", ask_result.status);
    expect(ask_result.status != CheckStatus::Fail, "askLearner does not fail")
}

fn expect(condition: bool, what: &str) -> Result<(), String> {
    if condition {
        Ok(())
    } else {
        Err(format!("expected: {what}"))
    }
}
