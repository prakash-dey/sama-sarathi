//! Everything the shell owns for its whole lifetime: the encrypted learner store, the pack store
//! and the system watcher. Built the same way by the real app and by `--self-test`.

use saarthi_contracts::{StoreError, SystemWatcher};
use saarthi_speech::SpeechService;
use saarthi_store::{load_or_create_data_key, FsPackStore, KeyProtector, SqliteLearnerStore};
use saarthi_system::{create_watcher, KnownFolderPaths};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

pub const LEARNER_DATABASE_FILE: &str = "learner.db";
pub const LEARNER_KEY_FILE: &str = "learner.key";
pub const PACKS_DIRECTORY: &str = "packs";
/// Voice models (Piper, whisper) install here as a separate pack store: they are far bigger than
/// content and update on their own schedule ("saarthi-voice").
pub const VOICE_PACKS_DIRECTORY: &str = "voice-packs";
/// Private scratch folder for the one temporary WAV whisper reads (deleted after every use).
pub const SPEECH_SCRATCH_DIRECTORY: &str = "speech-tmp";
/// Names of the sidecar executables bundled next to the app (Tauri `externalBin`, see docs/SPEECH.md).
const PIPER_SIDECAR: &str = "piper";
const WHISPER_SIDECAR: &str = "whisper-cli";
/// Development/benchmark overrides for where the sidecars are.
const PIPER_PATH_VARIABLE: &str = "SAARTHI_PIPER";
const WHISPER_PATH_VARIABLE: &str = "SAARTHI_WHISPER";
/// Appended (with a timestamp) to files that could not be used, so they are kept, never overwritten.
pub const UNREADABLE_SUFFIX: &str = "unreadable";
/// SQLite side files that must travel with the database when it is moved aside.
const DATABASE_SIDE_FILE_SUFFIXES: [&str; 2] = ["-wal", "-shm"];

/// A problem the learner or facilitator should be told about. The text lives in the UI
/// (`ui-strings.ts`), keyed by this code, so the Rust side carries no learner-facing wording.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
pub enum AppWarning {
    #[serde(rename = "learner-store-unreadable")]
    LearnerStoreUnreadable,
}

pub struct AppState {
    pub watcher: Box<dyn SystemWatcher>,
    pub learner_store: SqliteLearnerStore,
    pub pack_store: Arc<FsPackStore>,
    pub voice_pack_store: Arc<FsPackStore>,
    pub speech: SpeechService,
    /// Warnings raised during startup, handed to the UI once (it may not be listening yet).
    pending_warnings: Mutex<Vec<AppWarning>>,
}

#[cfg(windows)]
pub fn platform_key_protector() -> Box<dyn KeyProtector> {
    Box::new(saarthi_store::DpapiKeyProtector)
}

/// Development only: the data key sits in a 0600 file. Shipped builds are Windows (DPAPI).
#[cfg(not(windows))]
pub fn platform_key_protector() -> Box<dyn KeyProtector> {
    Box::new(saarthi_store::PlainFileKeyProtector)
}

impl AppState {
    pub fn open(
        data_directory: &Path,
        folders: KnownFolderPaths,
        app_version: &str,
        protector: &dyn KeyProtector,
    ) -> Result<Self, StoreError> {
        fs::create_dir_all(data_directory).map_err(|error| StoreError::Storage(error.to_string()))?;
        let (learner_store, warning) = open_learner_store(data_directory, protector)?;
        let pack_store = Arc::new(FsPackStore::open(&data_directory.join(PACKS_DIRECTORY), app_version)?);
        let voice_pack_store = Arc::new(FsPackStore::open(&data_directory.join(VOICE_PACKS_DIRECTORY), app_version)?);
        let speech = open_speech(data_directory, &pack_store, &voice_pack_store);
        Ok(Self {
            watcher: create_watcher(folders),
            learner_store,
            pack_store,
            voice_pack_store,
            speech,
            pending_warnings: Mutex::new(warning.into_iter().collect()),
        })
    }

