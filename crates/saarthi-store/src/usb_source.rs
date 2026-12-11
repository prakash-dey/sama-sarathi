//! Reads update packs from removable drives. Pack refs are folder names only: no absolute path
//! ever leaves Rust. Relative paths use the pack layout: `manifest.json`, `manifest.sig`,
//! `files/<path>`.

use crate::support::{invalid_error, safe_join, storage_error};
use saarthi_contracts::StoreError;
use std::fs;
use std::path::PathBuf;

/// Folder at the root of a drive that holds pack folders.
pub const PACKS_FOLDER_NAME: &str = "saarthi-packs";
/// A directory is a pack only if it contains this file.
pub const PACK_MANIFEST_FILE: &str = "manifest.json";
#[cfg(target_os = "linux")]
const LINUX_MOUNT_PARENTS: [&str; 2] = ["/media", "/run/media"];

pub struct UsbPackSource {
    candidate_roots: Vec<PathBuf>,
}

impl UsbPackSource {
    /// `candidate_roots` are drive roots, normally from [`removable_drive_roots`].
    pub fn new(candidate_roots: Vec<PathBuf>) -> Self {
        Self { candidate_roots }
    }

    /// Names of pack folders found on any candidate root, sorted, without duplicates.
    pub fn list_packs(&self) -> Result<Vec<String>, StoreError> {
        let mut names = Vec::new();
        for packs_directory in self.packs_directories() {
            let Ok(entries) = fs::read_dir(&packs_directory) else {
                continue;
            };
            for entry in entries {
                let entry = entry.map_err(storage_error)?;
                if entry.path().join(PACK_MANIFEST_FILE).is_file() {
                    names.push(entry.file_name().to_string_lossy().to_string());
                }
            }
        }
        names.sort();
        names.dedup();
        Ok(names)
    }

    pub fn read_file(&self, pack_ref: &str, relative_path: &str) -> Result<Vec<u8>, StoreError> {
        let pack_directory = self.find_pack_directory(pack_ref)?;
        let file_path = safe_join(&pack_directory, relative_path)?;
        fs::read(file_path).map_err(storage_error)
    }

    fn packs_directories(&self) -> impl Iterator<Item = PathBuf> + '_ {
        self.candidate_roots.iter().map(|root| root.join(PACKS_FOLDER_NAME)).filter(|directory| directory.is_dir())
    }

    fn find_pack_directory(&self, pack_ref: &str) -> Result<PathBuf, StoreError> {
        if pack_ref.contains('/') {
            return Err(invalid_error(format!("pack reference must be a folder name: {pack_ref}")));
        }
        // safe_join on a single segment rejects "", "..", ".", backslashes and drive letters.
        self.packs_directories()
            .map(|directory| safe_join(&directory, pack_ref))
            .collect::<Result<Vec<_>, _>>()?
            .into_iter()
            .find(|candidate| candidate.join(PACK_MANIFEST_FILE).is_file())
            .ok_or_else(|| invalid_error(format!("pack not found: {pack_ref}")))
    }
}

/// Roots of removable drives currently mounted (USB sticks). Empty when none, or on unsupported OSes.
pub fn removable_drive_roots() -> Vec<PathBuf> {
    platform_removable_drive_roots()
}

#[cfg(windows)]
fn platform_removable_drive_roots() -> Vec<PathBuf> {
    use windows::core::PCWSTR;
    use windows::Win32::Storage::FileSystem::{GetDriveTypeW, GetLogicalDrives};
    use windows::Win32::System::WindowsProgramming::DRIVE_REMOVABLE;

    const LETTER_COUNT: u32 = 26;
    // SAFETY: plain system calls without pointer arguments.
    let drive_bitmask = unsafe { GetLogicalDrives() };
    (0..LETTER_COUNT)
        .filter(|index| drive_bitmask & (1 << index) != 0)
        .filter_map(|index| {
            let letter = char::from(b'A' + u8::try_from(index).ok()?);
            let root = format!("{letter}:\\");
            let wide_root: Vec<u16> = root.encode_utf16().chain(std::iter::once(0)).collect();
            // SAFETY: `wide_root` is NUL-terminated and outlives the call.
            let drive_type = unsafe { GetDriveTypeW(PCWSTR(wide_root.as_ptr())) };
            (drive_type == DRIVE_REMOVABLE).then(|| PathBuf::from(root))
        })
        .collect()
}

#[cfg(target_os = "linux")]
fn platform_removable_drive_roots() -> Vec<PathBuf> {
    let Ok(user_name) = std::env::var("USER") else {
        return Vec::new();
    };
    let mount_parents: Vec<PathBuf> = LINUX_MOUNT_PARENTS.iter().map(|parent| std::path::Path::new(parent).join(&user_name)).collect();
    mount_parents.iter().flat_map(|parent| subdirectories(parent)).collect()
}

