//! Microphone capture and speaker playback on cpal (WASAPI on Windows, ALSA on Linux).
//! cpal streams are not `Send`, so each recording/playback owns a thread that holds its stream.

use crate::config::{MAX_RECORDING_SECONDS, STT_SAMPLE_RATE};
use crate::error::{audio_error, SpeechError};
use crate::resample::{resample_linear, samples_to_f32, samples_to_i16, to_mono};
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{FromSample, Sample, SampleFormat, SizedSample, Stream, StreamConfig};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::sync::{Arc, Condvar, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

/// How often a playback thread checks whether it was stopped or has finished.
const PLAYBACK_POLL: Duration = Duration::from_millis(20);
/// Lets the last buffer drain before the stream is dropped.
const PLAYBACK_TAIL: Duration = Duration::from_millis(150);
/// Speech RMS is small (about 0.05 to 0.2); this stretches it to fill the 0..1 meter.
const LEVEL_GAIN: f32 = 6.0;

/// Mono 16-bit audio at `sample_rate`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Pcm {
    pub samples: Vec<i16>,
    pub sample_rate: u32,
}

fn lock<T>(mutex: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    // A panicking audio callback must not take the whole app down with a poisoned lock.
    mutex.lock().unwrap_or_else(std::sync::PoisonError::into_inner)
}

// --- Recording ----------------------------------------------------------------------------------

struct Capture {
    samples: Mutex<Vec<f32>>,
    sample_rate: AtomicU32,
    level: AtomicU32,
    capacity: AtomicU32,
}

struct ActiveRecording {
    stop: Sender<()>,
    thread: JoinHandle<()>,
    capture: Arc<Capture>,
}

/// Push-to-talk recorder: default input device, mono, at most `MAX_RECORDING_SECONDS`.
#[derive(Default)]
pub struct Recorder {
    active: Mutex<Option<ActiveRecording>>,
}

impl Recorder {
    pub fn start(&self) -> Result<(), SpeechError> {
        let mut active = lock(&self.active);
        if active.is_some() {
            return Ok(());
        }
        let capture = Arc::new(Capture {
            samples: Mutex::new(Vec::new()),
            sample_rate: AtomicU32::new(STT_SAMPLE_RATE),
            level: AtomicU32::new(0),
            capacity: AtomicU32::new(0),
        });
        let (stop, stop_receiver) = mpsc::channel();
        let (ready, ready_receiver) = mpsc::channel();
        let thread_capture = Arc::clone(&capture);
        let thread = thread::spawn(move || run_recording(&thread_capture, &stop_receiver, &ready));
        ready_receiver.recv().map_err(|_| audio_error("recorder thread ended"))??;
        *active = Some(ActiveRecording { stop, thread, capture });
        Ok(())
    }

    /// Stops and returns what was heard as 16 kHz mono, or None if no recording was running.
    pub fn stop(&self) -> Option<Vec<i16>> {
        let recording = lock(&self.active).take()?;
        let _ = recording.stop.send(());
        let _ = recording.thread.join();
        let device_rate = recording.capture.sample_rate.load(Ordering::Relaxed);
        let heard = std::mem::take(&mut *lock(&recording.capture.samples));
        Some(samples_to_i16(&resample_linear(&heard, device_rate, STT_SAMPLE_RATE)))
    }

    /// Loudness of the most recent audio, 0.0 to 1.0, for the on-screen meter.
    pub fn level(&self) -> f32 {
        lock(&self.active).as_ref().map_or(0.0, |recording| f32::from_bits(recording.capture.level.load(Ordering::Relaxed)))
    }
}

fn run_recording(capture: &Arc<Capture>, stop: &Receiver<()>, ready: &Sender<Result<(), SpeechError>>) {
    match open_input_stream(capture) {
        Ok(stream) => {
            let _ = ready.send(Ok(()));
            let _ = stop.recv();
            drop(stream);
        }
        Err(error) => {
            let _ = ready.send(Err(error));
        }
    }
}

