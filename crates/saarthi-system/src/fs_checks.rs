//! The portable checks (created, renamed, exists, deleted), with the same semantics as
//! `MockAdapter` in packages/platform/src/mock-adapter.ts. Absolute paths never appear in results.

use crate::file_activity::{FileActivityLog, FsRecord};
use crate::folders::{folder_id, location_id, KnownFolderPaths};
use crate::template::{fill_template, has_placeholder};
use saarthi_contracts::{CheckContext, CheckResult, CheckSpec, FolderLocation, FsChange, ItemType, KnownFolder};
use std::collections::BTreeMap;
use std::path::{Component, Path, PathBuf};

pub fn item_type_id(item_type: ItemType) -> String {
    serde_json::to_value(item_type).ok().and_then(|value| value.as_str().map(str::to_owned)).unwrap_or_default()
}

/// `Some(result)` for the four portable kinds, `None` for kinds that need the OS UI.
pub fn evaluate_file_check(log: &FileActivityLog, check: &CheckSpec, context: &CheckContext) -> Option<CheckResult> {
    match check {
        CheckSpec::Created { in_folder, item_type, capture_as } => {
            Some(created_result(&log.records(), *in_folder, *item_type, capture_as.as_deref(), context.step_started_at))
        }
        CheckSpec::Renamed { in_folder, item_type, capture_as } => {
            Some(renamed_result(&log.records(), *in_folder, *item_type, capture_as.as_deref(), context.step_started_at))
        }
        CheckSpec::Exists { in_folder, name, item_type } => {
            Some(item_presence_result(log.folders(), *in_folder, name, *item_type, context, Presence::MustExist))
        }
        CheckSpec::Deleted { in_folder, name, item_type } => {
            Some(item_presence_result(log.folders(), *in_folder, name, *item_type, context, Presence::MustBeAbsent))
        }
        _ => None,
    }
}

fn capture(capture_as: Option<&str>, value: &str) -> Option<BTreeMap<String, String>> {
    capture_as.map(|key| BTreeMap::from([(key.to_owned(), value.to_owned())]))
}

fn passing(capture_as: Option<&str>, value: &str) -> CheckResult {
    CheckResult { captured: capture(capture_as, value), ..CheckResult::pass() }
}

fn fresh_records(records: &[FsRecord], change: FsChange, item_type: ItemType, started_at: u64) -> Vec<&FsRecord> {
    records.iter().filter(|record| record.change == change && record.item_type == item_type && record.at >= started_at).collect()
}

pub fn created_result(records: &[FsRecord], folder: KnownFolder, item_type: ItemType, capture_as: Option<&str>, started_at: u64) -> CheckResult {
    let fresh = fresh_records(records, FsChange::Created, item_type, started_at);
    if let Some(latest) = fresh.iter().rev().find(|record| record.location == FolderLocation::Known(folder)) {
        return passing(capture_as, &latest.name);
    }
    match fresh.last() {
        Some(elsewhere) => CheckResult::fail(Some(format!(
            "{} \"{}\" created in {}",
            item_type_id(elsewhere.item_type),
            elsewhere.name,
            location_id(elsewhere.location)
        ))),
        None => CheckResult::fail(Some("nothing created".to_owned())),
    }
}

