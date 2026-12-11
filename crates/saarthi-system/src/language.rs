//! Which label languages to try when matching UI text, from the OS UI language.

use saarthi_contracts::Lang;

/// Primary language id of Hindi (the low 10 bits of a Windows LANGID).
pub const PRIMARY_LANGUAGE_HINDI: u16 = 0x39;
const PRIMARY_LANGUAGE_MASK: u16 = 0x3ff;

pub fn lang_from_language_id(language_id: u16) -> Lang {
    if language_id & PRIMARY_LANGUAGE_MASK == PRIMARY_LANGUAGE_HINDI {
        Lang::Hi
    } else {
        Lang::En
    }
}

/// The OS language first, then the other one: a Hindi Windows often still shows English labels.
pub fn label_search_order(os_language: Lang) -> [Lang; 2] {
    match os_language {
        Lang::Hi => [Lang::Hi, Lang::En],
        // Windows has no Hinglish UI; its labels are English (or Hindi on a Hindi install).
        Lang::En | Lang::Hinglish => [Lang::En, Lang::Hi],
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hindi_ui_language_is_detected() {
        assert_eq!(lang_from_language_id(0x0439), Lang::Hi); // hi-IN
        assert_eq!(lang_from_language_id(0x0409), Lang::En); // en-US
        assert_eq!(lang_from_language_id(0x4009), Lang::En); // en-IN
    }

    #[test]
    fn os_language_is_tried_first() {
        assert_eq!(label_search_order(Lang::Hi), [Lang::Hi, Lang::En]);
        assert_eq!(label_search_order(Lang::En), [Lang::En, Lang::Hi]);
    }
}
