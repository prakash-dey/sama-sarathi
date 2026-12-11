//! The per-install data key and how it is protected at rest.
//!
//! On Windows the key file holds the key sealed by DPAPI (current-user scope). Everywhere else
//! `PlainFileKeyProtector` stores it unprotected (0600): development and tests only.

use crate::support::{storage_error, write_private_atomically};
use saarthi_contracts::StoreError;
use std::fs;
use std::path::Path;

pub const DATA_KEY_LENGTH: usize = 32;
pub type DataKey = [u8; DATA_KEY_LENGTH];

/// Extra entropy mixed into DPAPI so other applications of the same user cannot unseal our key
/// by accident. Versioned so the scheme can change later.
#[cfg(windows)]
pub const DPAPI_ENTROPY_LABEL: &str = "saarthi-learner-store-v1";

pub trait KeyProtector {
    fn protect(&self, key: &[u8]) -> Result<Vec<u8>, StoreError>;
    fn unprotect(&self, sealed: &[u8]) -> Result<Vec<u8>, StoreError>;
}

/// DEVELOPMENT AND TESTS ONLY: identity "protection". The key is stored in the clear in a
/// owner-only file. Never use this in a shipped Windows build.
pub struct PlainFileKeyProtector;

impl KeyProtector for PlainFileKeyProtector {
    fn protect(&self, key: &[u8]) -> Result<Vec<u8>, StoreError> {
        Ok(key.to_vec())
    }

    fn unprotect(&self, sealed: &[u8]) -> Result<Vec<u8>, StoreError> {
        Ok(sealed.to_vec())
    }
}

#[cfg(windows)]
pub use dpapi::DpapiKeyProtector;

#[cfg(windows)]
mod dpapi {
    use super::{KeyProtector, DPAPI_ENTROPY_LABEL};
    use saarthi_contracts::StoreError;
    use windows::Win32::Foundation::{LocalFree, HLOCAL};
    use windows::Win32::Security::Cryptography::{
        CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
    };

    /// Windows DPAPI, current-user scope: only the same Windows user on the same machine can unseal.
    pub struct DpapiKeyProtector;

    fn blob_of(bytes: &[u8]) -> Result<CRYPT_INTEGER_BLOB, StoreError> {
        let length = u32::try_from(bytes.len()).map_err(|_| StoreError::Crypto("key blob too large".to_string()))?;
        Ok(CRYPT_INTEGER_BLOB { cbData: length, pbData: bytes.as_ptr().cast_mut() })
    }

    /// Copy the DPAPI-allocated output into a Vec and free the system allocation.
    fn take_output(output: CRYPT_INTEGER_BLOB) -> Vec<u8> {
        // SAFETY: on success DPAPI returns a LocalAlloc'd buffer of `cbData` bytes at `pbData`.
        let bytes = unsafe { std::slice::from_raw_parts(output.pbData, output.cbData as usize) }.to_vec();
        // SAFETY: the buffer was allocated by DPAPI with LocalAlloc and is not used after this.
        unsafe {
            let _ = LocalFree(Some(HLOCAL(output.pbData.cast())));
        }
        bytes
    }

    impl KeyProtector for DpapiKeyProtector {
        fn protect(&self, key: &[u8]) -> Result<Vec<u8>, StoreError> {
            let input = blob_of(key)?;
            let entropy = blob_of(DPAPI_ENTROPY_LABEL.as_bytes())?;
            let mut output = CRYPT_INTEGER_BLOB::default();
            // SAFETY: all pointers refer to live blobs for the duration of the call.
            unsafe {
                CryptProtectData(&input, None, Some(&entropy), None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut output)
            }
            .map_err(|error| StoreError::Crypto(format!("DPAPI protect failed: {error}")))?;
            Ok(take_output(output))
        }

        fn unprotect(&self, sealed: &[u8]) -> Result<Vec<u8>, StoreError> {
            let input = blob_of(sealed)?;
            let entropy = blob_of(DPAPI_ENTROPY_LABEL.as_bytes())?;
            let mut output = CRYPT_INTEGER_BLOB::default();
            // SAFETY: all pointers refer to live blobs for the duration of the call.
            unsafe {
                CryptUnprotectData(&input, None, Some(&entropy), None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut output)
            }
            .map_err(|error| StoreError::Crypto(format!("DPAPI unprotect failed: {error}")))?;
            Ok(take_output(output))
        }
    }
}

/// Read the data key, or create it on first run: 32 random bytes, protected, written atomically.
pub fn load_or_create_data_key(key_file: &Path, protector: &dyn KeyProtector) -> Result<DataKey, StoreError> {
    if key_file.exists() {
        let sealed = fs::read(key_file).map_err(storage_error)?;
        let key_bytes = protector.unprotect(&sealed)?;
        return DataKey::try_from(key_bytes.as_slice())
            .map_err(|_| StoreError::Crypto(format!("stored data key must be {DATA_KEY_LENGTH} bytes")));
    }
    let key: DataKey = rand::random();
    write_private_atomically(key_file, &protector.protect(&key)?)?;
    Ok(key)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Reversible but visibly different from the key, so tests prove the protector is really applied.
    struct ReversingProtector;

    impl KeyProtector for ReversingProtector {
        fn protect(&self, key: &[u8]) -> Result<Vec<u8>, StoreError> {
            Ok(key.iter().rev().copied().collect())
        }
        fn unprotect(&self, sealed: &[u8]) -> Result<Vec<u8>, StoreError> {
            self.protect(sealed)
        }
    }

    #[test]
    fn first_run_creates_a_key_and_second_run_reads_the_same_one() {
        let directory = tempfile::tempdir().expect("tempdir");
        let key_file = directory.path().join("data.key");
        let created = load_or_create_data_key(&key_file, &PlainFileKeyProtector).expect("create");
        let loaded = load_or_create_data_key(&key_file, &PlainFileKeyProtector).expect("load");
        assert_eq!(created, loaded);
        assert_ne!(created, [0; DATA_KEY_LENGTH]);
    }

    #[test]
    fn the_protector_is_applied_to_the_stored_bytes() {
        let directory = tempfile::tempdir().expect("tempdir");
        let key_file = directory.path().join("data.key");
        let key = load_or_create_data_key(&key_file, &ReversingProtector).expect("create");
        let stored = fs::read(&key_file).expect("read");
        let expected: Vec<u8> = key.iter().rev().copied().collect();
        assert_eq!(stored, expected);
    }

    #[test]
    fn a_key_file_of_the_wrong_length_is_rejected() {
        let directory = tempfile::tempdir().expect("tempdir");
        let key_file = directory.path().join("data.key");
        fs::write(&key_file, b"short").expect("write");
        assert!(matches!(load_or_create_data_key(&key_file, &PlainFileKeyProtector), Err(StoreError::Crypto(_))));
    }

    #[cfg(unix)]
    #[test]
    fn the_key_file_is_owner_only_on_unix() {
        use std::os::unix::fs::PermissionsExt;
        let directory = tempfile::tempdir().expect("tempdir");
        let key_file = directory.path().join("data.key");
        load_or_create_data_key(&key_file, &PlainFileKeyProtector).expect("create");
        let mode = fs::metadata(&key_file).expect("metadata").permissions().mode();
        assert_eq!(mode & 0o777, 0o600);
    }
}
