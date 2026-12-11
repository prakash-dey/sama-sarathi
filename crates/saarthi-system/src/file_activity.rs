//! A bounded, time-stamped log of created / renamed / deleted items in the known folders, fed by
//! `notify`. File checks read this log; subscribers get each change as a `SystemEvent::Fs`.

use crate::broadcaster::EventBroadcaster;
use crate::folders::KnownFolderPaths;
use crate::ignore_rules::IgnoreRules;
use notify::event::{ModifyKind, RenameMode};
use notify::{Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use saarthi_contracts::{FolderLocation, FsChange, ItemType, OtherLocation, SystemEvent};
use std::collections::{HashMap, VecDeque};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

/// Enough for any one task; older events cannot matter because a step lasts minutes, not hours.
pub const MAX_HISTORY_EVENTS: usize = 500;
pub const MAX_HISTORY_AGE_MS: u64 = 30 * 60 * 1000;
/// A rename arrives as a "from" and a "to" event; they must follow each other this closely.
pub const RENAME_PAIR_WINDOW_MS: u64 = 250;
/// Some back ends report the same rename twice (from/to and then both paths).
const DUPLICATE_RENAME_WINDOW_MS: u64 = 100;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FsRecord {
    pub change: FsChange,
    pub item_type: ItemType,
    pub location: FolderLocation,
    pub name: String,
    /// Milliseconds since the Unix epoch.
    pub at: u64,
}

pub fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|elapsed| elapsed.as_millis() as u64).unwrap_or(0)
}

#[derive(Clone, Default)]
struct History {
    records: Arc<Mutex<VecDeque<FsRecord>>>,
}

impl History {
    fn push(&self, record: FsRecord) {
        let Ok(mut records) = self.records.lock() else { return };
        let oldest_allowed = record.at.saturating_sub(MAX_HISTORY_AGE_MS);
        records.push_back(record);
        while records.len() > MAX_HISTORY_EVENTS || records.front().is_some_and(|oldest| oldest.at < oldest_allowed) {
            records.pop_front();
        }
    }

    fn snapshot(&self) -> Vec<FsRecord> {
        self.records.lock().map(|records| records.iter().cloned().collect()).unwrap_or_default()
    }

    fn last(&self) -> Option<FsRecord> {
        self.records.lock().ok().and_then(|records| records.back().cloned())
    }
}

struct PendingRenameSource {
    path: PathBuf,
    item_type: ItemType,
    at: u64,
}

/// Turns raw `notify` events into log records. Kept separate from threading so it can be tested
/// with synthetic events and an explicit clock.
struct ActivityRecorder {
    folders: KnownFolderPaths,
    ignore: IgnoreRules,
    item_types: HashMap<PathBuf, ItemType>,
    pending_rename_source: Option<PendingRenameSource>,
    history: History,
    broadcaster: EventBroadcaster,
}

impl ActivityRecorder {
    fn new(folders: KnownFolderPaths, history: History, broadcaster: EventBroadcaster) -> Self {
        let mut recorder = Self {
            folders,
            ignore: IgnoreRules::bundled(),
            item_types: HashMap::new(),
            pending_rename_source: None,
            history,
            broadcaster,
        };
        recorder.snapshot_known_folders();
        recorder
    }

    /// Remembers which entries are folders so a later delete knows what was deleted.
    fn snapshot_known_folders(&mut self) {
        let directories: Vec<PathBuf> = self.folders.iter().map(|(_, path)| path.to_path_buf()).collect();
        for directory in directories {
            let Ok(entries) = std::fs::read_dir(&directory) else { continue };
            for entry in entries.flatten() {
                if let Ok(file_type) = entry.file_type() {
                    self.item_types.insert(entry.path(), item_type_of(file_type.is_dir()));
                }
            }
        }
    }

