//! Rust mirror of the TypeScript contracts in `packages/core/src/types.ts` and `update-types.ts`.
//!
//! OWNED BY THE ARCHITECT/REVIEWER. The JSON shape of every type here MUST equal its TypeScript
//! twin, because values cross the Tauri IPC boundary as JSON. `fixtures/*.json` are shared by the
//! Rust tests and the TypeScript tests to prove both sides agree.
//!
//! Absolute file paths never leave the Rust side: the UI only ever sees known-folder ids and names.

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

// ---------------------------------------------------------------------------------------------
// Shared values
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Lang {
    En,
    Hi,
    /// Hindi-English in Latin script; spoken by the Hindi voice after conversion to Devanagari.
    Hinglish,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LocalizedText {
    pub en: String,
    pub hi: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hinglish: Option<String>,
}

impl LocalizedText {
    /// The text for `lang`, falling back to English when that language is missing or empty.
    pub fn get(&self, lang: Lang) -> &str {
        let chosen = match lang {
            Lang::En => Some(self.en.as_str()),
            Lang::Hi => Some(self.hi.as_str()),
            Lang::Hinglish => self.hinglish.as_deref(),
        };
        chosen.filter(|text| !text.trim().is_empty()).unwrap_or(&self.en)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum OsId {
    Windows11,
    Linux,
    Macos,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum KnownFolder {
    Documents,
    Desktop,
    Downloads,
    Pictures,
    Home,
}

impl KnownFolder {
    pub const ALL: [KnownFolder; 5] = [
        KnownFolder::Documents,
        KnownFolder::Desktop,
        KnownFolder::Downloads,
        KnownFolder::Pictures,
        KnownFolder::Home,
    ];
}

/// Where a file-system change happened: a known folder, or anywhere else.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(untagged)]
pub enum FolderLocation {
    Known(KnownFolder),
    Other(OtherLocation),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum OtherLocation {
    Other,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ItemType {
    File,
    Folder,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct ScreenRect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct UiTarget {
    /// Normalised accessibility role: "button" | "menuitem" | "treeitem" | "edit" | "menu" | "window" | ...
    pub role: String,
    /// Visible label in each OS UI language.
    pub name: LocalizedText,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub app: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum SettingValue {
    Bool(bool),
    Number(f64),
    Text(String),
}

// ---------------------------------------------------------------------------------------------
// Checks (TS: CheckSpec, CheckContext, CheckResult)
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum CheckSpec {
    AppActive {
        app: String,
    },
    FolderShowing {
        app: String,
        folder: KnownFolder,
    },
    UiVisible {
        target: UiTarget,
    },
    Created {
        #[serde(rename = "in")]
        in_folder: KnownFolder,
        #[serde(rename = "itemType")]
        item_type: ItemType,
        #[serde(rename = "captureAs", default, skip_serializing_if = "Option::is_none")]
        capture_as: Option<String>,
    },
    Exists {
        #[serde(rename = "in")]
        in_folder: KnownFolder,
        name: String,
        #[serde(rename = "itemType")]
        item_type: ItemType,
    },
    Selected {
        #[serde(rename = "in")]
        in_folder: KnownFolder,
        #[serde(rename = "itemType")]
        item_type: ItemType,
        #[serde(rename = "captureAs", default, skip_serializing_if = "Option::is_none")]
        capture_as: Option<String>,
    },
    Renamed {
        #[serde(rename = "in")]
        in_folder: KnownFolder,
        #[serde(rename = "itemType")]
        item_type: ItemType,
        #[serde(rename = "captureAs", default, skip_serializing_if = "Option::is_none")]
        capture_as: Option<String>,
    },
    Deleted {
        #[serde(rename = "in")]
        in_folder: KnownFolder,
        name: String,
        #[serde(rename = "itemType")]
        item_type: ItemType,
    },
    Setting {
        key: String,
        equals: SettingValue,
    },
    AskLearner,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CheckContext {
    pub vars: BTreeMap<String, String>,
    /// Milliseconds since the Unix epoch.
    pub step_started_at: u64,
    pub lang: Lang,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CheckStatus {
    Pass,
    Fail,
    Unknown,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CheckResult {
    pub status: CheckStatus,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub captured: Option<BTreeMap<String, String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub observed: Option<String>,
}

impl CheckResult {
    pub fn pass() -> Self {
        Self { status: CheckStatus::Pass, captured: None, observed: None }
    }
    pub fn fail(observed: Option<String>) -> Self {
        Self { status: CheckStatus::Fail, captured: None, observed }
    }
    pub fn unknown(observed: impl Into<String>) -> Self {
        Self { status: CheckStatus::Unknown, captured: None, observed: Some(observed.into()) }
    }
}

// ---------------------------------------------------------------------------------------------
// System events (TS: SystemEvent) — emitted to the UI as the Tauri event "system-event"
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FsChange {
    Created,
    Deleted,
    Renamed,
    Modified,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum SystemEvent {
    Fs {
        change: FsChange,
        #[serde(rename = "itemType")]
        item_type: ItemType,
        #[serde(rename = "in")]
        in_folder: FolderLocation,
        name: String,
        at: u64,
    },
    AppActive {
        app: String,
        at: u64,
    },
    LearnerInput {
        at: u64,
    },
}

pub const SYSTEM_EVENT_NAME: &str = "system-event";

/// The OS-specific side of the adapter. One implementation per OS; the Tauri shell owns one.
/// Mirrors TS `SystemAdapter` (subscribe = a channel the shell forwards as Tauri events).
pub trait SystemWatcher: Send + Sync {
    fn os(&self) -> OsId;
    fn evaluate(&self, check: &CheckSpec, context: &CheckContext) -> CheckResult;
    /// Physical-pixel screen rectangle of a UI element, or None.
    fn locate(&self, target: &UiTarget, lang: Lang) -> Option<ScreenRect>;
    /// Start watching; events are sent until the receiver is dropped.
    fn subscribe(&self, sender: std::sync::mpsc::Sender<SystemEvent>);
}

// ---------------------------------------------------------------------------------------------
// Learner store (TS: LearnerStore). Profiles and memory items are opaque JSON to Rust:
// the TS side owns their shape; Rust only needs ids for indexing and deletion.
// ---------------------------------------------------------------------------------------------

#[derive(Debug, thiserror::Error)]
pub enum StoreError {
    #[error("storage error: {0}")]
    Storage(String),
    #[error("encryption error: {0}")]
    Crypto(String),
    #[error("invalid data: {0}")]
    Invalid(String),
}

pub trait LearnerStore: Send + Sync {
    /// Each profile is the TS `LearnerProfile` JSON; must contain a string "id".
    fn list_profiles(&self) -> Result<Vec<serde_json::Value>, StoreError>;
    fn save_profile(&self, profile: &serde_json::Value) -> Result<(), StoreError>;
    /// Deletes the profile and all its memory in one transaction.
    fn delete_profile(&self, learner_id: &str) -> Result<(), StoreError>;
    /// The TS `MemoryRecord` JSON; must contain string "id", "learnerId", "at".
    fn append_memory(&self, record: &serde_json::Value) -> Result<(), StoreError>;
    /// Ordered by "at" ascending.
    fn list_memory(&self, learner_id: &str) -> Result<Vec<serde_json::Value>, StoreError>;
    fn delete_memory(&self, learner_id: &str, record_id: &str) -> Result<(), StoreError>;
    fn delete_all_memory(&self, learner_id: &str) -> Result<(), StoreError>;
}

// ---------------------------------------------------------------------------------------------
// Update packs (TS: update-types.ts)
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PackKind {
    Content,
    App,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PackFile {
    /// POSIX relative path under `files/`.
    pub path: String,
    /// Lowercase hex SHA-256 of the file bytes.
    pub sha256: String,
    pub size: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PackManifest {
    pub format: u32,
    pub kind: PackKind,
    pub id: String,
    pub version: String,
    pub min_app_version: String,
    pub key_id: String,
    pub created_at: String,
    pub files: Vec<PackFile>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub notes: Option<LocalizedText>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub installer: Option<String>,
}

/// What is installed right now (TS `InstalledVersions`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledVersions {
    pub app: String,
    pub content: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub previous_content: Option<String>,
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde::de::DeserializeOwned;

    /// Every fixture value parses, and serialising it back yields the same typed value
    /// (compared typed, so 50 and 50.0 are equal like they are in JavaScript).
    fn assert_round_trips<T: DeserializeOwned + Serialize + PartialEq + std::fmt::Debug>(text: &str) {
        let parsed: Vec<T> = serde_json::from_str(text).expect("fixture parses");
        let reserialised = serde_json::to_string(&parsed).expect("serialises");
        let reparsed: Vec<T> = serde_json::from_str(&reserialised).expect("reparses");
        assert_eq!(parsed, reparsed);
        let original_keys: serde_json::Value = serde_json::from_str(text).expect("valid json");
        let written_keys: serde_json::Value = serde_json::from_str(&reserialised).expect("valid json");
        assert_eq!(key_paths(&original_keys), key_paths(&written_keys), "field names must match TS");
    }

    fn key_paths(value: &serde_json::Value) -> Vec<String> {
        let mut paths = Vec::new();
        collect_key_paths(value, String::new(), &mut paths);
        paths
    }

    fn collect_key_paths(value: &serde_json::Value, prefix: String, paths: &mut Vec<String>) {
        match value {
            serde_json::Value::Object(map) => {
                for (key, child) in map {
                    let path = format!("{prefix}/{key}");
                    paths.push(path.clone());
                    collect_key_paths(child, path, paths);
                }
            }
            serde_json::Value::Array(items) => {
                for (position, child) in items.iter().enumerate() {
                    collect_key_paths(child, format!("{prefix}[{position}]"), paths);
                }
            }
            _ => {}
        }
    }

    #[test]
    fn check_specs_fixture_round_trips() {
        assert_round_trips::<CheckSpec>(include_str!("../fixtures/check-specs.json"));
    }

    #[test]
    fn system_events_fixture_round_trips() {
        assert_round_trips::<SystemEvent>(include_str!("../fixtures/system-events.json"));
    }

    #[test]
    fn pack_manifests_fixture_round_trips() {
        assert_round_trips::<PackManifest>(include_str!("../fixtures/pack-manifests.json"));
    }

    #[test]
    fn check_results_fixture_round_trips() {
        assert_round_trips::<CheckResult>(include_str!("../fixtures/check-results.json"));
    }
}
