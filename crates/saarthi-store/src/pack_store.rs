//! Filesystem implementation of the TS `PackStore` (see `update-types.ts`).
//!
//! Layout under the store root:
//!
//! ```text
//! state.json                      installed versions + pending app install (the only pointer)
//! staging/manifest.json           the pack being installed
//! staging/files/<path>            its files, as they are verified
//! active/content/<version>/...    the active content version and (at most) one previous version
//! pending-app/<version>/...       a verified app installer waiting for the shell's next restart
//! ```
//!
//! Crash safety: files only become visible through `state.json`, which is replaced by
//! temp-file + rename. A crash leaves either the old or the new state; directories the state does
//! not point to are leftovers and are removed on the next staging or commit.

use crate::pack_types::{InstalledVersions, PackKind, PackManifest};
use crate::support::{invalid_error, safe_join, storage_error, sync_directory, write_atomically};
use saarthi_contracts::StoreError;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

const STATE_FILE: &str = "state.json";
const STAGING_DIRECTORY: &str = "staging";
const STAGED_MANIFEST_FILE: &str = "manifest.json";
const STAGED_FILES_DIRECTORY: &str = "files";
const CONTENT_DIRECTORY: &str = "active/content";
const PENDING_APP_DIRECTORY: &str = "pending-app";
const SUPPORTED_MANIFEST_FORMAT: u32 = 1;
/// Content version reported before any content pack was installed (the content bundled in the app).
const BUNDLED_CONTENT_VERSION: &str = "0.0.0";

/// Content files are read into memory to hand to the webview; refuse packs bigger than this in total.
pub const ACTIVE_CONTENT_MAX_TOTAL_BYTES: u64 = 16 * 1024 * 1024;
/// Only data files are served to the webview; nothing else under the content directory.
const ACTIVE_CONTENT_EXTENSION: &str = "json";

/// The installed content pack as text, keyed by pack-relative path (POSIX separators).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ActiveContent {
    pub version: String,
    pub files: BTreeMap<String, String>,
}

/// An app installer that was verified and handed to the shell; it runs on the next restart.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PendingAppInstall {
    pub version: String,
    /// Installer path relative to the pending version's directory (from the manifest).
    pub installer: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StoreState {
    #[serde(flatten)]
    installed: InstalledVersions,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pending_app_install: Option<PendingAppInstall>,
}

pub struct FsPackStore {
    root: PathBuf,
    app_version: String,
    /// Serialises operations: they read-modify-write the state file and move directories.
    operation_lock: Mutex<()>,
}

/// Versions become directory names, so only plain `MAJOR.MINOR.PATCH` numbers are accepted.
fn validate_version(version: &str) -> Result<(), StoreError> {
    let parts: Vec<&str> = version.split('.').collect();
    let is_numeric = |part: &&str| !part.is_empty() && part.chars().all(|character| character.is_ascii_digit());
    if parts.len() == 3 && parts.iter().all(is_numeric) {
        Ok(())
    } else {
        Err(invalid_error(format!("version must be MAJOR.MINOR.PATCH: {version}")))
    }
}

fn collect_json_files(
    directory: &Path,
    prefix: &str,
    files: &mut BTreeMap<String, String>,
    remaining_bytes: &mut u64,
) -> Result<(), StoreError> {
    for entry in fs::read_dir(directory).map_err(storage_error)? {
        let entry = entry.map_err(storage_error)?;
        let name = entry.file_name().to_string_lossy().to_string();
        let relative = if prefix.is_empty() { name.clone() } else { format!("{prefix}/{name}") };
        let file_type = entry.file_type().map_err(storage_error)?;
        if file_type.is_dir() {
            collect_json_files(&entry.path(), &relative, files, remaining_bytes)?;
        } else if file_type.is_file() && entry.path().extension().is_some_and(|extension| extension == ACTIVE_CONTENT_EXTENSION) {
            let size = entry.metadata().map_err(storage_error)?.len();
            *remaining_bytes = remaining_bytes.checked_sub(size).ok_or_else(|| invalid_error("content pack is too large"))?;
            files.insert(relative, fs::read_to_string(entry.path()).map_err(storage_error)?);
        }
    }
    Ok(())
}