    fn handle(&mut self, event: Event, now: u64) {
        self.flush_expired_rename_source(now);
        match event.kind {
            EventKind::Create(_) => {
                for path in &event.paths {
                    self.record_created(path, now);
                }
            }
            EventKind::Remove(_) => {
                for path in &event.paths {
                    self.record_deleted(path, now);
                }
            }
            EventKind::Modify(ModifyKind::Name(mode)) => self.handle_rename_part(mode, &event.paths, now),
            _ => {}
        }
    }

    /// `RenameMode::Any` / `Other` (macOS) do not say which side a path is, so they are not
    /// interpreted: a rename is only recorded when notify says it is one.
    fn handle_rename_part(&mut self, mode: RenameMode, paths: &[PathBuf], now: u64) {
        match (mode, paths) {
            (RenameMode::From, [from, ..]) => {
                self.resolve_pending_rename_source_as_deleted(now);
                let item_type = self.item_types.get(from).copied().unwrap_or(ItemType::File);
                self.pending_rename_source = Some(PendingRenameSource { path: from.clone(), item_type, at: now });
            }
            (RenameMode::To, [to, ..]) => match self.take_rename_source_for(to, now) {
                Some(source) => self.record_renamed(&source.path, to, now),
                None => self.record_created(to, now),
            },
            (RenameMode::Both, [from, to, ..]) => self.record_renamed(from, to, now),
            _ => {}
        }
    }

    fn take_rename_source_for(&mut self, target: &Path, now: u64) -> Option<PendingRenameSource> {
        let source = self.pending_rename_source.take()?;
        let same_folder = source.path.parent() == target.parent();
        let in_time = now.saturating_sub(source.at) <= RENAME_PAIR_WINDOW_MS;
        if same_folder && in_time {
            return Some(source);
        }
        // Moved from elsewhere: the source left its folder, which is a deletion there.
        self.record_deleted_with_type(&source.path, source.item_type, now);
        None
    }

    /// A "from" with no matching "to" means the item left the folder.
    fn flush_expired_rename_source(&mut self, now: u64) {
        let expired = self.pending_rename_source.as_ref().is_some_and(|source| now.saturating_sub(source.at) > RENAME_PAIR_WINDOW_MS);
        if expired {
            self.resolve_pending_rename_source_as_deleted(now);
        }
    }

    fn resolve_pending_rename_source_as_deleted(&mut self, now: u64) {
        if let Some(source) = self.pending_rename_source.take() {
            self.record_deleted_with_type(&source.path, source.item_type, now);
        }
    }

    fn record_created(&mut self, path: &Path, now: u64) {
        let item_type = self.type_on_disk(path).or_else(|| self.item_types.get(path).copied()).unwrap_or(ItemType::File);
        self.item_types.insert(path.to_path_buf(), item_type);
        self.record(FsChange::Created, item_type, path, now);
    }

    fn record_deleted(&mut self, path: &Path, now: u64) {
        let item_type = self.item_types.get(path).copied().unwrap_or(ItemType::File);
        self.record_deleted_with_type(path, item_type, now);
    }

    fn record_deleted_with_type(&mut self, path: &Path, item_type: ItemType, now: u64) {
        self.item_types.remove(path);
        self.record(FsChange::Deleted, item_type, path, now);
    }

    fn record_renamed(&mut self, from: &Path, to: &Path, now: u64) {
        let item_type = self.item_types.remove(from).or_else(|| self.type_on_disk(to)).unwrap_or(ItemType::File);
        self.item_types.insert(to.to_path_buf(), item_type);
        if self.is_duplicate_rename(to, now) {
            return;
        }
        if self.ignore.is_ignored(&file_name_of(from)) && !self.ignore.is_ignored(&file_name_of(to)) {
            // Scratch file renamed to its real name: that is how applications "create" a saved file.
            self.record(FsChange::Created, item_type, to, now);
        } else {
            self.record(FsChange::Renamed, item_type, to, now);
        }
    }

    fn is_duplicate_rename(&self, to: &Path, now: u64) -> bool {
        let name = file_name_of(to);
        let location = self.folders.locate_path(to);
        self.history.last().is_some_and(|last| {
            last.change == FsChange::Renamed && last.name == name && last.location == location && now.saturating_sub(last.at) <= DUPLICATE_RENAME_WINDOW_MS
        })
    }