#[cfg(not(any(windows, target_os = "linux")))]
fn platform_removable_drive_roots() -> Vec<PathBuf> {
    Vec::new()
}

#[cfg(target_os = "linux")]
fn subdirectories(parent: &std::path::Path) -> Vec<PathBuf> {
    let Ok(entries) = fs::read_dir(parent) else {
        return Vec::new();
    };
    let mut directories: Vec<PathBuf> = entries.filter_map(Result::ok).map(|entry| entry.path()).filter(|path| path.is_dir()).collect();
    directories.sort();
    directories
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_pack(drive_root: &std::path::Path, pack_name: &str) {
        let pack_directory = drive_root.join(PACKS_FOLDER_NAME).join(pack_name);
        fs::create_dir_all(pack_directory.join("files/scenarios")).expect("dirs");
        fs::write(pack_directory.join(PACK_MANIFEST_FILE), "{}").expect("manifest");
        fs::write(pack_directory.join("files/scenarios/a.json"), "payload").expect("file");
    }

    #[test]
    fn lists_only_folders_that_contain_a_manifest_across_roots() {
        let first_drive = tempfile::tempdir().expect("tempdir");
        let second_drive = tempfile::tempdir().expect("tempdir");
        let empty_drive = tempfile::tempdir().expect("tempdir");
        make_pack(first_drive.path(), "saarthi-content-1.1.0");
        make_pack(second_drive.path(), "saarthi-app-2.0.0");
        fs::create_dir_all(first_drive.path().join(PACKS_FOLDER_NAME).join("not-a-pack")).expect("dir");
        let source = UsbPackSource::new(vec![first_drive.path().to_path_buf(), second_drive.path().to_path_buf(), empty_drive.path().to_path_buf()]);
        assert_eq!(source.list_packs().expect("list"), ["saarthi-app-2.0.0", "saarthi-content-1.1.0"]);
    }

    #[test]
    fn a_root_that_does_not_exist_is_ignored() {
        let source = UsbPackSource::new(vec![PathBuf::from("/definitely/not/mounted")]);
        assert!(source.list_packs().expect("list").is_empty());
    }

    #[test]
    fn reads_manifest_and_payload_files() {
        let drive = tempfile::tempdir().expect("tempdir");
        make_pack(drive.path(), "pack-one");
        let source = UsbPackSource::new(vec![drive.path().to_path_buf()]);
        assert_eq!(source.read_file("pack-one", PACK_MANIFEST_FILE).expect("manifest"), b"{}");
        assert_eq!(source.read_file("pack-one", "files/scenarios/a.json").expect("file"), b"payload");
    }

    #[test]
    fn unsafe_paths_and_references_are_rejected() {
        let drive = tempfile::tempdir().expect("tempdir");
        make_pack(drive.path(), "pack-one");
        fs::write(drive.path().join("secret.txt"), "secret").expect("secret");
        let source = UsbPackSource::new(vec![drive.path().to_path_buf()]);
        for unsafe_path in ["../../secret.txt", "/etc/passwd", "files\\..\\x", "", "files//a", "C:/x"] {
            assert!(matches!(source.read_file("pack-one", unsafe_path), Err(StoreError::Invalid(_))), "{unsafe_path:?}");
        }
        for unsafe_reference in ["..", "../pack-one", "pack-one/files", "", "/abs", "a\\b"] {
            assert!(source.read_file(unsafe_reference, PACK_MANIFEST_FILE).is_err(), "{unsafe_reference:?}");
        }
    }

    #[test]
    fn reading_from_an_unknown_pack_or_missing_file_fails() {
        let drive = tempfile::tempdir().expect("tempdir");
        make_pack(drive.path(), "pack-one");
        let source = UsbPackSource::new(vec![drive.path().to_path_buf()]);
        assert!(source.read_file("pack-two", PACK_MANIFEST_FILE).is_err());
        assert!(source.read_file("pack-one", "files/missing.json").is_err());
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn subdirectories_lists_mounted_drives_sorted() {
        let parent = tempfile::tempdir().expect("tempdir");
        fs::create_dir(parent.path().join("STICK_B")).expect("dir");
        fs::create_dir(parent.path().join("STICK_A")).expect("dir");
        fs::write(parent.path().join("file.txt"), "x").expect("file");
        let names: Vec<String> = subdirectories(parent.path()).iter().map(|path| path.file_name().expect("name").to_string_lossy().to_string()).collect();
        assert_eq!(names, ["STICK_A", "STICK_B"]);
        assert!(subdirectories(&parent.path().join("missing")).is_empty());
    }

    #[test]
    fn removable_drive_roots_never_panics() {
        let _ = removable_drive_roots();
    }
}
