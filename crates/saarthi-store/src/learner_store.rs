//! Learner profiles and memory in SQLite, each record's JSON sealed with AES-256-GCM.
//! Ids and timestamps stay in plaintext columns (random ids, needed for indexing and ordering);
//! everything personal lives inside the sealed blob.

use crate::crypto::{open, seal};
use crate::key::DataKey;
use crate::support::{invalid_error, storage_error};
use rusqlite::{params, Connection};
use saarthi_contracts::{LearnerStore, StoreError};
use serde_json::Value;
use std::path::Path;
use std::sync::{Mutex, MutexGuard};

/// Each entry upgrades the schema by one version; `PRAGMA user_version` records how many ran.
const MIGRATIONS: [&str; 2] = ["
    CREATE TABLE profiles (
        id TEXT PRIMARY KEY,
        sealed BLOB NOT NULL
    );
    CREATE TABLE memory (
        id TEXT NOT NULL,
        learner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        at TEXT NOT NULL,
        sealed BLOB NOT NULL,
        PRIMARY KEY (learner_id, id)
    );
    CREATE INDEX memory_by_learner_and_time ON memory (learner_id, at);
", "
    CREATE TABLE settings (
        key TEXT PRIMARY KEY,
        sealed BLOB NOT NULL
    );
"];

const PROFILE_ID_FIELD: &str = "id";
const MEMORY_ID_FIELD: &str = "id";
const MEMORY_LEARNER_FIELD: &str = "learnerId";
const MEMORY_TIME_FIELD: &str = "at";

pub struct SqliteLearnerStore {
    connection: Mutex<Connection>,
    data_key: DataKey,
}

fn profile_associated_data(profile_id: &str) -> Vec<u8> {
    format!("profile:{profile_id}").into_bytes()
}

fn memory_associated_data(learner_id: &str, record_id: &str) -> Vec<u8> {
    format!("memory:{learner_id}:{record_id}").into_bytes()
}

fn setting_associated_data(key: &str) -> Vec<u8> {
    format!("setting:{key}").into_bytes()
}

fn required_string<'value>(record: &'value Value, field: &str) -> Result<&'value str, StoreError> {
    record
        .get(field)
        .and_then(Value::as_str)
        .ok_or_else(|| invalid_error(format!("record is missing string field \"{field}\"")))
}

fn apply_migrations(connection: &mut Connection) -> Result<(), StoreError> {
    let current: usize = connection.query_row("PRAGMA user_version", [], |row| row.get(0)).map_err(storage_error)?;
    if current > MIGRATIONS.len() {
        return Err(StoreError::Storage(format!(
            "database schema version {current} is newer than this app supports ({})",
            MIGRATIONS.len()
        )));
    }
    for (index, migration) in MIGRATIONS.iter().enumerate().skip(current) {
        let transaction = connection.transaction().map_err(storage_error)?;
        transaction.execute_batch(migration).map_err(storage_error)?;
        transaction.pragma_update(None, "user_version", index + 1).map_err(storage_error)?;
        transaction.commit().map_err(storage_error)?;
    }
    Ok(())
}

impl SqliteLearnerStore {
    pub fn open(database_path: &Path, data_key: DataKey) -> Result<Self, StoreError> {
        let mut connection = Connection::open(database_path).map_err(storage_error)?;
        connection
            .pragma_update_and_check(None, "journal_mode", "WAL", |row| row.get::<_, String>(0))
            .map_err(storage_error)?;
        connection.pragma_update(None, "synchronous", "FULL").map_err(storage_error)?;
        connection.pragma_update(None, "foreign_keys", "ON").map_err(storage_error)?;
        apply_migrations(&mut connection)?;
        Ok(Self { connection: Mutex::new(connection), data_key })
    }

    fn lock(&self) -> Result<MutexGuard<'_, Connection>, StoreError> {
        self.connection.lock().map_err(|_| StoreError::Storage("database lock poisoned".to_string()))
    }

    fn seal_json(&self, value: &Value, associated_data: &[u8]) -> Result<Vec<u8>, StoreError> {
        let plaintext = serde_json::to_vec(value).map_err(|error| invalid_error(error.to_string()))?;
        seal(&self.data_key, &plaintext, associated_data)
    }

    fn open_json(&self, sealed: &[u8], associated_data: &[u8]) -> Result<Value, StoreError> {
        let plaintext = open(&self.data_key, sealed, associated_data)?;
        serde_json::from_slice(&plaintext).map_err(|error| StoreError::Storage(format!("stored record is not JSON: {error}")))
    }
}

