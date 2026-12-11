//! Shared helpers for tests that need real directories and real file-system events.

use saarthi_contracts::KnownFolder;
use crate::folders::KnownFolderPaths;
use std::time::{Duration, Instant};
use tempfile::{tempdir, TempDir};

const WAIT_LIMIT: Duration = Duration::from_secs(10);
const POLL_INTERVAL: Duration = Duration::from_millis(25);

pub struct Sandbox {
    _temp_directory: TempDir,
    pub folders: KnownFolderPaths,
}

pub fn sandbox() -> Sandbox {
    let root = tempdir().expect("temp dir");
    let documents = root.path().join("Documents");
    let desktop = root.path().join("Desktop");
    std::fs::create_dir_all(&documents).expect("documents");
    std::fs::create_dir_all(&desktop).expect("desktop");
    let folders = KnownFolderPaths::from_paths([(KnownFolder::Documents, documents), (KnownFolder::Desktop, desktop)]);
    Sandbox { _temp_directory: root, folders }
}

/// Polls until the probe yields a value; fails the test after `WAIT_LIMIT`.
pub fn wait_for<T>(mut probe: impl FnMut() -> Option<T>) -> T {
    let started = Instant::now();
    loop {
        if let Some(found) = probe() {
            return found;
        }
        assert!(started.elapsed() < WAIT_LIMIT, "condition not met in time");
        std::thread::sleep(POLL_INTERVAL);
    }
}