    /// Startup warnings still waiting to be taken (for the "app-warning" event emitted at startup).
    pub fn peek_warnings(&self) -> Vec<AppWarning> {
        self.pending_warnings.lock().map(|warnings| warnings.clone()).unwrap_or_default()
    }

    /// Warnings not yet delivered; each is returned once.
    pub fn take_warnings(&self) -> Vec<AppWarning> {
        self.pending_warnings.lock().map(|mut warnings| std::mem::take(&mut *warnings)).unwrap_or_default()
    }
}

/// Speech never fails to start: a missing sidecar or voice pack only turns the feature off.
fn open_speech(data_directory: &Path, pack_store: &Arc<FsPackStore>, voice_pack_store: &Arc<FsPackStore>) -> SpeechService {
    let voice_packs = Arc::clone(voice_pack_store);
    let content_packs = Arc::clone(pack_store);
    SpeechService::new(
        sidecar_path(PIPER_SIDECAR, PIPER_PATH_VARIABLE),
        sidecar_path(WHISPER_SIDECAR, WHISPER_PATH_VARIABLE),
        data_directory.join(SPEECH_SCRATCH_DIRECTORY),
        Arc::new(move || voice_packs.active_content_dir().ok().flatten()),
        Arc::new(move || content_packs.active_content_dir().ok().flatten()),
    )
}

/// Tauri copies `externalBin` sidecars next to the app executable without the target-triple suffix.
fn sidecar_path(name: &str, override_variable: &str) -> PathBuf {
    if let Some(path) = std::env::var_os(override_variable) {
        return PathBuf::from(path);
    }
    let directory = std::env::current_exe().ok().and_then(|exe| exe.parent().map(Path::to_path_buf)).unwrap_or_default();
    directory.join(format!("{name}{}", std::env::consts::EXE_SUFFIX))
}

/// Open the learner store. SAFETY: an existing database whose key is missing or cannot be
/// unprotected (Windows profile reset, disk moved) is never paired with a new key: the old data is
/// kept aside, untouched, and a warning is returned so the facilitator can be told.
fn open_learner_store(
    data_directory: &Path,
    protector: &dyn KeyProtector,
) -> Result<(SqliteLearnerStore, Option<AppWarning>), StoreError> {
    let database_path = data_directory.join(LEARNER_DATABASE_FILE);
    let key_path = data_directory.join(LEARNER_KEY_FILE);
    let database_existed = database_path.exists();
    let key_problem = if database_existed && !key_path.exists() {
        Some("learner key file is missing".to_string())
    } else {
        None
    };
    let opened = match key_problem {
        Some(problem) => Err(StoreError::Crypto(problem)),
        None => load_or_create_data_key(&key_path, protector).and_then(|key| SqliteLearnerStore::open(&database_path, key)),
    };
    match opened {
        Ok(store) => Ok((store, None)),
        Err(error) if database_existed => {
            log::error!("learner store unreadable, keeping old data aside: {error}");
            let stamp = unix_seconds();
            move_aside(&database_path, stamp)?;
            for suffix in DATABASE_SIDE_FILE_SUFFIXES {
                move_aside(&side_file(&database_path, suffix), stamp)?;
            }
            move_aside(&key_path, stamp)?;
            let key = load_or_create_data_key(&key_path, protector)?;
            Ok((SqliteLearnerStore::open(&database_path, key)?, Some(AppWarning::LearnerStoreUnreadable)))
        }
        Err(error) => Err(error),
    }
}

fn side_file(database_path: &Path, suffix: &str) -> PathBuf {
    let mut name = database_path.as_os_str().to_owned();
    name.push(suffix);
    PathBuf::from(name)
}

fn unix_seconds() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|elapsed| elapsed.as_secs()).unwrap_or_default()
}

