import type { HinglishSpeechLexicon, Lang, LocalizedText } from "./types";

/** Matches `${name}` placeholders; group 1 is the variable name. Global: use via helpers, not `.test`. */
export const TEMPLATE_VAR_PATTERN = /\$\{([^}]+)\}/g;

/** Pick the text for `lang`, falling back to English if that language is missing or empty. */
export function localize(text: LocalizedText, lang: Lang): string {
  const chosen = text[lang];
  return chosen === undefined || chosen.trim() === "" ? text.en : chosen;
}

/** Names of all `${var}` placeholders in `text`, in order of appearance (duplicates kept). */
export function templateVars(text: string): string[] {
  return [...text.matchAll(TEMPLATE_VAR_PATTERN)].map((match) => match[1] ?? "");
}

/** Replace ${name} placeholders; unknown placeholders are left intact. */
export function fill(template: string, vars: Record<string, string>): string {
  return template.replace(TEMPLATE_VAR_PATTERN, (whole, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? (vars[name] ?? whole) : whole,
  );
}

/** `fill` applied to every language of a LocalizedText. */
export function fillLocalized(text: LocalizedText, vars: Record<string, string>): LocalizedText {
  const filled: LocalizedText = { en: fill(text.en, vars), hi: fill(text.hi, vars) };
  if (text.hinglish !== undefined) filled.hinglish = fill(text.hinglish, vars);
  return filled;
}

/** A word for speech purposes: letters (any script, incl. Devanagari matras) and digits. */
const SPEECH_WORD_PATTERN = /[\p{L}\p{M}\p{N}]+/gu;
const HAS_DIGIT_PATTERN = /\p{N}/u;

/**
 * Convert Latin-script Hinglish to something the Hindi voice can read. Known words become Devanagari
 * (lexicon.words, matched case-insensitively); keepAsEnglish words, unknown words, words containing digits
 * (passwords, file names) and all punctuation are left exactly as they are. keepAsEnglish wins over words.
 */
export function hinglishForSpeech(text: string, lexicon: HinglishSpeechLexicon): string {
  const keepAsEnglish = new Set(lexicon.keepAsEnglish.map((word) => word.toLowerCase()));
  return text.replace(SPEECH_WORD_PATTERN, (word) => {
    if (HAS_DIGIT_PATTERN.test(word)) return word;
    const normalised = word.toLowerCase();
    if (keepAsEnglish.has(normalised)) return word;
    return Object.hasOwn(lexicon.words, normalised) ? (lexicon.words[normalised] ?? word) : word;
  });
}