pub fn renamed_result(records: &[FsRecord], folder: KnownFolder, item_type: ItemType, capture_as: Option<&str>, started_at: u64) -> CheckResult {
    let fresh = fresh_records(records, FsChange::Renamed, item_type, started_at);
    match fresh.iter().rev().find(|record| record.location == FolderLocation::Known(folder)) {
        Some(latest) => passing(capture_as, &latest.name),
        None => CheckResult::fail(Some(format!("nothing renamed in {}", folder_id(folder)))),
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Presence {
    MustExist,
    MustBeAbsent,
}

fn item_presence_result(
    folders: &KnownFolderPaths,
    folder: KnownFolder,
    name_template: &str,
    item_type: ItemType,
    context: &CheckContext,
    wanted: Presence,
) -> CheckResult {
    let name = fill_template(name_template, &context.vars);
    if has_placeholder(&name) {
        return CheckResult::unknown("name has an unfilled variable");
    }
    let Some(folder_path) = folders.path(folder) else {
        return CheckResult::unknown(format!("{} folder not available", folder_id(folder)));
    };
    let present = item_exists(folder_path, &name, item_type);
    match (wanted, present) {
        (Presence::MustExist, true) | (Presence::MustBeAbsent, false) => CheckResult::pass(),
        (Presence::MustExist, false) => CheckResult::fail(Some(format!("{name} not found in {}", folder_id(folder)))),
        (Presence::MustBeAbsent, true) => CheckResult::fail(Some(format!("{name} still in {}", folder_id(folder)))),
    }
}

/// `name` comes from content or from what the learner typed; it must stay a single entry name so a
/// check can never look outside the folder it was asked about.
fn single_entry_path(folder_path: &Path, name: &str) -> Option<PathBuf> {
    let mut components = Path::new(name).components();
    match (components.next(), components.next()) {
        (Some(Component::Normal(entry)), None) => Some(folder_path.join(entry)),
        _ => None,
    }
}

fn item_exists(folder_path: &Path, name: &str, item_type: ItemType) -> bool {
    let Some(path) = single_entry_path(folder_path, name) else { return false };
    std::fs::symlink_metadata(&path).is_ok_and(|metadata| (item_type == ItemType::Folder) == metadata.is_dir())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::{sandbox, wait_for};
    use saarthi_contracts::{CheckStatus, Lang};

    fn context(started_at: u64, vars: &[(&str, &str)]) -> CheckContext {
        CheckContext {
            vars: vars.iter().map(|(name, value)| (name.to_string(), value.to_string())).collect(),
            step_started_at: started_at,
            lang: Lang::En,
        }
    }

    fn record(change: FsChange, item_type: ItemType, location: KnownFolder, name: &str, at: u64) -> FsRecord {
        FsRecord { change, item_type, location: FolderLocation::Known(location), name: name.to_owned(), at }
    }

    #[test]
    fn created_passes_with_the_most_recent_name_in_the_folder() {
        let records = [
            record(FsChange::Created, ItemType::Folder, KnownFolder::Documents, "Old", 50),
            record(FsChange::Created, ItemType::Folder, KnownFolder::Documents, "First", 150),
            record(FsChange::Created, ItemType::Folder, KnownFolder::Documents, "Second", 160),
        ];
        let result = created_result(&records, KnownFolder::Documents, ItemType::Folder, Some("folderName"), 100);
        assert_eq!(result.status, CheckStatus::Pass);
        assert_eq!(result.captured.expect("captured").get("folderName").map(String::as_str), Some("Second"));
    }

    #[test]
    fn created_elsewhere_fails_and_says_where() {
        let records = [record(FsChange::Created, ItemType::Folder, KnownFolder::Desktop, "Photos", 150)];
        let result = created_result(&records, KnownFolder::Documents, ItemType::Folder, None, 100);
        assert_eq!(result.status, CheckStatus::Fail);
        assert_eq!(result.observed.as_deref(), Some("folder \"Photos\" created in desktop"));
    }

    #[test]
    fn created_before_the_step_or_of_the_wrong_type_is_nothing() {
        let records = [
            record(FsChange::Created, ItemType::Folder, KnownFolder::Documents, "Early", 99),
            record(FsChange::Created, ItemType::File, KnownFolder::Documents, "a.txt", 150),
        ];
        let result = created_result(&records, KnownFolder::Documents, ItemType::Folder, None, 100);
        assert_eq!(result.observed.as_deref(), Some("nothing created"));
    }

    #[test]
    fn renamed_passes_with_the_new_name() {
        let records = [record(FsChange::Renamed, ItemType::File, KnownFolder::Documents, "new.txt", 150)];
        let result = renamed_result(&records, KnownFolder::Documents, ItemType::File, Some("newName"), 100);
        assert_eq!(result.captured.expect("captured").get("newName").map(String::as_str), Some("new.txt"));
        let none = renamed_result(&records, KnownFolder::Desktop, ItemType::File, None, 100);
        assert_eq!(none.observed.as_deref(), Some("nothing renamed in desktop"));
    }

    #[test]
    fn exists_and_deleted_read_the_disk_with_filled_variables() {
        let sandbox = sandbox();
        let log = FileActivityLog::start(sandbox.folders.clone());
        let documents = sandbox.folders.path(KnownFolder::Documents).expect("documents").to_path_buf();
        std::fs::create_dir(documents.join("Photos")).expect("mkdir");
        let exists = CheckSpec::Exists { in_folder: KnownFolder::Documents, name: "${folderName}".into(), item_type: ItemType::Folder };
        let deleted = CheckSpec::Deleted { in_folder: KnownFolder::Documents, name: "${folderName}".into(), item_type: ItemType::Folder };
        let vars = context(0, &[("folderName", "Photos")]);
        assert_eq!(evaluate_file_check(&log, &exists, &vars).expect("fs check").status, CheckStatus::Pass);
        let still_there = evaluate_file_check(&log, &deleted, &vars).expect("fs check");
        assert_eq!(still_there.observed.as_deref(), Some("Photos still in documents"));
        std::fs::remove_dir(documents.join("Photos")).expect("rmdir");
        assert_eq!(evaluate_file_check(&log, &deleted, &vars).expect("fs check").status, CheckStatus::Pass);
        let missing = evaluate_file_check(&log, &exists, &vars).expect("fs check");
        assert_eq!(missing.observed.as_deref(), Some("Photos not found in documents"));
    }

    #[test]
    fn a_file_is_not_a_folder_and_unfilled_variables_are_unknown() {
        let sandbox = sandbox();
        let log = FileActivityLog::start(sandbox.folders.clone());
        let documents = sandbox.folders.path(KnownFolder::Documents).expect("documents").to_path_buf();
        std::fs::write(documents.join("a.txt"), "x").expect("write");
        let as_folder = CheckSpec::Exists { in_folder: KnownFolder::Documents, name: "a.txt".into(), item_type: ItemType::Folder };
        assert_eq!(evaluate_file_check(&log, &as_folder, &context(0, &[])).expect("fs check").status, CheckStatus::Fail);
        let unfilled = CheckSpec::Exists { in_folder: KnownFolder::Documents, name: "${missing}".into(), item_type: ItemType::File };
        assert_eq!(evaluate_file_check(&log, &unfilled, &context(0, &[])).expect("fs check").status, CheckStatus::Unknown);
    }

    #[test]
    fn names_cannot_escape_the_folder() {
        let sandbox = sandbox();
        let log = FileActivityLog::start(sandbox.folders.clone());
        let escape = CheckSpec::Exists { in_folder: KnownFolder::Documents, name: "../Desktop".into(), item_type: ItemType::Folder };
        assert_eq!(evaluate_file_check(&log, &escape, &context(0, &[])).expect("fs check").status, CheckStatus::Fail);
    }

    #[test]
    fn created_check_end_to_end_with_real_events() {
        let sandbox = sandbox();
        let log = FileActivityLog::start(sandbox.folders.clone());
        let started_at = crate::file_activity::now_ms();
        let documents = sandbox.folders.path(KnownFolder::Documents).expect("documents").to_path_buf();
        std::fs::create_dir(documents.join("Photos")).expect("mkdir");
        let check = CheckSpec::Created { in_folder: KnownFolder::Documents, item_type: ItemType::Folder, capture_as: Some("folderName".into()) };
        let result = wait_for(|| evaluate_file_check(&log, &check, &context(started_at, &[])).filter(|result| result.status == CheckStatus::Pass));
        assert_eq!(result.captured.expect("captured").get("folderName").map(String::as_str), Some("Photos"));
    }

    #[test]
    fn ui_kinds_are_not_file_checks() {
        let sandbox = sandbox();
        let log = FileActivityLog::start(sandbox.folders.clone());
        assert!(evaluate_file_check(&log, &CheckSpec::AskLearner, &context(0, &[])).is_none());
    }
}