    fn type_on_disk(&self, path: &Path) -> Option<ItemType> {
        std::fs::symlink_metadata(path).ok().map(|metadata| item_type_of(metadata.is_dir()))
    }

    fn record(&self, change: FsChange, item_type: ItemType, path: &Path, now: u64) {
        let name = file_name_of(path);
        let location = self.folders.locate_path(path);
        if location == FolderLocation::Other(OtherLocation::Other) || name.is_empty() || self.ignore.is_ignored(&name) {
            return;
        }
        self.history.push(FsRecord { change, item_type, location, name: name.clone(), at: now });
        self.broadcaster.emit(&SystemEvent::Fs { change, item_type, in_folder: location, name, at: now });
    }
}

fn item_type_of(is_directory: bool) -> ItemType {
    if is_directory {
        ItemType::Folder
    } else {
        ItemType::File
    }
}

fn file_name_of(path: &Path) -> String {
    path.file_name().map(|name| name.to_string_lossy().into_owned()).unwrap_or_default()
}

/// Watches each known folder (not recursively) for as long as it lives.
pub struct FileActivityLog {
    folders: KnownFolderPaths,
    history: History,
    broadcaster: EventBroadcaster,
    /// Dropping the watcher stops the event thread.
    _watcher: Option<RecommendedWatcher>,
}

impl FileActivityLog {
    /// Never fails: a folder that cannot be watched is logged and skipped, and checks that read
    /// the disk directly (exists, deleted) keep working.
    pub fn start(folders: KnownFolderPaths) -> Self {
        let history = History::default();
        let broadcaster = EventBroadcaster::default();
        let recorder = ActivityRecorder::new(folders.clone(), history.clone(), broadcaster.clone());
        let watcher = start_watching(&folders, recorder);
        Self { folders, history, broadcaster, _watcher: watcher }
    }

    pub fn subscribe(&self, sender: Sender<saarthi_contracts::SystemEvent>) {
        self.broadcaster.subscribe(sender);
    }

    pub fn broadcaster(&self) -> EventBroadcaster {
        self.broadcaster.clone()
    }

    pub fn folders(&self) -> &KnownFolderPaths {
        &self.folders
    }

    pub fn records(&self) -> Vec<FsRecord> {
        self.history.snapshot()
    }
}

fn start_watching(folders: &KnownFolderPaths, recorder: ActivityRecorder) -> Option<RecommendedWatcher> {
    let (raw_sender, raw_receiver) = channel::<notify::Result<Event>>();
    let mut watcher = match notify::recommended_watcher(move |result| {
        // The receiver is gone only when the log is being dropped.
        let _ = raw_sender.send(result);
    }) {
        Ok(watcher) => watcher,
        Err(error) => {
            log::warn!("file watching unavailable: {error}");
            return None;
        }
    };
    let mut watched: Vec<&Path> = Vec::new();
    for (_, path) in folders.iter() {
        if watched.contains(&path) {
            continue;
        }
        match watcher.watch(path, RecursiveMode::NonRecursive) {
            Ok(()) => watched.push(path),
            Err(error) => log::warn!("cannot watch a known folder: {error}"),
        }
    }
    let spawned = std::thread::Builder::new().name("saarthi-file-activity".into()).spawn(move || run_recorder(recorder, raw_receiver));
    if let Err(error) = spawned {
        log::warn!("cannot start the file activity thread: {error}");
        return None;
    }
    Some(watcher)
}