fn remove_directory_if_present(directory: &Path) -> Result<(), StoreError> {
    match fs::remove_dir_all(directory) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(storage_error(error)),
    }
}

impl FsPackStore {
    /// `app_version` is what the running app reports; it is used until a state file exists.
    pub fn open(root: &Path, app_version: &str) -> Result<Self, StoreError> {
        fs::create_dir_all(root).map_err(storage_error)?;
        Ok(Self { root: root.to_path_buf(), app_version: app_version.to_string(), operation_lock: Mutex::new(()) })
    }

    /// Where the shell loads content from, or None while only the bundled content is in use.
    pub fn active_content_dir(&self) -> Result<Option<PathBuf>, StoreError> {
        let _guard = self.lock()?;
        let state = self.read_state()?;
        Ok(self.existing_content_directory(&state.installed.content))
    }

    /// Every `.json` file of the active content version as text, or None while only the bundled
    /// content is in use. Fails (rather than truncating) when the pack exceeds the size cap.
    pub fn read_active_content(&self, max_total_bytes: u64) -> Result<Option<ActiveContent>, StoreError> {
        let _guard = self.lock()?;
        let state = self.read_state()?;
        let Some(directory) = self.existing_content_directory(&state.installed.content) else {
            return Ok(None);
        };
        let mut files = BTreeMap::new();
        let mut remaining = max_total_bytes;
        collect_json_files(&directory, "", &mut files, &mut remaining)?;
        Ok(Some(ActiveContent { version: state.installed.content, files }))
    }

    /// Absolute path of the pending installer for the shell to run, if one is scheduled.
    pub fn pending_app_installer(&self) -> Result<Option<(String, PathBuf)>, StoreError> {
        let _guard = self.lock()?;
        let Some(pending) = self.read_state()?.pending_app_install else {
            return Ok(None);
        };
        let installer_path = safe_join(&self.pending_app_path(&pending.version), &pending.installer)?;
        Ok(Some((pending.version, installer_path)))
    }

    pub fn versions(&self) -> Result<InstalledVersions, StoreError> {
        let _guard = self.lock()?;
        Ok(self.read_state()?.installed)
    }

    /// Start a new staging area, discarding any leftover from an earlier or crashed attempt.
    pub fn begin_staging(&self, manifest: &PackManifest) -> Result<(), StoreError> {
        let _guard = self.lock()?;
        if manifest.format != SUPPORTED_MANIFEST_FORMAT {
            return Err(invalid_error(format!("unsupported manifest format {}", manifest.format)));
        }
        validate_version(&manifest.version)?;
        remove_directory_if_present(&self.staging_path())?;
        let state = self.read_state()?;
        self.remove_unreferenced_directories(&state)?;
        fs::create_dir_all(self.staged_files_path()).map_err(storage_error)?;
        let manifest_bytes = serde_json::to_vec_pretty(manifest).map_err(storage_error)?;
        write_atomically(&self.staging_path().join(STAGED_MANIFEST_FILE), &manifest_bytes)
    }

    pub fn write_staged(&self, relative_path: &str, bytes: &[u8]) -> Result<(), StoreError> {
        let _guard = self.lock()?;
        let destination = safe_join(&self.staged_files_path(), relative_path)?;
        if !self.staged_files_path().is_dir() {
            return Err(invalid_error("no staging in progress"));
        }
        if let Some(parent) = destination.parent() {
            fs::create_dir_all(parent).map_err(storage_error)?;
        }
        fs::write(destination, bytes).map_err(storage_error)
    }

