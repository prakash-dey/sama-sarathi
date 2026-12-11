//! Which file names are application scratch files that file checks must skip.
//! The lists live in `data/fs-ignore.json`.

use serde::Deserialize;

const IGNORE_DATA: &str = include_str!("../data/fs-ignore.json");

#[derive(Debug, Deserialize)]
pub struct IgnoreRules {
    prefixes: Vec<String>,
    suffixes: Vec<String>,
    names: Vec<String>,
}

impl IgnoreRules {
    pub fn from_json(text: &str) -> Result<Self, serde_json::Error> {
        serde_json::from_str(text)
    }

    /// The rules shipped with the crate. The embedded file is covered by a test, so a parse
    /// failure cannot happen in a released build; if it somehow did, nothing is ignored.
    pub fn bundled() -> Self {
        Self::from_json(IGNORE_DATA).unwrap_or(Self { prefixes: Vec::new(), suffixes: Vec::new(), names: Vec::new() })
    }

    pub fn is_ignored(&self, name: &str) -> bool {
        let lowered = name.to_lowercase();
        self.names.contains(&lowered)
            || self.prefixes.iter().any(|prefix| lowered.starts_with(prefix.as_str()))
            || self.suffixes.iter().any(|suffix| lowered.ends_with(suffix.as_str()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bundled_rules_parse_and_match() {
        assert!(IgnoreRules::from_json(IGNORE_DATA).is_ok());
        let rules = IgnoreRules::bundled();
        assert!(rules.is_ignored("~$report.docx"));
        assert!(rules.is_ignored("Draft.TMP"));
        assert!(rules.is_ignored("Desktop.ini"));
        assert!(!rules.is_ignored("Photos"));
    }
}