/// Centre settings (facilitator hash, centre name, ...) live next to learner data, sealed the same way.
impl SqliteLearnerStore {
    pub fn get_setting(&self, key: &str) -> Result<Option<Value>, StoreError> {
        let sealed: Option<Vec<u8>> = {
            let connection = self.lock()?;
            let mut statement = connection.prepare("SELECT sealed FROM settings WHERE key = ?1").map_err(storage_error)?;
            let mut rows = statement.query(params![key]).map_err(storage_error)?;
            match rows.next().map_err(storage_error)? {
                Some(row) => Some(row.get(0).map_err(storage_error)?),
                None => None,
            }
        };
        sealed.map(|bytes| self.open_json(&bytes, &setting_associated_data(key))).transpose()
    }

    pub fn save_setting(&self, key: &str, value: &Value) -> Result<(), StoreError> {
        if key.is_empty() {
            return Err(invalid_error("setting key is empty"));
        }
        let sealed = self.seal_json(value, &setting_associated_data(key))?;
        self.lock()?
            .execute(
                "INSERT INTO settings (key, sealed) VALUES (?1, ?2)
                 ON CONFLICT(key) DO UPDATE SET sealed = excluded.sealed",
                params![key, sealed],
            )
            .map_err(storage_error)?;
        Ok(())
    }
}

