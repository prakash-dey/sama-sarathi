//! Runs a sidecar executable to completion with a deadline. Shared by Piper and whisper.

use crate::error::{sidecar_error, SpeechError};
use std::io::{Read, Write};
use std::path::Path;
use std::process::{Command, Stdio};
use std::thread;
use std::time::{Duration, Instant};

/// How often the deadline is checked while the child runs.
const POLL_INTERVAL: Duration = Duration::from_millis(10);
/// Windows: do not flash a console window for the child.
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Run `executable` with `arguments`, feed it `input` on stdin and return its stdout.
/// The child is killed when `timeout` passes. Stderr is discarded (it can echo the spoken text).
pub(crate) fn run_sidecar(executable: &Path, arguments: &[String], input: &[u8], timeout: Duration) -> Result<Vec<u8>, SpeechError> {
    let mut command = Command::new(executable);
    command.args(arguments).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
    #[cfg(windows)]
    std::os::windows::process::CommandExt::creation_flags(&mut command, CREATE_NO_WINDOW);
    let mut child = command.spawn().map_err(sidecar_error)?;

    // Both pipes are serviced on their own threads so a full pipe can never stall the child.
    let mut stdin = child.stdin.take().ok_or_else(|| sidecar_error("no stdin"))?;
    let mut stdout = child.stdout.take().ok_or_else(|| sidecar_error("no stdout"))?;
    let input = input.to_vec();
    let writer = thread::spawn(move || {
        // A child that exits without reading its input closes the pipe; that is not our error.
        let _ = stdin.write_all(&input);
    });
    let reader = thread::spawn(move || {
        let mut output = Vec::new();
        let _ = stdout.read_to_end(&mut output);
        output
    });

    let deadline = Instant::now() + timeout;
    let outcome = loop {
        match child.try_wait() {
            Ok(Some(status)) => break Ok(status),
            Ok(None) if Instant::now() >= deadline => {
                let _ = child.kill();
                let _ = child.wait();
                break Err(SpeechError::Timeout);
            }
            Ok(None) => thread::sleep(POLL_INTERVAL),
            Err(error) => {
                let _ = child.kill();
                let _ = child.wait();
                break Err(sidecar_error(error));
            }
        }
    };
    let _ = writer.join();
    let output = reader.join().map_err(|_| sidecar_error("reader panicked"))?;
    let status = outcome?;
    if status.success() {
        Ok(output)
    } else {
        Err(sidecar_error(format!("exit status {status}")))
    }
}