fn open_input_stream(capture: &Arc<Capture>) -> Result<Stream, SpeechError> {
    let device = cpal::default_host().default_input_device().ok_or_else(|| SpeechError::Unavailable("no microphone".to_string()))?;
    let supported = device.default_input_config().map_err(audio_error)?;
    let config: StreamConfig = supported.config();
    capture.sample_rate.store(config.sample_rate, Ordering::Relaxed);
    capture.capacity.store(config.sample_rate * MAX_RECORDING_SECONDS, Ordering::Relaxed);
    let stream = match supported.sample_format() {
        SampleFormat::F32 => build_input::<f32>(&device, &config, capture),
        SampleFormat::I16 => build_input::<i16>(&device, &config, capture),
        SampleFormat::U16 => build_input::<u16>(&device, &config, capture),
        other => Err(SpeechError::Unavailable(format!("unsupported microphone format {other:?}"))),
    }?;
    stream.play().map_err(audio_error)?;
    Ok(stream)
}

fn build_input<T>(device: &cpal::Device, config: &StreamConfig, capture: &Arc<Capture>) -> Result<Stream, SpeechError>
where
    T: SizedSample,
    f32: FromSample<T>,
{
    let channels = config.channels;
    let capture = Arc::clone(capture);
    device
        .build_input_stream(
            config,
            move |data: &[T], _| {
                let converted: Vec<f32> = data.iter().map(|sample| f32::from_sample(*sample)).collect();
                let mono = to_mono(&converted, channels);
                capture.level.store(level_of(&mono).to_bits(), Ordering::Relaxed);
                let mut samples = lock(&capture.samples);
                let room = (capture.capacity.load(Ordering::Relaxed) as usize).saturating_sub(samples.len());
                samples.extend_from_slice(&mono[..mono.len().min(room)]);
            },
            |error| log_stream_error(&error),
            None,
        )
        .map_err(audio_error)
}

fn level_of(mono: &[f32]) -> f32 {
    if mono.is_empty() {
        return 0.0;
    }
    let mean_square = mono.iter().map(|sample| sample * sample).sum::<f32>() / mono.len() as f32;
    (mean_square.sqrt() * LEVEL_GAIN).clamp(0.0, 1.0)
}

fn log_stream_error(_error: &cpal::StreamError) {
    // Stream errors (device unplugged) end the audio; the caller sees an empty recording.
}

// --- Playback -----------------------------------------------------------------------------------

/// Completion signal of one playback; `wait` returns when the audio ended or was stopped.
#[derive(Default)]
pub struct PlaybackDone {
    finished: Mutex<bool>,
    changed: Condvar,
}

impl PlaybackDone {
    fn finish(&self) {
        *lock(&self.finished) = true;
        self.changed.notify_all();
    }

    pub fn wait(&self) {
        let mut finished = lock(&self.finished);
        while !*finished {
            finished = self.changed.wait(finished).unwrap_or_else(std::sync::PoisonError::into_inner);
        }
    }
}

struct ActivePlayback {
    stop: Sender<()>,
    thread: JoinHandle<()>,
}

/// Plays one sound at a time on the default output device; a new sound replaces the old.
#[derive(Default)]
pub struct Player {
    active: Mutex<Option<ActivePlayback>>,
}

impl Player {
    /// Starts playing and returns at once. Errors (no speaker) are reported here.
    pub fn play(&self, pcm: &Pcm) -> Result<Arc<PlaybackDone>, SpeechError> {
        let mut active = lock(&self.active);
        stop_playback(active.take());
        let done = Arc::new(PlaybackDone::default());
        let (stop, stop_receiver) = mpsc::channel();
        let (ready, ready_receiver) = mpsc::channel();
        let pcm = pcm.clone();
        let thread_done = Arc::clone(&done);
        let thread = thread::spawn(move || {
            run_playback(&pcm, &stop_receiver, &ready);
            thread_done.finish();
        });
        match ready_receiver.recv() {
            Ok(Ok(())) => {
                *active = Some(ActivePlayback { stop, thread });
                Ok(done)
            }
            Ok(Err(error)) => {
                let _ = thread.join();
                Err(error)
            }
            Err(_) => Err(audio_error("player thread ended")),
        }
    }