fn run_recorder(mut recorder: ActivityRecorder, raw_receiver: std::sync::mpsc::Receiver<notify::Result<Event>>) {
    loop {
        match raw_receiver.recv_timeout(Duration::from_millis(RENAME_PAIR_WINDOW_MS)) {
            Ok(Ok(event)) => recorder.handle(event, now_ms()),
            Ok(Err(error)) => log::warn!("file watch error: {error}"),
            Err(RecvTimeoutError::Timeout) => recorder.flush_expired_rename_source(now_ms()),
            Err(RecvTimeoutError::Disconnected) => break,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use notify::event::{CreateKind, RemoveKind};
    use saarthi_contracts::KnownFolder;
    use crate::test_support::{sandbox, wait_for, Sandbox};

    fn find_record(log: &FileActivityLog, change: FsChange, name: &str) -> Option<FsRecord> {
        log.records().into_iter().find(|record| record.change == change && record.name == name)
    }

    fn synthetic(kind: EventKind, paths: &[&Path]) -> Event {
        let mut event = Event::new(kind);
        for path in paths {
            event = event.add_path(path.to_path_buf());
        }
        event
    }

    fn recorder_for(sandbox: &Sandbox) -> (ActivityRecorder, History) {
        let history = History::default();
        (ActivityRecorder::new(sandbox.folders.clone(), history.clone(), EventBroadcaster::default()), history)
    }

    #[test]
    fn real_events_are_logged_with_item_types() {
        let sandbox = sandbox();
        let log = FileActivityLog::start(sandbox.folders.clone());
        let documents = sandbox.folders.path(KnownFolder::Documents).expect("documents").to_path_buf();
        std::fs::create_dir(documents.join("Photos")).expect("mkdir");
        let created = wait_for(|| find_record(&log, FsChange::Created, "Photos"));
        assert_eq!(created.item_type, ItemType::Folder);
        assert_eq!(created.location, FolderLocation::Known(KnownFolder::Documents));
    }

    #[test]
    fn real_rename_is_one_renamed_event_with_the_new_name() {
        let sandbox = sandbox();
        let documents = sandbox.folders.path(KnownFolder::Documents).expect("documents").to_path_buf();
        std::fs::write(documents.join("old.txt"), "x").expect("write");
        let log = FileActivityLog::start(sandbox.folders.clone());
        std::fs::rename(documents.join("old.txt"), documents.join("new.txt")).expect("rename");
        let renamed = wait_for(|| find_record(&log, FsChange::Renamed, "new.txt"));
        assert_eq!(renamed.item_type, ItemType::File);
        std::thread::sleep(Duration::from_millis(2 * RENAME_PAIR_WINDOW_MS));
        let renames = log.records().into_iter().filter(|record| record.change == FsChange::Renamed).count();
        assert_eq!(renames, 1, "one rename must not be logged twice: {:?}", log.records());
    }

    #[test]
    fn real_delete_remembers_the_item_type_from_the_start_snapshot() {
        let sandbox = sandbox();
        let desktop = sandbox.folders.path(KnownFolder::Desktop).expect("desktop").to_path_buf();
        std::fs::create_dir(desktop.join("Old folder")).expect("mkdir");
        let log = FileActivityLog::start(sandbox.folders.clone());
        std::fs::remove_dir(desktop.join("Old folder")).expect("rmdir");
        let deleted = wait_for(|| find_record(&log, FsChange::Deleted, "Old folder"));
        assert_eq!(deleted.item_type, ItemType::Folder);
        assert_eq!(deleted.location, FolderLocation::Known(KnownFolder::Desktop));
    }

    #[test]
    fn subscribers_receive_fs_events() {
        let sandbox = sandbox();
        let log = FileActivityLog::start(sandbox.folders.clone());
        let (sender, receiver) = channel();
        log.subscribe(sender);
        let documents = sandbox.folders.path(KnownFolder::Documents).expect("documents").to_path_buf();
        std::fs::write(documents.join("note.txt"), "x").expect("write");
        let event = wait_for(|| receiver.try_recv().ok());
        assert!(matches!(event, SystemEvent::Fs { change: FsChange::Created, ref name, .. } if name == "note.txt"));
    }

    #[test]
    fn from_then_to_in_one_folder_is_a_rename() {
        let sandbox = sandbox();
        let (mut recorder, history) = recorder_for(&sandbox);
        let documents = sandbox.folders.path(KnownFolder::Documents).expect("documents").to_path_buf();
        recorder.handle(synthetic(EventKind::Modify(ModifyKind::Name(RenameMode::From)), &[&documents.join("a.txt")]), 1000);
        recorder.handle(synthetic(EventKind::Modify(ModifyKind::Name(RenameMode::To)), &[&documents.join("b.txt")]), 1010);
        recorder.handle(synthetic(EventKind::Modify(ModifyKind::Name(RenameMode::Both)), &[&documents.join("a.txt"), &documents.join("b.txt")]), 1011);
        let records = history.snapshot();
        assert_eq!(records.len(), 1);
        assert_eq!((records[0].change, records[0].name.as_str()), (FsChange::Renamed, "b.txt"));
    }

    #[test]
    fn unmatched_to_is_created_and_unmatched_from_is_deleted_after_the_window() {
        let sandbox = sandbox();
        let (mut recorder, history) = recorder_for(&sandbox);
        let documents = sandbox.folders.path(KnownFolder::Documents).expect("documents").to_path_buf();
        recorder.handle(synthetic(EventKind::Modify(ModifyKind::Name(RenameMode::To)), &[&documents.join("moved-in.txt")]), 1000);
        recorder.handle(synthetic(EventKind::Modify(ModifyKind::Name(RenameMode::From)), &[&documents.join("moved-out.txt")]), 2000);
        assert_eq!(history.snapshot().len(), 1);
        recorder.flush_expired_rename_source(2000 + RENAME_PAIR_WINDOW_MS + 1);
        let changes: Vec<FsChange> = history.snapshot().iter().map(|record| record.change).collect();
        assert_eq!(changes, vec![FsChange::Created, FsChange::Deleted]);
    }

    #[test]
    fn ambiguous_rename_modes_are_not_guessed() {
        let sandbox = sandbox();
        let (mut recorder, history) = recorder_for(&sandbox);
        let documents = sandbox.folders.path(KnownFolder::Documents).expect("documents").to_path_buf();
        recorder.handle(synthetic(EventKind::Modify(ModifyKind::Name(RenameMode::Any)), &[&documents.join("a.txt")]), 1000);
        assert!(history.snapshot().is_empty());
    }

    #[test]
    fn scratch_files_are_skipped_but_scratch_renamed_to_a_real_name_is_a_creation() {
        let sandbox = sandbox();
        let (mut recorder, history) = recorder_for(&sandbox);
        let documents = sandbox.folders.path(KnownFolder::Documents).expect("documents").to_path_buf();
        recorder.handle(synthetic(EventKind::Create(CreateKind::File), &[&documents.join("~$letter.docx")]), 1000);
        assert!(history.snapshot().is_empty());
        recorder.handle(
            synthetic(EventKind::Modify(ModifyKind::Name(RenameMode::Both)), &[&documents.join("abc.tmp"), &documents.join("letter.docx")]),
            2000,
        );
        let records = history.snapshot();
        assert_eq!((records[0].change, records[0].name.as_str()), (FsChange::Created, "letter.docx"));
    }

    #[test]
    fn history_is_bounded_by_count_and_age() {
        let sandbox = sandbox();
        let (mut recorder, history) = recorder_for(&sandbox);
        let documents = sandbox.folders.path(KnownFolder::Documents).expect("documents").to_path_buf();
        for index in 0..(MAX_HISTORY_EVENTS + 20) {
            recorder.handle(synthetic(EventKind::Remove(RemoveKind::File), &[&documents.join(format!("f{index}"))]), 1_000_000 + index as u64);
        }
        assert_eq!(history.snapshot().len(), MAX_HISTORY_EVENTS);
        recorder.handle(synthetic(EventKind::Remove(RemoveKind::File), &[&documents.join("late")]), 1_000_000 + MAX_HISTORY_AGE_MS + 10_000);
        assert!(history.snapshot().iter().all(|record| record.at >= 1_000_000 + 10_000));
    }
}
