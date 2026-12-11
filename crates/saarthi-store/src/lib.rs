//! Native storage for the Saarthi desktop shell: the encrypted learner store, the data key and its
//! OS protection, the atomic update-pack store and the USB pack source.
//! None of these APIs return absolute paths to the webview.

pub mod crypto;
pub mod export;
pub mod key;
pub mod learner_store;
pub mod pack_store;
pub mod pack_types;
mod support;
pub mod usb_source;

pub use key::{load_or_create_data_key, DataKey, KeyProtector, PlainFileKeyProtector};
#[cfg(windows)]
pub use key::DpapiKeyProtector;
pub use learner_store::SqliteLearnerStore;
pub use pack_store::{ActiveContent, FsPackStore, PendingAppInstall, ACTIVE_CONTENT_MAX_TOTAL_BYTES};
pub use pack_types::{InstalledVersions, PackFile, PackKind, PackManifest};
pub use support::safe_join;
pub use usb_source::{removable_drive_roots, UsbPackSource};
