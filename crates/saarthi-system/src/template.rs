//! `${name}` substitution. Same semantics as `fill` in packages/core/src/i18n.ts:
//! `\$\{([^}]+)\}`, and a variable that is not in `vars` is left intact.

use std::collections::BTreeMap;

const OPEN: &str = "${";
const CLOSE: char = '}';

pub fn fill_template(template: &str, vars: &BTreeMap<String, String>) -> String {
    let mut output = String::with_capacity(template.len());
    let mut rest = template;
    while let Some(open_at) = rest.find(OPEN) {
        output.push_str(&rest[..open_at]);
        let after_open = &rest[open_at + OPEN.len()..];
        match after_open.find(CLOSE) {
            // "${}" is not a variable (the pattern needs one or more characters): keep the "$" and rescan.
            Some(0) | None => {
                output.push('$');
                rest = &rest[open_at + 1..];
            }
            Some(close_at) => {
                let name = &after_open[..close_at];
                match vars.get(name) {
                    Some(value) => output.push_str(value),
                    None => {
                        output.push_str(OPEN);
                        output.push_str(name);
                        output.push(CLOSE);
                    }
                }
                rest = &after_open[close_at + CLOSE.len_utf8()..];
            }
        }
    }
    output.push_str(rest);
    output
}

/// True when `fill_template` left at least one placeholder in place.
pub fn has_placeholder(text: &str) -> bool {
    let mut rest = text;
    while let Some(open_at) = rest.find(OPEN) {
        let after_open = &rest[open_at + OPEN.len()..];
        match after_open.find(CLOSE) {
            Some(close_at) if close_at > 0 => return true,
            _ => rest = &rest[open_at + 1..],
        }
    }
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    fn variables(pairs: &[(&str, &str)]) -> BTreeMap<String, String> {
        pairs.iter().map(|(name, value)| (name.to_string(), value.to_string())).collect()
    }

    #[test]
    fn fills_known_variables_and_keeps_unknown_ones() {
        let vars = variables(&[("folderName", "Photos")]);
        assert_eq!(fill_template("${folderName}/${other}", &vars), "Photos/${other}");
    }

    #[test]
    fn handles_malformed_placeholders_like_the_regex_would() {
        let vars = variables(&[("a", "1")]);
        assert_eq!(fill_template("${}${a}", &vars), "${}1");
        assert_eq!(fill_template("cost ${a", &vars), "cost ${a");
        assert_eq!(fill_template("$${a}", &vars), "$1");
    }

    #[test]
    fn empty_value_is_a_value() {
        let vars = variables(&[("a", "")]);
        assert_eq!(fill_template("x${a}y", &vars), "xy");
    }

    #[test]
    fn detects_remaining_placeholders() {
        assert!(has_placeholder("a ${b}"));
        assert!(!has_placeholder("a ${} b"));
        assert!(!has_placeholder("plain"));
    }
}
