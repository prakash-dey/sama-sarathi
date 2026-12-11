use crate::audio::Pcm;
use crate::error::{audio_error, SpeechError};
use crate::resample::{samples_to_i16, to_mono};
use saarthi_store::safe_join;
use std::path::{Path, PathBuf};

/// Folder of pre-recorded lines inside the active content pack.
const CLIP_DIRECTORY: &str = "audio";
const CLIP_EXTENSION: &str = "wav";

/// `<content>/audio/<clip_id>.wav`, refusing ids that could leave the folder.
pub fn resolve_clip(content_directory: &Path, clip_id: &str) -> Result<PathBuf, SpeechError> {
    if clip_id.is_empty() {
        return Err(SpeechError::Invalid("empty clip id".to_string()));
    }
    let audio_directory = safe_join(content_directory, CLIP_DIRECTORY).map_err(|error| SpeechError::Invalid(error.to_string()))?;
    let file_name = format!("{clip_id}.{CLIP_EXTENSION}");
    safe_join(&audio_directory, &file_name).map_err(|error| SpeechError::Invalid(error.to_string()))
}

/// Decode a WAV clip (16-bit PCM or float) to mono samples. Other formats (ogg) are not supported yet.
pub fn load_clip(path: &Path) -> Result<Pcm, SpeechError> {
    let mut reader = hound::WavReader::open(path).map_err(audio_error)?;
    let spec = reader.spec();
    let interleaved: Vec<f32> = match (spec.sample_format, spec.bits_per_sample) {
        (hound::SampleFormat::Int, 16) => {
            let scale = f32::from(i16::MAX);
            reader.samples::<i16>().map(|sample| sample.map(|value| f32::from(value) / scale)).collect::<Result<_, _>>().map_err(audio_error)?
        }
        (hound::SampleFormat::Float, 32) => reader.samples::<f32>().collect::<Result<_, _>>().map_err(audio_error)?,
        _ => return Err(SpeechError::Invalid("clip must be 16-bit PCM or 32-bit float WAV".to_string())),
    };
    Ok(Pcm { samples: samples_to_i16(&to_mono(&interleaved, spec.channels)), sample_rate: spec.sample_rate })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clip_ids_cannot_escape_the_audio_folder() {
        let base = Path::new("content");
        assert_eq!(resolve_clip(base, "welcome-hi").expect("ok"), base.join("audio").join("welcome-hi.wav"));
        for bad in ["../secret", "a/../b", "", "/etc/passwd", "a\\b"] {
            assert!(resolve_clip(base, bad).is_err(), "{bad:?}");
        }
    }

    #[test]
    fn a_stereo_wav_clip_is_decoded_to_mono() {
        let directory = tempfile::tempdir().expect("tempdir");
        let path = directory.path().join("line.wav");
        let spec = hound::WavSpec { channels: 2, sample_rate: 24_000, bits_per_sample: 16, sample_format: hound::SampleFormat::Int };
        let mut writer = hound::WavWriter::create(&path, spec).expect("create");
        for sample in [1000_i16, 3000, 2000, 2000] {
            writer.write_sample(sample).expect("write");
        }
        writer.finalize().expect("finalize");
        let pcm = load_clip(&path).expect("load");
        assert_eq!(pcm.sample_rate, 24_000);
        assert_eq!(pcm.samples.len(), 2);
        assert!((i32::from(pcm.samples[0]) - 2000).abs() <= 1);
    }
}
