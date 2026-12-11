//! USB pack refs for the webview. A ref never reveals a drive path; with more than one removable
//! drive it carries the drive's position ("1:saarthi-content") so identical names stay distinct.

use saarthi_contracts::StoreError;
use saarthi_store::UsbPackSource;
use std::path::PathBuf;

const DRIVE_INDEX_SEPARATOR: char = ':';

pub fn list_packs(drive_roots: &[PathBuf]) -> Result<Vec<String>, StoreError> {
    let prefix_with_index = drive_roots.len() > 1;
    let mut refs = Vec::new();
    for (index, root) in drive_roots.iter().enumerate() {
        for name in UsbPackSource::new(vec![root.clone()]).list_packs()? {
            refs.push(if prefix_with_index { format!("{index}{DRIVE_INDEX_SEPARATOR}{name}") } else { name });
        }
    }
    Ok(refs)
}

pub fn read_file(drive_roots: &[PathBuf], pack_ref: &str, relative_path: &str) -> Result<Vec<u8>, StoreError> {
    match split_drive_index(pack_ref) {
        Some((index, name)) => {
            let root = drive_roots.get(index).ok_or_else(|| StoreError::Invalid("drive is no longer connected".to_string()))?;
            UsbPackSource::new(vec![root.clone()]).read_file(name, relative_path)
        }
        None => UsbPackSource::new(drive_roots.to_vec()).read_file(pack_ref, relative_path),
    }
}

fn split_drive_index(pack_ref: &str) -> Option<(usize, &str)> {
    let (index, name) = pack_ref.split_once(DRIVE_INDEX_SEPARATOR)?;
    Some((index.parse().ok()?, name))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::path::Path;

    fn make_pack(drive: &Path, name: &str, payload: &str) {
        let pack = drive.join(saarthi_store::usb_source::PACKS_FOLDER_NAME).join(name);
        fs::create_dir_all(pack.join("files")).expect("dirs");
        fs::write(pack.join(saarthi_store::usb_source::PACK_MANIFEST_FILE), "{}").expect("manifest");
        fs::write(pack.join("files/data.txt"), payload).expect("payload");
    }

    #[test]
    fn one_drive_gives_plain_names() {
        let drive = tempfile::tempdir().expect("drive");
        make_pack(drive.path(), "content", "a");
        let roots = vec![drive.path().to_path_buf()];
        assert_eq!(list_packs(&roots).expect("list"), vec!["content".to_string()]);
        assert_eq!(read_file(&roots, "content", "files/data.txt").expect("read"), b"a");
    }

    #[test]
    fn two_drives_get_indexed_refs_and_read_from_the_right_drive() {
        let first = tempfile::tempdir().expect("first");
        let second = tempfile::tempdir().expect("second");
        make_pack(first.path(), "content", "first");
        make_pack(second.path(), "content", "second");
        let roots = vec![first.path().to_path_buf(), second.path().to_path_buf()];
        assert_eq!(list_packs(&roots).expect("list"), vec!["0:content".to_string(), "1:content".to_string()]);
        assert_eq!(read_file(&roots, "1:content", "files/data.txt").expect("read"), b"second");
        assert!(read_file(&roots, "5:content", "files/data.txt").is_err());
    }

    #[test]
    fn refs_cannot_escape_the_packs_folder() {
        let drive = tempfile::tempdir().expect("drive");
        let roots = vec![drive.path().to_path_buf()];
        assert!(read_file(&roots, "../x", "files/data.txt").is_err());
    }
}
