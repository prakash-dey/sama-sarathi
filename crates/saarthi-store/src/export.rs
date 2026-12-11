//! Writes the facilitator's progress export to the first removable drive.
//! The webview only supplies a plain file name and the JSON text; it learns the drive's position,
//! never a path.

use crate::support::{invalid_error, storage_error, write_atomically};
use saarthi_contracts::StoreError;
use std::path::{Path, PathBuf};

/// Folder created at the drive root for exports.
pub const EXPORT_FOLDER_NAME: &str = "saarthi-exports";
/// Exports are small JSON; refuse anything unreasonable so a bug cannot fill a drive.
pub const EXPORT_MAX_BYTES: usize = 8 * 1024 * 1024;
const ALLOWED_EXTENSION: &str = ".json";

/// A plain `name.json`: no separators, no drive letters, no dot segments, no reserved names.
fn validate_file_name(file_name: &str) -> Result<(), StoreError> {
    let has_bad_character = file_name.contains(['/', '\\', ':', '\0']);
    let stem = file_name.strip_suffix(ALLOWED_EXTENSION).unwrap_or("");
    if has_bad_character || stem.is_empty() || stem.starts_with('.') {
        return Err(invalid_error("export file name must be a plain .json name"));
    }
    // Reuse the pack-path safety rules (reserved Windows names, trailing dots) for a single segment.
    crate::support::safe_join(Path::new(""), file_name).map(|_| ())
}

/// Writes `json` to `<first drive>/saarthi-exports/<file_name>` and returns the drive's index in
/// `drive_roots`, or None when no drive is connected (a normal situation the facilitator can fix).
pub fn write_export(drive_roots: &[PathBuf], file_name: &str, json: &str) -> Result<Option<usize>, StoreError> {
    validate_file_name(file_name)?;
    if json.len() > EXPORT_MAX_BYTES {
        return Err(invalid_error("export is too large"));
    }
    let Some(root) = drive_roots.first() else {
        return Ok(None);
    };
    let folder = root.join(EXPORT_FOLDER_NAME);
    std::fs::create_dir_all(&folder).map_err(storage_error)?;
    write_atomically(&folder.join(file_name), json.as_bytes())?;
    Ok(Some(0))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_into_the_export_folder_of_the_first_drive() {
        let drive = tempfile::tempdir().expect("drive");
        let index = write_export(&[drive.path().to_path_buf()], "centre-2026-12-11.json", "{\"a\":1}").expect("write");
        assert_eq!(index, Some(0));
        let written = std::fs::read_to_string(drive.path().join(EXPORT_FOLDER_NAME).join("centre-2026-12-11.json")).expect("read");
        assert_eq!(written, "{\"a\":1}");
    }

    #[test]
    fn refuses_unsafe_names() {
        let drive = tempfile::tempdir().expect("drive");
        let roots = [drive.path().to_path_buf()];
        for name in ["../x.json", "a/b.json", "a\\b.json", "C:x.json", "x.txt", ".json", "", "..json", "con.json", "x.json."] {
            assert!(write_export(&roots, name, "{}").is_err(), "{name:?} must be refused");
        }
    }

    #[test]
    fn reports_no_drive_and_refuses_oversized_exports() {
        assert_eq!(write_export(&[], "a.json", "{}").expect("no drive is not an error"), None);
        let drive = tempfile::tempdir().expect("drive");
        let big = "x".repeat(EXPORT_MAX_BYTES + 1);
        assert!(write_export(&[drive.path().to_path_buf()], "a.json", &big).is_err());
    }
}
