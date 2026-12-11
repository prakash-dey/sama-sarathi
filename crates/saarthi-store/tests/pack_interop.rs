//! Proves the Rust pack store and USB source agree with packs built by the TypeScript tool
//! (`scripts/pack.mjs`). Signature verification stays in TypeScript; here only sha256 per file is
//! re-checked on the way into the store.

use saarthi_store::{FsPackStore, PackKind, PackManifest, UsbPackSource};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

const PACK_ID: &str = "saarthi-content";
const PACK_VERSION: &str = "1.1.0";
const MINIMUM_APP_VERSION: &str = "0.1.0";

fn repository_root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn run_pack_tool(arguments: &[&str]) -> bool {
    Command::new("node")
        .arg(repository_root().join("scripts/pack.mjs"))
        .args(arguments)
        .output()
        .map(|output| output.status.success())
        .unwrap_or(false)
}

fn hex_sha256(bytes: &[u8]) -> String {
    Sha256::digest(bytes).iter().map(|byte| format!("{byte:02x}")).collect()
}

#[test]
fn a_pack_built_by_the_typescript_tool_installs_through_the_rust_store() {
    let work = tempfile::tempdir().expect("tempdir");
    let source_files = work.path().join("source");
    fs::create_dir_all(source_files.join("scenarios/nested")).expect("dirs");
    fs::write(source_files.join("scenarios/one.json"), r#"{"id":"one"}"#).expect("file");
    fs::write(source_files.join("scenarios/nested/two.json"), r#"{"id":"two"}"#).expect("file");
    let key_prefix = work.path().join("keys/test");
    let drive = work.path().join("drive");
    let packs_directory = drive.join("saarthi-packs");

    let keygen_ok = run_pack_tool(&["keygen", "--out", key_prefix.to_str().expect("utf8")]);
    if !keygen_ok {
        println!("SKIPPED: `node` is not available, cannot build a pack with scripts/pack.mjs");
        return;
    }
    let key_file = format!("{}.key", key_prefix.display());
    assert!(
        run_pack_tool(&[
            "build", "--kind", "content", "--id", PACK_ID, "--version", PACK_VERSION, "--min-app", MINIMUM_APP_VERSION,
            "--in", source_files.to_str().expect("utf8"), "--key", &key_file, "--out", packs_directory.to_str().expect("utf8"),
            "--notes-en", "Notes",
        ]),
        "pack build failed"
    );

    let usb = UsbPackSource::new(vec![drive]);
    let pack_ref = format!("{PACK_ID}-{PACK_VERSION}");
    assert_eq!(usb.list_packs().expect("list"), std::slice::from_ref(&pack_ref));

    let manifest: PackManifest = serde_json::from_slice(&usb.read_file(&pack_ref, "manifest.json").expect("manifest")).expect("manifest parses");
    assert_eq!((manifest.kind, manifest.version.as_str(), manifest.files.len()), (PackKind::Content, PACK_VERSION, 2));
    assert!(!usb.read_file(&pack_ref, "manifest.sig").expect("signature").is_empty());

    let store = FsPackStore::open(&work.path().join("store"), MINIMUM_APP_VERSION).expect("open store");
    store.begin_staging(&manifest).expect("begin");
    for file in &manifest.files {
        let bytes = usb.read_file(&pack_ref, &format!("files/{}", file.path)).expect("read pack file");
        assert_eq!(hex_sha256(&bytes), file.sha256, "{}", file.path);
        assert_eq!(bytes.len() as u64, file.size, "{}", file.path);
        store.write_staged(&file.path, &bytes).expect("stage");
    }
    store.commit_content().expect("commit");

    assert_eq!(store.versions().expect("versions").content, PACK_VERSION);
    let active = store.active_content_dir().expect("dir").expect("active");
    assert_eq!(fs::read_to_string(active.join("scenarios/nested/two.json")).expect("read"), r#"{"id":"two"}"#);
}