    pub fn stop(&self) {
        stop_playback(lock(&self.active).take());
    }
}

fn stop_playback(playback: Option<ActivePlayback>) {
    if let Some(playback) = playback {
        let _ = playback.stop.send(());
        let _ = playback.thread.join();
    }
}

fn run_playback(pcm: &Pcm, stop: &Receiver<()>, ready: &Sender<Result<(), SpeechError>>) {
    let finished = Arc::new(AtomicBool::new(false));
    let stream = match open_output_stream(pcm, &finished) {
        Ok(stream) => stream,
        Err(error) => {
            let _ = ready.send(Err(error));
            return;
        }
    };
    let _ = ready.send(Ok(()));
    loop {
        match stop.recv_timeout(PLAYBACK_POLL) {
            Err(RecvTimeoutError::Timeout) if !finished.load(Ordering::Relaxed) => {}
            Err(RecvTimeoutError::Timeout) => {
                thread::sleep(PLAYBACK_TAIL);
                break;
            }
            Ok(()) | Err(RecvTimeoutError::Disconnected) => break,
        }
    }
    drop(stream);
}

fn open_output_stream(pcm: &Pcm, finished: &Arc<AtomicBool>) -> Result<Stream, SpeechError> {
    let device = cpal::default_host().default_output_device().ok_or_else(|| SpeechError::Unavailable("no speaker".to_string()))?;
    let supported = device.default_output_config().map_err(audio_error)?;
    let config: StreamConfig = supported.config();
    let device_audio = resample_linear(&samples_to_f32(&pcm.samples), pcm.sample_rate, config.sample_rate);
    let stream = match supported.sample_format() {
        SampleFormat::F32 => build_output::<f32>(&device, &config, device_audio, finished),
        SampleFormat::I16 => build_output::<i16>(&device, &config, device_audio, finished),
        SampleFormat::U16 => build_output::<u16>(&device, &config, device_audio, finished),
        other => Err(SpeechError::Unavailable(format!("unsupported speaker format {other:?}"))),
    }?;
    stream.play().map_err(audio_error)?;
    Ok(stream)
}

fn build_output<T>(device: &cpal::Device, config: &StreamConfig, audio: Vec<f32>, finished: &Arc<AtomicBool>) -> Result<Stream, SpeechError>
where
    T: SizedSample + FromSample<f32>,
{
    let channels = usize::from(config.channels.max(1));
    let finished = Arc::clone(finished);
    let mut position = 0;
    device
        .build_output_stream(
            config,
            move |data: &mut [T], _| {
                for frame in data.chunks_mut(channels) {
                    let value = audio.get(position).copied();
                    position += 1;
                    for slot in frame {
                        *slot = T::from_sample(value.unwrap_or(0.0));
                    }
                }
                if position >= audio.len() {
                    finished.store(true, Ordering::Relaxed);
                }
            },
            |error| log_stream_error(&error),
            None,
        )
        .map_err(audio_error)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn level_is_zero_for_silence_and_capped_at_one() {
        assert_eq!(level_of(&[0.0; 64]), 0.0);
        assert_eq!(level_of(&[1.0; 64]), 1.0);
        assert_eq!(level_of(&[]), 0.0);
    }

    #[test]
    fn waiting_returns_once_playback_finished() {
        let done = Arc::new(PlaybackDone::default());
        let waiter = Arc::clone(&done);
        let handle = thread::spawn(move || waiter.wait());
        done.finish();
        handle.join().expect("waiter returns");
    }

    #[test]
    fn stopping_without_recording_gives_nothing() {
        assert_eq!(Recorder::default().stop(), None);
    }
}
