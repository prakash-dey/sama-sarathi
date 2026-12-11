//! Setting keys and how a read value is compared with the expected one (portable, unit-tested).
//! The Windows layer only reads the values.

use saarthi_contracts::{CheckResult, SettingValue};

pub const SETTING_AUDIO_VOLUME: &str = "audio.volume";
pub const SETTING_AUDIO_MUTED: &str = "audio.muted";
pub const SETTING_WIFI_CONNECTED: &str = "wifi.connected";

/// Volume sliders are coarse (steps of 2) and a rounded scalar can differ by one from what the
/// content author wrote.
pub const VOLUME_TOLERANCE: f64 = 1.0;

pub fn setting_matches(key: &str, actual: &SettingValue, expected: &SettingValue) -> bool {
    match (actual, expected) {
        (SettingValue::Number(actual_number), SettingValue::Number(expected_number)) => {
            let tolerance = if key == SETTING_AUDIO_VOLUME { VOLUME_TOLERANCE } else { 0.0 };
            (actual_number - expected_number).abs() <= tolerance
        }
        (SettingValue::Bool(actual_flag), SettingValue::Bool(expected_flag)) => actual_flag == expected_flag,
        (SettingValue::Text(actual_text), SettingValue::Text(expected_text)) => actual_text == expected_text,
        _ => false,
    }
}

fn describe(value: &SettingValue) -> String {
    match value {
        SettingValue::Bool(flag) => flag.to_string(),
        SettingValue::Number(number) if number.fract() == 0.0 => format!("{number:.0}"),
        SettingValue::Number(number) => number.to_string(),
        SettingValue::Text(text) => text.clone(),
    }
}

/// Same shape as the mock adapter: pass, or fail with `key=value`.
pub fn setting_result(key: &str, actual: &SettingValue, expected: &SettingValue) -> CheckResult {
    if setting_matches(key, actual, expected) {
        CheckResult::pass()
    } else {
        CheckResult::fail(Some(format!("{key}={}", describe(actual))))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use saarthi_contracts::CheckStatus;

    #[test]
    fn volume_allows_a_difference_of_one_but_other_numbers_are_exact() {
        let fifty = SettingValue::Number(50.0);
        assert!(setting_matches(SETTING_AUDIO_VOLUME, &SettingValue::Number(51.0), &fifty));
        assert!(!setting_matches(SETTING_AUDIO_VOLUME, &SettingValue::Number(52.0), &fifty));
        assert!(!setting_matches("other.number", &SettingValue::Number(51.0), &fifty));
    }

    #[test]
    fn types_must_agree() {
        assert!(!setting_matches(SETTING_AUDIO_MUTED, &SettingValue::Number(1.0), &SettingValue::Bool(true)));
        assert!(setting_matches(SETTING_WIFI_CONNECTED, &SettingValue::Bool(true), &SettingValue::Bool(true)));
    }

    #[test]
    fn failure_reports_the_observed_value() {
        let result = setting_result(SETTING_AUDIO_VOLUME, &SettingValue::Number(30.0), &SettingValue::Number(50.0));
        assert_eq!(result.status, CheckStatus::Fail);
        assert_eq!(result.observed.as_deref(), Some("audio.volume=30"));
    }
}
