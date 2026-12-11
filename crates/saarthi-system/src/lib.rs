//! `SystemWatcher` implementations for Saarthi.
//!
//! The portable part (known folders, file-system activity, created/renamed/deleted/exists checks)
//! works everywhere. `windows` adds UI Automation and Shell COM on Windows 11. Absolute paths never
//! leave this crate: events and results carry known-folder ids and item names only.

pub mod app_catalog;
pub mod broadcaster;
pub mod file_activity;
pub mod folders;
pub mod fs_checks;
pub mod ignore_rules;
pub mod language;
pub mod settings;
pub mod template;
pub mod ui_roles;
#[cfg(test)]
mod test_support;
pub mod watcher;

#[cfg(windows)]
mod windows;

pub use file_activity::{FileActivityLog, FsRecord};
pub use folders::KnownFolderPaths;
pub use watcher::{create_watcher, PortableWatcher};
