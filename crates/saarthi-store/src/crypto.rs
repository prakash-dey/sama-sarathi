//! AES-256-GCM sealing of individual records. Layout of a sealed value: 12-byte random nonce, then
//! ciphertext with the 16-byte tag appended. The associated data binds a ciphertext to its row so
//! it cannot be copied to another row.

use crate::key::DataKey;
use aes_gcm::aead::{Aead, KeyInit, Payload};
use aes_gcm::{Aes256Gcm, Key, Nonce};
use saarthi_contracts::StoreError;

pub const NONCE_LENGTH: usize = 12;

fn cipher_for(key: &DataKey) -> Aes256Gcm {
    Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(key))
}

pub fn seal(key: &DataKey, plaintext: &[u8], associated_data: &[u8]) -> Result<Vec<u8>, StoreError> {
    let nonce_bytes: [u8; NONCE_LENGTH] = rand::random();
    let ciphertext = cipher_for(key)
        .encrypt(Nonce::from_slice(&nonce_bytes), Payload { msg: plaintext, aad: associated_data })
        .map_err(|_| StoreError::Crypto("encryption failed".to_string()))?;
    let mut sealed = Vec::with_capacity(NONCE_LENGTH + ciphertext.len());
    sealed.extend_from_slice(&nonce_bytes);
    sealed.extend_from_slice(&ciphertext);
    Ok(sealed)
}

pub fn open(key: &DataKey, sealed: &[u8], associated_data: &[u8]) -> Result<Vec<u8>, StoreError> {
    if sealed.len() < NONCE_LENGTH {
        return Err(StoreError::Crypto("sealed value is too short".to_string()));
    }
    let (nonce_bytes, ciphertext) = sealed.split_at(NONCE_LENGTH);
    cipher_for(key)
        .decrypt(Nonce::from_slice(nonce_bytes), Payload { msg: ciphertext, aad: associated_data })
        .map_err(|_| StoreError::Crypto("decryption failed (wrong key, wrong row or tampered data)".to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    const TEST_KEY: DataKey = [7; 32];

    #[test]
    fn round_trip_returns_the_plaintext() {
        let sealed = seal(&TEST_KEY, b"hello Asha", b"profile:1").expect("seal");
        assert_eq!(open(&TEST_KEY, &sealed, b"profile:1").expect("open"), b"hello Asha");
    }

    #[test]
    fn sealing_twice_uses_different_nonces() {
        let first = seal(&TEST_KEY, b"same", b"ad").expect("seal");
        let second = seal(&TEST_KEY, b"same", b"ad").expect("seal");
        assert_ne!(first, second);
    }

    #[test]
    fn tampered_ciphertext_is_rejected() {
        let mut sealed = seal(&TEST_KEY, b"secret", b"ad").expect("seal");
        let last = sealed.len() - 1;
        sealed[last] ^= 1;
        assert!(matches!(open(&TEST_KEY, &sealed, b"ad"), Err(StoreError::Crypto(_))));
    }

    #[test]
    fn wrong_associated_data_is_rejected() {
        let sealed = seal(&TEST_KEY, b"secret", b"profile:1").expect("seal");
        assert!(matches!(open(&TEST_KEY, &sealed, b"profile:2"), Err(StoreError::Crypto(_))));
    }

    #[test]
    fn wrong_key_is_rejected() {
        let sealed = seal(&TEST_KEY, b"secret", b"ad").expect("seal");
        assert!(open(&[8; 32], &sealed, b"ad").is_err());
    }

    #[test]
    fn truncated_value_is_rejected() {
        assert!(open(&TEST_KEY, &[0; 5], b"ad").is_err());
    }
}
