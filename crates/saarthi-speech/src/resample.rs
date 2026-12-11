//! Sample conversion between what a sound card gives us and what whisper/Piper use.

/// Average interleaved channels into one.
pub fn to_mono(interleaved: &[f32], channels: u16) -> Vec<f32> {
    let channels = usize::from(channels.max(1));
    if channels == 1 {
        return interleaved.to_vec();
    }
    interleaved.chunks_exact(channels).map(|frame| frame.iter().sum::<f32>() / channels as f32).collect()
}

/// Change the sample rate of mono audio. Downsampling averages each source window (a cheap
/// low-pass that avoids the worst aliasing for speech); upsampling interpolates linearly.
pub fn resample_linear(samples: &[f32], from_rate: u32, to_rate: u32) -> Vec<f32> {
    if from_rate == to_rate || samples.is_empty() || from_rate == 0 || to_rate == 0 {
        return samples.to_vec();
    }
    let ratio = f64::from(from_rate) / f64::from(to_rate);
    let output_length = (samples.len() as f64 / ratio).floor() as usize;
    (0..output_length)
        .map(|index| {
            let start = index as f64 * ratio;
            if ratio > 1.0 {
                average_window(samples, start, start + ratio)
            } else {
                interpolate(samples, start)
            }
        })
        .collect()
}

fn average_window(samples: &[f32], start: f64, end: f64) -> f32 {
    let first = (start.floor() as usize).min(samples.len() - 1);
    let last = (end.ceil() as usize).min(samples.len()).max(first + 1);
    let window = &samples[first..last];
    window.iter().sum::<f32>() / window.len() as f32
}

fn interpolate(samples: &[f32], position: f64) -> f32 {
    let base = position.floor() as usize;
    let next = (base + 1).min(samples.len() - 1);
    let fraction = (position - base as f64) as f32;
    samples[base] * (1.0 - fraction) + samples[next] * fraction
}

pub fn samples_to_i16(samples: &[f32]) -> Vec<i16> {
    samples.iter().map(|sample| (sample.clamp(-1.0, 1.0) * f32::from(i16::MAX)).round() as i16).collect()
}

pub fn samples_to_f32(samples: &[i16]) -> Vec<f32> {
    samples.iter().map(|sample| f32::from(*sample) / f32::from(i16::MAX)).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stereo_is_averaged_to_mono() {
        assert_eq!(to_mono(&[1.0, 0.0, 0.5, 0.5], 2), vec![0.5, 0.5]);
    }

    #[test]
    fn downsampling_48k_to_16k_keeps_a_third_of_the_samples() {
        let tone: Vec<f32> = (0..4800).map(|index| (index as f32 * 0.05).sin()).collect();
        assert_eq!(resample_linear(&tone, 48_000, 16_000).len(), 1600);
    }

    #[test]
    fn upsampling_16k_to_48k_triples_and_interpolates() {
        let out = resample_linear(&[0.0, 1.0], 16_000, 48_000);
        assert_eq!(out.len(), 6);
        assert!((out[1] - 1.0 / 3.0).abs() < 1e-6);
    }

    #[test]
    fn same_rate_is_unchanged_and_conversion_round_trips() {
        let samples = [0.0, 0.5, -0.5];
        assert_eq!(resample_linear(&samples, 16_000, 16_000), samples.to_vec());
        let back = samples_to_f32(&samples_to_i16(&samples));
        assert!(back.iter().zip(samples).all(|(left, right)| (left - right).abs() < 1e-3));
    }
}