impl LearnerStore for SqliteLearnerStore {
    fn list_profiles(&self) -> Result<Vec<Value>, StoreError> {
        let connection = self.lock()?;
        let mut statement = connection.prepare("SELECT id, sealed FROM profiles ORDER BY id").map_err(storage_error)?;
        let rows = statement
            .query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, Vec<u8>>(1)?)))
            .map_err(storage_error)?;
        let mut profiles = Vec::new();
        for row in rows {
            let (profile_id, sealed) = row.map_err(storage_error)?;
            profiles.push(self.open_json(&sealed, &profile_associated_data(&profile_id))?);
        }
        Ok(profiles)
    }

    fn save_profile(&self, profile: &Value) -> Result<(), StoreError> {
        let profile_id = required_string(profile, PROFILE_ID_FIELD)?;
        let sealed = self.seal_json(profile, &profile_associated_data(profile_id))?;
        // Upsert, not REPLACE: REPLACE deletes the row first and would cascade-delete the learner's memory.
        self.lock()?
            .execute(
                "INSERT INTO profiles (id, sealed) VALUES (?1, ?2)
                 ON CONFLICT(id) DO UPDATE SET sealed = excluded.sealed",
                params![profile_id, sealed],
            )
            .map_err(storage_error)?;
        Ok(())
    }

    fn delete_profile(&self, learner_id: &str) -> Result<(), StoreError> {
        let mut connection = self.lock()?;
        let transaction = connection.transaction().map_err(storage_error)?;
        transaction.execute("DELETE FROM memory WHERE learner_id = ?1", params![learner_id]).map_err(storage_error)?;
        transaction.execute("DELETE FROM profiles WHERE id = ?1", params![learner_id]).map_err(storage_error)?;
        transaction.commit().map_err(storage_error)
    }

    fn append_memory(&self, record: &Value) -> Result<(), StoreError> {
        let record_id = required_string(record, MEMORY_ID_FIELD)?;
        let learner_id = required_string(record, MEMORY_LEARNER_FIELD)?;
        let at = required_string(record, MEMORY_TIME_FIELD)?;
        let sealed = self.seal_json(record, &memory_associated_data(learner_id, record_id))?;
        self.lock()?
            .execute(
                "INSERT INTO memory (id, learner_id, at, sealed) VALUES (?1, ?2, ?3, ?4)
                 ON CONFLICT(learner_id, id) DO UPDATE SET at = excluded.at, sealed = excluded.sealed",
                params![record_id, learner_id, at, sealed],
            )
            .map_err(storage_error)?;
        Ok(())
    }

    fn list_memory(&self, learner_id: &str) -> Result<Vec<Value>, StoreError> {
        let connection = self.lock()?;
        let mut statement = connection
            .prepare("SELECT id, sealed FROM memory WHERE learner_id = ?1 ORDER BY at ASC, id ASC")
            .map_err(storage_error)?;
        let rows = statement
            .query_map(params![learner_id], |row| Ok((row.get::<_, String>(0)?, row.get::<_, Vec<u8>>(1)?)))
            .map_err(storage_error)?;
        let mut records = Vec::new();
        for row in rows {
            let (record_id, sealed) = row.map_err(storage_error)?;
            records.push(self.open_json(&sealed, &memory_associated_data(learner_id, &record_id))?);
        }
        Ok(records)
    }

    fn delete_memory(&self, learner_id: &str, record_id: &str) -> Result<(), StoreError> {
        self.lock()?
            .execute("DELETE FROM memory WHERE learner_id = ?1 AND id = ?2", params![learner_id, record_id])
            .map_err(storage_error)?;
        Ok(())
    }

    fn delete_all_memory(&self, learner_id: &str) -> Result<(), StoreError> {
        self.lock()?
            .execute("DELETE FROM memory WHERE learner_id = ?1", params![learner_id])
            .map_err(storage_error)?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const TEST_KEY: DataKey = [3; 32];
    const LEARNER_NAME: &str = "Savitribai Phule-Unusual";

    fn open_store(directory: &Path) -> SqliteLearnerStore {
        SqliteLearnerStore::open(&directory.join("learner.db"), TEST_KEY).expect("open store")
    }

    fn profile(id: &str, name: &str) -> Value {
        json!({ "id": id, "name": name, "lang": "hi" })
    }

    fn memory(id: &str, learner_id: &str, at: &str) -> Value {
        json!({ "id": id, "learnerId": learner_id, "at": at, "note": "learned to attach a file" })
    }

    #[test]
    fn settings_round_trip_are_sealed_and_survive_reopening() {
        let directory = tempfile::tempdir().expect("tempdir");
        {
            let store = open_store(directory.path());
            assert_eq!(store.get_setting("centre").expect("get"), None);
            store.save_setting("centre", &json!({ "centreName": "Pune Centre" })).expect("save");
            store.save_setting("centre", &json!({ "centreName": "Pune Centre 2" })).expect("update");
        }
        let reopened = open_store(directory.path());
        assert_eq!(reopened.get_setting("centre").expect("get"), Some(json!({ "centreName": "Pune Centre 2" })));
        let raw = std::fs::read(directory.path().join("learner.db")).expect("db bytes");
        assert!(!raw.windows(10).any(|window| window == b"Pune Centr"), "setting must not be stored in plaintext");
    }

    #[test]
    fn a_setting_cannot_be_moved_to_another_key() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        store.save_setting("one", &json!(1)).expect("save");
        store
            .lock()
            .expect("lock")
            .execute("UPDATE settings SET key = 'two' WHERE key = 'one'", [])
            .expect("move");
        assert!(store.get_setting("two").is_err());
    }

    #[test]
    fn profiles_and_memory_round_trip_and_survive_reopening() {
        let directory = tempfile::tempdir().expect("tempdir");
        {
            let store = open_store(directory.path());
            store.save_profile(&profile("learner-1", LEARNER_NAME)).expect("save");
            store.append_memory(&memory("memory-1", "learner-1", "2026-01-01T10:00:00Z")).expect("append");
        }
        let reopened = open_store(directory.path());
        assert_eq!(reopened.list_profiles().expect("list"), vec![profile("learner-1", LEARNER_NAME)]);
        assert_eq!(
            reopened.list_memory("learner-1").expect("memory"),
            vec![memory("memory-1", "learner-1", "2026-01-01T10:00:00Z")]
        );
    }

    #[test]
    fn saving_a_profile_again_updates_it_and_keeps_its_memory() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        store.save_profile(&profile("learner-1", "Old")).expect("save");
        store.append_memory(&memory("memory-1", "learner-1", "2026-01-01")).expect("append");
        store.save_profile(&profile("learner-1", "New")).expect("save again");
        assert_eq!(store.list_profiles().expect("list"), vec![profile("learner-1", "New")]);
        assert_eq!(store.list_memory("learner-1").expect("memory").len(), 1);
    }

    #[test]
    fn memory_is_listed_oldest_first() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        store.save_profile(&profile("learner-1", "A")).expect("save");
        for (record_id, at) in [("c", "2026-03-01"), ("a", "2026-01-01"), ("b", "2026-02-01")] {
            store.append_memory(&memory(record_id, "learner-1", at)).expect("append");
        }
        let order: Vec<String> = store
            .list_memory("learner-1")
            .expect("memory")
            .iter()
            .map(|record| record["id"].as_str().expect("id").to_string())
            .collect();
        assert_eq!(order, ["a", "b", "c"]);
    }

    #[test]
    fn deleting_a_profile_removes_its_memory_but_not_other_learners() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        for learner_id in ["learner-1", "learner-2"] {
            store.save_profile(&profile(learner_id, "Name")).expect("save");
            store.append_memory(&memory("memory-1", learner_id, "2026-01-01")).expect("append");
        }
        store.delete_profile("learner-1").expect("delete");
        assert!(store.list_memory("learner-1").expect("memory").is_empty());
        assert_eq!(store.list_memory("learner-2").expect("memory").len(), 1);
        assert_eq!(store.list_profiles().expect("list").len(), 1);
    }

    #[test]
    fn deleting_one_memory_record_keeps_the_rest() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        store.save_profile(&profile("learner-1", "A")).expect("save");
        store.append_memory(&memory("first", "learner-1", "2026-01-01")).expect("append");
        store.append_memory(&memory("second", "learner-1", "2026-01-02")).expect("append");
        store.delete_memory("learner-1", "first").expect("delete");
        let remaining = store.list_memory("learner-1").expect("memory");
        assert_eq!(remaining, vec![memory("second", "learner-1", "2026-01-02")]);
        store.delete_all_memory("learner-1").expect("delete all");
        assert!(store.list_memory("learner-1").expect("memory").is_empty());
        assert_eq!(store.list_profiles().expect("list").len(), 1);
    }

    #[test]
    fn records_missing_required_fields_are_invalid() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        assert!(matches!(store.save_profile(&json!({ "name": "no id" })), Err(StoreError::Invalid(_))));
        assert!(matches!(store.save_profile(&json!({ "id": 5 })), Err(StoreError::Invalid(_))));
        for broken in [
            json!({ "learnerId": "l", "at": "t" }),
            json!({ "id": "m", "at": "t" }),
            json!({ "id": "m", "learnerId": "l" }),
            json!({ "id": "m", "learnerId": "l", "at": 7 }),
        ] {
            assert!(matches!(store.append_memory(&broken), Err(StoreError::Invalid(_))), "{broken}");
        }
    }

    #[test]
    fn memory_for_an_unknown_learner_is_rejected() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        assert!(store.append_memory(&memory("m", "nobody", "2026-01-01")).is_err());
    }

    #[test]
    fn personal_data_never_appears_in_plaintext_in_the_database_files() {
        let directory = tempfile::tempdir().expect("tempdir");
        {
            let store = open_store(directory.path());
            store.save_profile(&profile("learner-1", LEARNER_NAME)).expect("save");
            store.append_memory(&memory("memory-1", "learner-1", "2026-01-01")).expect("append");
        }
        // Read every file SQLite wrote (database, write-ahead log), so the test holds whether or not
        // the log was already checkpointed.
        for entry in std::fs::read_dir(directory.path()).expect("read dir") {
            let bytes = std::fs::read(entry.expect("entry").path()).expect("read file");
            let text = String::from_utf8_lossy(&bytes);
            assert!(!text.contains(LEARNER_NAME));
            assert!(!text.contains("attach a file"));
        }
    }

    #[test]
    fn a_ciphertext_moved_to_another_row_cannot_be_read() {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = open_store(directory.path());
        store.save_profile(&profile("learner-1", "One")).expect("save");
        store.save_profile(&profile("learner-2", "Two")).expect("save");
        store
            .lock()
            .expect("lock")
            .execute("UPDATE profiles SET sealed = (SELECT sealed FROM profiles WHERE id = 'learner-1') WHERE id = 'learner-2'", [])
            .expect("swap");
        assert!(matches!(store.list_profiles(), Err(StoreError::Crypto(_))));
    }

    #[test]
    fn a_database_from_a_newer_schema_is_refused() {
        let directory = tempfile::tempdir().expect("tempdir");
        let database_path = directory.path().join("learner.db");
        Connection::open(&database_path).expect("open").pragma_update(None, "user_version", 99).expect("set version");
        assert!(SqliteLearnerStore::open(&database_path, TEST_KEY).is_err());
    }

    #[test]
    fn the_wrong_key_cannot_read_existing_data() {
        let directory = tempfile::tempdir().expect("tempdir");
        open_store(directory.path()).save_profile(&profile("learner-1", "One")).expect("save");
        let other_key_store = SqliteLearnerStore::open(&directory.path().join("learner.db"), [4; 32]).expect("open");
        assert!(other_key_store.list_profiles().is_err());
    }
}