    /// Atomically activate the staged content pack. The previously active version is kept for
    /// rollback; any older one is deleted.
    pub fn commit_content(&self) -> Result<(), StoreError> {
        let _guard = self.lock()?;
        let manifest = self.read_staged_manifest(PackKind::Content)?;
        let mut state = self.read_state()?;
        let target = self.content_path(&manifest.version);
        if manifest.version == state.installed.content || state.installed.previous_content.as_deref() == Some(&manifest.version) {
            return Err(invalid_error(format!("content version {} is already installed", manifest.version)));
        }
        // A target nobody points to is debris from a crash between the move and the state write.
        remove_directory_if_present(&target)?;
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent).map_err(storage_error)?;
        }
        fs::rename(self.staged_files_path(), &target).map_err(storage_error)?;

        let retired = state.installed.content.clone();
        state.installed.previous_content = self.existing_content_directory(&retired).map(|_| retired);
        state.installed.content = manifest.version;
        self.write_state(&state)?;

        remove_directory_if_present(&self.staging_path())?;
        self.remove_unreferenced_directories(&state)
    }

    pub fn discard_staging(&self) -> Result<(), StoreError> {
        let _guard = self.lock()?;
        remove_directory_if_present(&self.staging_path())
    }

    /// Re-activate the previous content version (one step only).
    pub fn rollback_content(&self) -> Result<(), StoreError> {
        let _guard = self.lock()?;
        let mut state = self.read_state()?;
        let previous = state
            .installed
            .previous_content
            .take()
            .filter(|version| self.content_path(version).is_dir())
            .ok_or_else(|| invalid_error("nothing to roll back to"))?;
        state.installed.content = previous;
        self.write_state(&state)?;
        self.remove_unreferenced_directories(&state)
    }

    /// Move the staged installer to `pending-app/<version>/` and record it. It is not deleted:
    /// the shell needs it on the next restart.
    pub fn schedule_app_install(&self, manifest: &PackManifest) -> Result<(), StoreError> {
        let _guard = self.lock()?;
        let staged_manifest = self.read_staged_manifest(PackKind::App)?;
        if staged_manifest.version != manifest.version {
            return Err(invalid_error("staged pack does not match the manifest"));
        }
        let installer = manifest.installer.clone().ok_or_else(|| invalid_error("app pack has no installer"))?;
        if !safe_join(&self.staged_files_path(), &installer)?.is_file() {
            return Err(invalid_error(format!("staged installer is missing: {installer}")));
        }
        let target = self.pending_app_path(&manifest.version);
        remove_directory_if_present(&target)?;
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent).map_err(storage_error)?;
        }
        fs::rename(self.staged_files_path(), &target).map_err(storage_error)?;

        let mut state = self.read_state()?;
        state.pending_app_install = Some(PendingAppInstall { version: manifest.version.clone(), installer });
        self.write_state(&state)?;

        remove_directory_if_present(&self.staging_path())?;
        self.remove_unreferenced_directories(&state)
    }

    fn lock(&self) -> Result<std::sync::MutexGuard<'_, ()>, StoreError> {
        self.operation_lock.lock().map_err(|_| StoreError::Storage("pack store lock poisoned".to_string()))
    }

    fn staging_path(&self) -> PathBuf {
        self.root.join(STAGING_DIRECTORY)
    }

    fn staged_files_path(&self) -> PathBuf {
        self.staging_path().join(STAGED_FILES_DIRECTORY)
    }

    fn content_path(&self, version: &str) -> PathBuf {
        self.root.join(CONTENT_DIRECTORY).join(version)
    }

    fn pending_app_path(&self, version: &str) -> PathBuf {
        self.root.join(PENDING_APP_DIRECTORY).join(version)
    }

    fn existing_content_directory(&self, version: &str) -> Option<PathBuf> {
        let directory = self.content_path(version);
        directory.is_dir().then_some(directory)
    }

    fn read_state(&self) -> Result<StoreState, StoreError> {
        match fs::read(self.root.join(STATE_FILE)) {
            Ok(bytes) => serde_json::from_slice(&bytes).map_err(|error| StoreError::Storage(format!("state.json is corrupt: {error}"))),
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(StoreState {
                installed: InstalledVersions {
                    app: self.app_version.clone(),
                    content: BUNDLED_CONTENT_VERSION.to_string(),
                    previous_content: None,
                },
                pending_app_install: None,
            }),
            Err(error) => Err(storage_error(error)),
        }
    }

    fn write_state(&self, state: &StoreState) -> Result<(), StoreError> {
        let bytes = serde_json::to_vec_pretty(state).map_err(storage_error)?;
        write_atomically(&self.root.join(STATE_FILE), &bytes)
    }

    fn read_staged_manifest(&self, expected_kind: PackKind) -> Result<PackManifest, StoreError> {
        let bytes = fs::read(self.staging_path().join(STAGED_MANIFEST_FILE)).map_err(|_| invalid_error("no staging in progress"))?;
        let manifest: PackManifest = serde_json::from_slice(&bytes).map_err(storage_error)?;
        if manifest.kind != expected_kind {
            return Err(invalid_error(format!("staged pack is not a {expected_kind:?} pack")));
        }
        Ok(manifest)
    }

    /// Delete content and pending-app directories that the state does not point to.
    fn remove_unreferenced_directories(&self, state: &StoreState) -> Result<(), StoreError> {
        let kept_content: Vec<&str> = [Some(state.installed.content.as_str()), state.installed.previous_content.as_deref()]
            .into_iter()
            .flatten()
            .collect();
        self.remove_children_except(&self.root.join(CONTENT_DIRECTORY), &kept_content)?;
        let kept_pending: Vec<&str> = state.pending_app_install.iter().map(|pending| pending.version.as_str()).collect();
        self.remove_children_except(&self.root.join(PENDING_APP_DIRECTORY), &kept_pending)?;
        sync_directory(&self.root);
        Ok(())
    }

    fn remove_children_except(&self, parent: &Path, kept_names: &[&str]) -> Result<(), StoreError> {
        let Ok(entries) = fs::read_dir(parent) else {
            return Ok(());
        };
        for entry in entries {
            let entry = entry.map_err(storage_error)?;
            let name = entry.file_name().to_string_lossy().to_string();
            if !kept_names.contains(&name.as_str()) {
                remove_directory_if_present(&entry.path())?;
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::pack_types::PackFile;

    fn manifest(kind: PackKind, version: &str) -> PackManifest {
        PackManifest {
            format: 1,
            kind,
            id: "saarthi-test".to_string(),
            version: version.to_string(),
            min_app_version: "0.1.0".to_string(),
            key_id: "0123456789abcdef".to_string(),
            created_at: "2026-12-11T00:00:00Z".to_string(),
            files: vec![PackFile { path: "a.txt".to_string(), sha256: "00".to_string(), size: 1 }],
            notes: None,
            installer: (kind == PackKind::App).then(|| "installer/setup.exe".to_string()),
        }
    }

    fn open_store(directory: &Path) -> FsPackStore {
        FsPackStore::open(&directory.join("packs"), "0.1.0").expect("open")
    }

    fn install_content(store: &FsPackStore, version: &str, file_text: &str) {
        store.begin_staging(&manifest(PackKind::Content, version)).expect("begin");
        store.write_staged("scenarios/a.json", file_text.as_bytes()).expect("write");
        store.commit_content().expect("commit");
    }

    fn active_text(store: &FsPackStore) -> String {
        let directory = store.active_content_dir().expect("dir").expect("active");
        fs::read_to_string(directory.join("scenarios").join("a.json")).expect("read")
    }

    #[test]
    fn active_content_lists_only_json_files_and_is_none_for_bundled() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        assert_eq!(store.read_active_content(1024).expect("read"), None);
        store.begin_staging(&manifest(PackKind::Content, "1.0.0")).expect("begin");
        store.write_staged("scenarios/a.json", b"{\"a\":1}").expect("write");
        store.write_staged("lexicon/guide.json", b"{}").expect("write");
        store.write_staged("notes.txt", b"ignore me").expect("write");
        store.commit_content().expect("commit");
        let content = store.read_active_content(1024).expect("read").expect("active");
        assert_eq!(content.version, "1.0.0");
        assert_eq!(content.files.keys().map(String::as_str).collect::<Vec<_>>(), ["lexicon/guide.json", "scenarios/a.json"]);
        assert_eq!(content.files["scenarios/a.json"], "{\"a\":1}");
    }

    #[test]
    fn active_content_over_the_size_cap_is_refused() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        install_content(&store, "1.0.0", "0123456789");
        assert!(store.read_active_content(5).is_err());
    }

    #[test]
    fn a_fresh_store_reports_the_bundled_versions() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        assert_eq!(
            store.versions().expect("versions"),
            InstalledVersions { app: "0.1.0".to_string(), content: "0.0.0".to_string(), previous_content: None }
        );
        assert_eq!(store.active_content_dir().expect("dir"), None);
    }

    #[test]
    fn installing_content_activates_it_and_survives_reopening() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        install_content(&store, "1.0.0", "one");
        assert_eq!(store.versions().expect("versions").content, "1.0.0");
        assert_eq!(store.versions().expect("versions").previous_content, None);
        assert_eq!(active_text(&open_store(directory.path())), "one");
        assert!(!directory.path().join("packs/staging").exists());
    }

    #[test]
    fn a_second_install_keeps_exactly_one_previous_version() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        install_content(&store, "1.0.0", "one");
        install_content(&store, "1.1.0", "two");
        install_content(&store, "1.2.0", "three");
        let versions = store.versions().expect("versions");
        assert_eq!((versions.content.as_str(), versions.previous_content.as_deref()), ("1.2.0", Some("1.1.0")));
        let mut kept: Vec<String> = fs::read_dir(directory.path().join("packs/active/content"))
            .expect("read dir")
            .map(|entry| entry.expect("entry").file_name().to_string_lossy().to_string())
            .collect();
        kept.sort();
        assert_eq!(kept, ["1.1.0", "1.2.0"]);
    }

    #[test]
    fn rollback_reactivates_the_previous_version_once() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        install_content(&store, "1.0.0", "one");
        install_content(&store, "1.1.0", "two");
        store.rollback_content().expect("rollback");
        assert_eq!(active_text(&store), "one");
        let versions = store.versions().expect("versions");
        assert_eq!((versions.content.as_str(), versions.previous_content), ("1.0.0", None));
        assert!(store.rollback_content().is_err());
        assert!(!directory.path().join("packs/active/content/1.1.0").exists());
    }

    #[test]
    fn rolling_back_with_nothing_previous_fails() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        install_content(&store, "1.0.0", "one");
        assert!(store.rollback_content().is_err());
    }

    #[test]
    fn reinstalling_an_installed_version_is_refused() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        install_content(&store, "1.0.0", "one");
        store.begin_staging(&manifest(PackKind::Content, "1.0.0")).expect("begin");
        assert!(store.commit_content().is_err());
        assert_eq!(active_text(&store), "one");
    }

    #[test]
    fn staging_left_behind_by_a_crash_is_cleaned_by_the_next_begin() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        install_content(&store, "1.0.0", "one");
        store.begin_staging(&manifest(PackKind::Content, "1.1.0")).expect("begin");
        store.write_staged("scenarios/a.json", b"half done").expect("write");
        store.write_staged("stale-only.json", b"leftover").expect("write");
        // Simulated crash: the process dies here. A new process starts a fresh attempt.
        let restarted = open_store(directory.path());
        assert_eq!(active_text(&restarted), "one");
        restarted.begin_staging(&manifest(PackKind::Content, "1.1.0")).expect("begin again");
        assert!(!directory.path().join("packs/staging/files/stale-only.json").exists());
        restarted.write_staged("scenarios/a.json", b"two").expect("write");
        restarted.commit_content().expect("commit");
        assert_eq!(active_text(&restarted), "two");
    }

    #[test]
    fn a_crash_between_moving_files_and_writing_state_leaves_the_old_version_active() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        install_content(&store, "1.0.0", "one");
        // Simulate: the new directory was moved into place, but state.json was never rewritten.
        let orphan = directory.path().join("packs/active/content/1.1.0/scenarios");
        fs::create_dir_all(&orphan).expect("orphan");
        fs::write(orphan.join("a.json"), "orphan").expect("write");
        let restarted = open_store(directory.path());
        assert_eq!(restarted.versions().expect("versions").content, "1.0.0");
        assert_eq!(active_text(&restarted), "one");
        // The retry succeeds and replaces the orphan.
        install_content(&restarted, "1.1.0", "two");
        assert_eq!(active_text(&restarted), "two");
    }

    #[test]
    fn state_json_is_only_ever_replaced_whole() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        install_content(&store, "1.0.0", "one");
        install_content(&store, "1.1.0", "two");
        let state_text = fs::read_to_string(directory.path().join("packs/state.json")).expect("read");
        let state: serde_json::Value = serde_json::from_str(&state_text).expect("complete JSON");
        assert_eq!(state["content"], "1.1.0");
        assert_eq!(state["previousContent"], "1.0.0");
        assert!(!directory.path().join("packs/state.tmp").exists());
    }

    #[test]
    fn unsafe_staged_paths_are_rejected() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        store.begin_staging(&manifest(PackKind::Content, "1.0.0")).expect("begin");
        for unsafe_path in ["../escape.txt", "/abs.txt", "a/../../escape.txt", "a\\b.txt", "", "a//b.txt", "C:/x.txt"] {
            assert!(matches!(store.write_staged(unsafe_path, b"x"), Err(StoreError::Invalid(_))), "{unsafe_path:?}");
        }
        assert!(!directory.path().join("packs/escape.txt").exists());
    }

    #[test]
    fn writing_without_staging_fails() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        assert!(store.write_staged("a.txt", b"x").is_err());
        assert!(store.commit_content().is_err());
    }

    #[test]
    fn manifests_with_unsafe_versions_or_unknown_format_are_refused() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        assert!(store.begin_staging(&manifest(PackKind::Content, "../1.0.0")).is_err());
        let mut future_format = manifest(PackKind::Content, "1.0.0");
        future_format.format = 2;
        assert!(store.begin_staging(&future_format).is_err());
    }

    #[test]
    fn discarding_staging_removes_it() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        store.begin_staging(&manifest(PackKind::Content, "1.0.0")).expect("begin");
        store.discard_staging().expect("discard");
        assert!(!directory.path().join("packs/staging").exists());
        store.discard_staging().expect("discarding twice is fine");
    }

    #[test]
    fn scheduling_an_app_install_keeps_the_installer_and_records_it() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        let app_manifest = manifest(PackKind::App, "0.2.0");
        store.begin_staging(&app_manifest).expect("begin");
        store.write_staged("installer/setup.exe", b"MZ").expect("write");
        store.schedule_app_install(&app_manifest).expect("schedule");
        let (version, installer_path) = store.pending_app_installer().expect("pending").expect("some");
        assert_eq!(version, "0.2.0");
        assert_eq!(fs::read(&installer_path).expect("read"), b"MZ");
        assert!(!directory.path().join("packs/staging").exists());
        // Still there after a restart, and unrelated content installs do not delete it.
        install_content(&open_store(directory.path()), "1.0.0", "one");
        assert!(installer_path.is_file());
    }

    #[test]
    fn scheduling_without_the_installer_staged_fails() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        let app_manifest = manifest(PackKind::App, "0.2.0");
        store.begin_staging(&app_manifest).expect("begin");
        assert!(store.schedule_app_install(&app_manifest).is_err());
        assert_eq!(store.pending_app_installer().expect("pending"), None);
    }

    #[test]
    fn a_content_commit_cannot_use_an_app_staging() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        store.begin_staging(&manifest(PackKind::App, "0.2.0")).expect("begin");
        assert!(store.commit_content().is_err());
    }
}