/// Rename `path` to `<path>.unreadable-<stamp>`; refuses to replace anything and ignores a missing file.
fn move_aside(path: &Path, stamp: u64) -> Result<(), StoreError> {
    if !path.exists() {
        return Ok(());
    }
    let mut target_name = path.as_os_str().to_owned();
    target_name.push(format!(".{UNREADABLE_SUFFIX}-{stamp}"));
    let target = PathBuf::from(target_name);
    if target.exists() {
        return Err(StoreError::Storage("an unreadable copy already exists".to_string()));
    }
    fs::rename(path, &target).map_err(|error| StoreError::Storage(error.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use saarthi_contracts::LearnerStore;
    use saarthi_store::PlainFileKeyProtector;
    use serde_json::json;

    fn open_state(directory: &Path) -> AppState {
        AppState::open(directory, KnownFolderPaths::default(), "0.1.0", &PlainFileKeyProtector).expect("open")
    }

    fn profile() -> serde_json::Value {
        json!({ "id": "learner-1", "name": "Asha" })
    }

    fn files_with_prefix(directory: &Path, prefix: &str) -> Vec<String> {
        fs::read_dir(directory)
            .expect("read dir")
            .filter_map(|entry| entry.ok()?.file_name().into_string().ok())
            .filter(|name| name.starts_with(prefix))
            .collect()
    }

    #[test]
    fn a_fresh_install_has_no_warning_and_data_survives_a_restart() {
        let directory = tempfile::tempdir().expect("tempdir");
        let first = open_state(directory.path());
        first.learner_store.save_profile(&profile()).expect("save");
        assert!(first.take_warnings().is_empty());
        drop(first);
        let second = open_state(directory.path());
        assert_eq!(second.learner_store.list_profiles().expect("list"), vec![profile()]);
        assert!(second.take_warnings().is_empty());
    }

    #[test]
    fn a_missing_key_moves_the_database_aside_and_warns_instead_of_creating_a_new_key_over_it() {
        let directory = tempfile::tempdir().expect("tempdir");
        drop(open_state(directory.path()).learner_store.save_profile(&profile()));
        fs::remove_file(directory.path().join(LEARNER_KEY_FILE)).expect("remove key");
        let state = open_state(directory.path());
        assert_eq!(state.take_warnings(), vec![AppWarning::LearnerStoreUnreadable]);
        assert!(state.take_warnings().is_empty(), "each warning is delivered once");
        assert!(state.learner_store.list_profiles().expect("list").is_empty());
        let kept = files_with_prefix(directory.path(), &format!("{LEARNER_DATABASE_FILE}.{UNREADABLE_SUFFIX}"));
        assert_eq!(kept.len(), 1, "old database kept aside");
    }

    /// Fails to unprotect, like DPAPI after a Windows profile reset.
    struct BrokenProtector;
    impl KeyProtector for BrokenProtector {
        fn protect(&self, key: &[u8]) -> Result<Vec<u8>, StoreError> {
            Ok(key.to_vec())
        }
        fn unprotect(&self, _sealed: &[u8]) -> Result<Vec<u8>, StoreError> {
            Err(StoreError::Crypto("cannot unprotect".to_string()))
        }
    }

    #[test]
    fn a_key_that_cannot_be_unprotected_keeps_both_old_files_aside() {
        let directory = tempfile::tempdir().expect("tempdir");
        drop(open_state(directory.path()).learner_store.save_profile(&profile()));
        let key_before = fs::read(directory.path().join(LEARNER_KEY_FILE)).expect("key");
        let state = AppState::open(directory.path(), KnownFolderPaths::default(), "0.1.0", &BrokenProtector);
        // The replacement key can be created (protect works), but the old key must be preserved.
        let state = state.expect("opens with a new key");
        assert_eq!(state.take_warnings(), vec![AppWarning::LearnerStoreUnreadable]);
        let kept_keys = files_with_prefix(directory.path(), &format!("{LEARNER_KEY_FILE}.{UNREADABLE_SUFFIX}"));
        assert_eq!(kept_keys.len(), 1);
        let kept_key = fs::read(directory.path().join(&kept_keys[0])).expect("kept key");
        assert_eq!(kept_key, key_before);
        assert_eq!(files_with_prefix(directory.path(), &format!("{LEARNER_DATABASE_FILE}.{UNREADABLE_SUFFIX}")).len(), 1);
    }
}
