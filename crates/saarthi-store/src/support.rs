//! Small helpers shared by the key file, the pack store and the USB source:
//! error conversion, atomic file writes and relative-path safety.

use saarthi_contracts::StoreError;
use std::fmt::Display;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

/// Extension of the temporary file written next to its final destination before the rename.
const TEMPORARY_FILE_SUFFIX: &str = "tmp";
/// Owner read/write only. Used for the key file on Unix (dev only; Windows uses DPAPI).
#[cfg(unix)]
const PRIVATE_FILE_MODE: u32 = 0o600;

pub(crate) fn storage_error(error: impl Display) -> StoreError {
    StoreError::Storage(error.to_string())
}

pub(crate) fn invalid_error(message: impl Into<String>) -> StoreError {
    StoreError::Invalid(message.into())
}

/// Write to a temporary sibling, flush it to disk, then rename over the destination, so a power
/// cut leaves either the complete old file or the complete new one.
pub(crate) fn write_atomically(destination: &Path, bytes: &[u8]) -> Result<(), StoreError> {
    write_atomically_with_access(destination, bytes, false)
}

/// Same as [`write_atomically`], and on Unix the file is readable by its owner only.
pub(crate) fn write_private_atomically(destination: &Path, bytes: &[u8]) -> Result<(), StoreError> {
    write_atomically_with_access(destination, bytes, true)
}

fn write_atomically_with_access(destination: &Path, bytes: &[u8], private: bool) -> Result<(), StoreError> {
    let parent = destination
        .parent()
        .ok_or_else(|| invalid_error(format!("path has no parent directory: {}", destination.display())))?;
    fs::create_dir_all(parent).map_err(storage_error)?;
    let temporary_path = destination.with_extension(TEMPORARY_FILE_SUFFIX);
    let mut options = fs::OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    if private {
        std::os::unix::fs::OpenOptionsExt::mode(&mut options, PRIVATE_FILE_MODE);
    }
    #[cfg(not(unix))]
    let _ = private;
    let mut file = options.open(&temporary_path).map_err(storage_error)?;
    file.write_all(bytes).map_err(storage_error)?;
    file.sync_all().map_err(storage_error)?;
    drop(file);
    fs::rename(&temporary_path, destination).map_err(storage_error)?;
    sync_directory(parent);
    Ok(())
}

/// Persist a rename/creation inside `directory`. Best effort: not every platform can open a directory.
pub(crate) fn sync_directory(directory: &Path) {
    if let Ok(handle) = fs::File::open(directory) {
        let _ = handle.sync_all();
    }
}

/// Resolve `relative_path` (POSIX style, as written in pack manifests) under `base_directory`,
/// rejecting anything that could escape it: empty paths or segments, `.`/`..`, absolute paths,
/// backslashes, drive letters (`:`) and NUL.
pub(crate) fn safe_join(base_directory: &Path, relative_path: &str) -> Result<PathBuf, StoreError> {
    if relative_path.is_empty() {
        return Err(invalid_error("path is empty"));
    }
    if relative_path.contains(['\\', ':', '\0']) {
        return Err(invalid_error(format!("unsafe path: {relative_path}")));
    }
    let mut joined = base_directory.to_path_buf();
    for segment in relative_path.split('/') {
        if segment.is_empty() || segment == "." || segment == ".." {
            return Err(invalid_error(format!("unsafe path: {relative_path}")));
        }
        joined.push(segment);
    }
    Ok(joined)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn safe_join_accepts_nested_relative_paths() {
        let joined = safe_join(Path::new("base"), "scenarios/a/b.json").expect("safe");
        assert_eq!(joined, Path::new("base").join("scenarios").join("a").join("b.json"));
    }

    #[test]
    fn safe_join_rejects_unsafe_paths() {
        for unsafe_path in ["", "..", "../x", "a/../x", "/abs", "a//b", "a/", "./a", "a\\b", "C:/x", "a/\0b"] {
            assert!(safe_join(Path::new("base"), unsafe_path).is_err(), "{unsafe_path:?} must be rejected");
        }
    }

    #[test]
    fn atomic_write_replaces_content_and_leaves_no_temporary_file() {
        let directory = tempfile::tempdir().expect("tempdir");
        let target = directory.path().join("nested").join("state.json");
        write_atomically(&target, b"one").expect("first write");
        write_atomically(&target, b"two").expect("second write");
        assert_eq!(fs::read(&target).expect("read"), b"two");
        assert!(!target.with_extension(TEMPORARY_FILE_SUFFIX).exists());
    }
}
