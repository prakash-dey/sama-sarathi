//! Prints the result of each check in a JSON file once per second, so a tester can watch checks
//! flip while clicking around.
//!
//!     cargo run -p saarthi-system --example probe -- checks.json [en|hi]
//!
//! `checks.json` is an array of check specs in the shared contract format, e.g.
//! `[{"kind":"appActive","app":"file-explorer"}, {"kind":"created","in":"documents","itemType":"folder"}]`.
//! Absolute paths are never printed.

use saarthi_contracts::{CheckContext, CheckSpec, Lang, SystemEvent};
use saarthi_system::file_activity::now_ms;
use saarthi_system::{create_watcher, KnownFolderPaths};
use std::collections::BTreeMap;
use std::sync::mpsc::channel;
use std::time::Duration;

const PROBE_INTERVAL: Duration = Duration::from_secs(1);

fn main() {
    let arguments: Vec<String> = std::env::args().collect();
    let Some(checks_path) = arguments.get(1) else {
        eprintln!("usage: probe <checks.json> [en|hi]");
        std::process::exit(2);
    };
    let lang = if arguments.get(2).map(String::as_str) == Some("hi") { Lang::Hi } else { Lang::En };
    let checks_text = std::fs::read_to_string(checks_path).unwrap_or_else(|error| exit_with(&format!("cannot read {checks_path}: {error}")));
    let checks: Vec<CheckSpec> = serde_json::from_str(&checks_text).unwrap_or_else(|error| exit_with(&format!("invalid checks file: {error}")));

    let watcher = create_watcher(KnownFolderPaths::from_system());
    let (sender, events) = channel();
    watcher.subscribe(sender);
    let context = CheckContext { vars: BTreeMap::new(), step_started_at: now_ms(), lang };
    println!("os: {:?}; step started at {}; press Ctrl+C to stop", watcher.os(), context.step_started_at);

    loop {
        for event in events.try_iter() {
            print_event(&event);
        }
        for check in &checks {
            let result = watcher.evaluate(check, &context);
            println!("{:<8} {}  {}", format!("{:?}", result.status).to_uppercase(), serde_json::to_string(check).unwrap_or_default(), describe(&result));
        }
        println!("---");
        std::thread::sleep(PROBE_INTERVAL);
    }
}

fn describe(result: &saarthi_contracts::CheckResult) -> String {
    let observed = result.observed.as_deref().unwrap_or("");
    match &result.captured {
        Some(captured) => format!("{observed} captured={captured:?}"),
        None => observed.to_owned(),
    }
}

fn print_event(event: &SystemEvent) {
    println!("event: {}", serde_json::to_string(event).unwrap_or_default());
}

fn exit_with(message: &str) -> ! {
    eprintln!("{message}");
    std::process::exit(2)
}
