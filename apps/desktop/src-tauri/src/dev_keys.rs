//! Development update-signing key. Only debug builds ever read it, so a release build can never
//! trust a key that sits in a developer's checkout. See docs/UPDATES.md ("Development key").

use std::path::Path;

/// Public key file, relative to the `src-tauri` folder (gitignored, base64 of the raw 32-byte key).
#[cfg(debug_assertions)]
const DEV_PUBLIC_KEY_RELATIVE_PATH: &str = "../dev-keys/dev.pub";

fn read_key_file(path: &Path) -> Option<String> {
    let text = std::fs::read_to_string(path).ok()?;
    let trimmed = text.trim();
    (!trimmed.is_empty()).then(|| trimmed.to_string())
}

#[cfg(debug_assertions)]
pub fn read_dev_public_key() -> Option<String> {
    read_key_file(&Path::new(env!("CARGO_MANIFEST_DIR")).join(DEV_PUBLIC_KEY_RELATIVE_PATH))
}

/// Release builds: there is no dev key, whatever files exist.
#[cfg(not(debug_assertions))]
pub fn read_dev_public_key() -> Option<String> {
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_and_trims_the_key_file_and_ignores_missing_or_empty_files() {
        let directory = tempfile::tempdir().expect("tempdir");
        let key_file = directory.path().join("dev.pub");
        assert_eq!(read_key_file(&key_file), None);
        std::fs::write(&key_file, "  abc=\n").expect("write");
        assert_eq!(read_key_file(&key_file).as_deref(), Some("abc="));
        std::fs::write(&key_file, "\n").expect("write");
        assert_eq!(read_key_file(&key_file), None);
    }
}
