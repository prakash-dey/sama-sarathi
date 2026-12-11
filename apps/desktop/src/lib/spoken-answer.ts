import { localize, normalise, type Lang, type LocalizedText } from "@saarthi/core";
import { SPOKEN_LABEL_LANGS, SPOKEN_MATCH_MIN_CHARS, SPOKEN_NUMBER_LANGS } from "../config";
import { SPOKEN_OPTION_NUMBERS } from "../ui-strings";

/** What the matcher needs of an answer: quiz options and scenario choices both fit. */
export interface SpokenOption {
  id: string;
  label: LocalizedText;
}

function containsWords(haystack: string, needle: string): boolean {
  return needle !== "" && ` ${haystack} `.includes(` ${needle} `);
}

function labelMatchesIn(spoken: string, label: string): boolean {
  if (containsWords(spoken, label)) return true;
  // A part of the label ("the bank") also counts, if it is long enough to mean something.
  return spoken.length >= SPOKEN_MATCH_MIN_CHARS && containsWords(label, spoken);
}

function labelMatches(spoken: string, options: SpokenOption[], lang: Lang): string[] {
  return options
    .filter((option) => SPOKEN_LABEL_LANGS[lang].some((labelLang) => labelMatchesIn(spoken, normalise(localize(option.label, labelLang)))))
    .map((option) => option.id);
}

function numberMatches(spoken: string, options: SpokenOption[], lang: Lang): string[] {
  const words = new Set(spoken.split(" "));
  return options
    .filter((_option, index) => {
      const numberWords = SPOKEN_OPTION_NUMBERS[index];
      return numberWords !== undefined && SPOKEN_NUMBER_LANGS[lang].some((numberLang) => numberWords[numberLang].some((word) => words.has(word)));
    })
    .map((option) => option.id);
}

/**
 * Finds which quiz option or story choice a learner meant from what they said: the option's words, or its number
 * ("two", "दो", "2"). Returns null if nothing, or more than one option, fits.
 */
export function matchSpokenOption(transcript: string, options: SpokenOption[], lang: Lang): string | null {
  const spoken = normalise(transcript);
  if (spoken === "") return null;
  const byLabel = labelMatches(spoken, options, lang);
  if (byLabel.length === 1) return byLabel[0] ?? null;
  const byNumber = numberMatches(spoken, options, lang);
  return byNumber.length === 1 ? (byNumber[0] ?? null) : null;
}
