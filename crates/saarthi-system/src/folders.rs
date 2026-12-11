//! Known folders (Documents, Desktop, ...) as real paths, and the reverse lookup used to turn a
//! changed path into a `FolderLocation`. Paths stay inside this crate.

use saarthi_contracts::{FolderLocation, KnownFolder, OtherLocation};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Default)]
pub struct KnownFolderPaths {
    paths: BTreeMap<KnownFolder, PathBuf>,
}

/// The id used in `observed` messages, identical to the id in the JSON contract.
pub fn folder_id(folder: KnownFolder) -> String {
    serde_json::to_value(folder).ok().and_then(|value| value.as_str().map(str::to_owned)).unwrap_or_default()
}

pub fn location_id(location: FolderLocation) -> String {
    match location {
        FolderLocation::Known(folder) => folder_id(folder),
        FolderLocation::Other(OtherLocation::Other) => "other".to_owned(),
    }
}

impl KnownFolderPaths {
    /// Resolves through the OS. On Windows the `dirs` crate uses the shell known-folder API, so a
    /// OneDrive-redirected Documents or Desktop is returned as it really is.
    pub fn from_system() -> Self {
        let resolved = [
            (KnownFolder::Documents, dirs::document_dir()),
            (KnownFolder::Desktop, dirs::desktop_dir()),
            (KnownFolder::Downloads, dirs::download_dir()),
            (KnownFolder::Pictures, dirs::picture_dir()),
            (KnownFolder::Home, dirs::home_dir()),
        ];
        Self::from_paths(resolved.into_iter().filter_map(|(folder, path)| path.map(|path| (folder, path))))
    }

    /// Explicit paths, for tests and for hosts that already know them.
    pub fn from_paths(paths: impl IntoIterator<Item = (KnownFolder, PathBuf)>) -> Self {
        Self { paths: paths.into_iter().map(|(folder, path)| (folder, normalise(&path))).collect() }
    }

    pub fn path(&self, folder: KnownFolder) -> Option<&Path> {
        self.paths.get(&folder).map(PathBuf::as_path)
    }

    pub fn iter(&self) -> impl Iterator<Item = (KnownFolder, &Path)> {
        self.paths.iter().map(|(folder, path)| (*folder, path.as_path()))
    }

    /// The known folder that `path` is DIRECTLY in (its parent), else `Other`.
    /// Home contains Documents, but a file in Documents is in Documents, not in Home.
    pub fn locate_path(&self, path: &Path) -> FolderLocation {
        let Some(parent) = path.parent() else {
            return FolderLocation::Other(OtherLocation::Other);
        };
        let parent_key = comparison_key(parent);
        self.paths
            .iter()
            .find(|(_, known_path)| comparison_key(known_path) == parent_key)
            .map(|(folder, _)| FolderLocation::Known(*folder))
            .unwrap_or(FolderLocation::Other(OtherLocation::Other))
    }

    /// The known folder whose path IS `path` (a folder view's own location).
    pub fn folder_at(&self, path: &Path) -> Option<KnownFolder> {
        let key = comparison_key(path);
        self.paths.iter().find(|(_, known_path)| comparison_key(known_path) == key).map(|(folder, _)| *folder)
    }
}

/// Resolved symlinks match what file watchers report (macOS /var -> /private/var). On Windows
/// `canonicalize` adds a `\\?\` prefix that shell paths do not have, so it is skipped there.
fn normalise(path: &Path) -> PathBuf {
    if cfg!(windows) {
        return path.to_path_buf();
    }
    path.canonicalize().unwrap_or_else(|_| path.to_path_buf())
}

/// Windows paths are case-insensitive and may end in a separator.
fn comparison_key(path: &Path) -> String {
    let text = path.to_string_lossy();
    let trimmed = text.trim_end_matches(['/', '\\']);
    if cfg!(windows) {
        trimmed.to_lowercase()
    } else {
        trimmed.to_owned()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    fn sample() -> (tempfile::TempDir, KnownFolderPaths) {
        let root = tempdir().expect("temp dir");
        let documents = root.path().join("Documents");
        let desktop = root.path().join("Desktop");
        std::fs::create_dir_all(&documents).expect("documents");
        std::fs::create_dir_all(&desktop).expect("desktop");
        let folders = KnownFolderPaths::from_paths([
            (KnownFolder::Home, root.path().to_path_buf()),
            (KnownFolder::Documents, documents),
            (KnownFolder::Desktop, desktop),
        ]);
        (root, folders)
    }

    #[test]
    fn a_path_is_in_the_folder_that_is_its_parent() {
        let (_root, folders) = sample();
        let documents = folders.path(KnownFolder::Documents).expect("documents").to_path_buf();
        assert_eq!(folders.locate_path(&documents.join("a.txt")), FolderLocation::Known(KnownFolder::Documents));
        let home = folders.path(KnownFolder::Home).expect("home").to_path_buf();
        assert_eq!(folders.locate_path(&home.join("loose.txt")), FolderLocation::Known(KnownFolder::Home));
    }

    #[test]
    fn nested_and_unknown_paths_are_other() {
        let (_root, folders) = sample();
        let documents = folders.path(KnownFolder::Documents).expect("documents").to_path_buf();
        assert_eq!(folders.locate_path(&documents.join("sub").join("a.txt")), FolderLocation::Other(OtherLocation::Other));
        assert_eq!(folders.locate_path(Path::new("/elsewhere/a.txt")), FolderLocation::Other(OtherLocation::Other));
    }

    #[test]
    fn folder_at_matches_the_folder_itself() {
        let (_root, folders) = sample();
        let desktop = folders.path(KnownFolder::Desktop).expect("desktop").to_path_buf();
        assert_eq!(folders.folder_at(&desktop), Some(KnownFolder::Desktop));
        assert_eq!(folders.folder_at(&desktop.join("x")), None);
    }

    #[test]
    fn ids_match_the_contract() {
        assert_eq!(folder_id(KnownFolder::Downloads), "downloads");
        assert_eq!(location_id(FolderLocation::Other(OtherLocation::Other)), "other");
    }

    #[test]
    fn system_resolution_never_panics() {
        let _ = KnownFolderPaths::from_system();
    }
}
