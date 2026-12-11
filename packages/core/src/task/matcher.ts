/**
 * Keyword/alias task matcher (v1). Pure.
 */
import type { Lang, MatcherLexicon, TaskDef } from "../types";

/*
 * Scoring weights are algorithm, not language data (language data lives in MatcherLexicon).
 * An alias equal to the whole utterance is a perfect match; one found as a contiguous run
 * inside the utterance is nearly as good; otherwise the share of the alias's content words
 * found in the utterance is scaled by the overlap weight so it can never beat a contiguous match.
 */
export const EXACT_MATCH_SCORE = 1.0;
export const CONTAINED_MATCH_SCORE = 0.9;
export const OVERLAP_MATCH_WEIGHT = 0.8;

/** Aliases are stored for en and hi; Hinglish learners type romanised Hindi, which lives with the hi aliases. */
function aliasLanguageFor(lang: Lang): "en" | "hi" {
  return lang === "en" ? "en" : "hi";
}

export interface TaskMatch {
  taskId: string;
  score: number;
}

/** Lowercase, strip punctuation (keep letters, Devanagari matras, digits), drop nukta, collapse spaces. */
export function normalise(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    // NFC splits U+095E etc. into base + nukta; drop nukta so फ़ == फ.
    .replace(/़/g, "")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function tokens(text: string, lexicon: MatcherLexicon): string[] {
  const normalised = normalise(text);
  if (normalised === "") return [];
  return normalised.split(" ").map((word) => lexicon.synonyms[word] ?? word);
}

function contentWords(words: string[], stopwords: Set<string>): string[] {
  return words.filter((word) => !stopwords.has(word));
}

function containsRun(haystack: string[], needle: string[]): boolean {
  if (needle.length === 0 || needle.length > haystack.length) return false;
  for (let start = 0; start + needle.length <= haystack.length; start++) {
    if (needle.every((word, offset) => haystack[start + offset] === word)) return true;
  }
  return false;
}

interface UtteranceView {
  words: string[];
  contentWords: Set<string>;
}

function scoreAlias(utterance: UtteranceView, alias: string, lexicon: MatcherLexicon, stopwords: Set<string>): number {
  const aliasWords = tokens(alias, lexicon);
  if (aliasWords.length === 0) return 0;
  const sameLength = aliasWords.length === utterance.words.length;
  if (sameLength && aliasWords.every((word, index) => utterance.words[index] === word)) return EXACT_MATCH_SCORE;
  if (containsRun(utterance.words, aliasWords)) return CONTAINED_MATCH_SCORE;
  const aliasContent = [...new Set(contentWords(aliasWords, stopwords))];
  if (aliasContent.length === 0) return 0;
  const shared = aliasContent.filter((word) => utterance.contentWords.has(word)).length;
  return (shared / aliasContent.length) * OVERLAP_MATCH_WEIGHT;
}

interface ScoredTask {
  taskId: string;
  score: number;
  inLang: boolean;
}

/** Best matches (up to lexicon.maxResults), score desc. Aliases of both languages count; `lang` only breaks ties. */
export function matchTask(
  utterance: string,
  tasks: TaskDef[],
  lang: Lang,
  lexicon: MatcherLexicon,
): TaskMatch[] {
  const words = tokens(utterance, lexicon);
  if (words.length === 0) return [];
  const stopwords = new Set(lexicon.stopwords);
  const preferredAliasLang = aliasLanguageFor(lang);
  const view: UtteranceView = { words, contentWords: new Set(contentWords(words, stopwords)) };
  const scored: ScoredTask[] = [];
  for (const task of tasks) {
    let best = 0;
    let bestInLang = false;
    for (const aliasLang of ["en", "hi"] as const) {
      for (const alias of task.aliases[aliasLang]) {
        const score = scoreAlias(view, alias, lexicon, stopwords);
        if (score > best || (score === best && score > 0 && aliasLang === preferredAliasLang)) {
          best = score;
          bestInLang = aliasLang === preferredAliasLang;
        }
      }
    }
    if (best >= lexicon.minScore) scored.push({ taskId: task.id, score: best, inLang: bestInLang });
  }
  scored.sort(
    (first, second) =>
      second.score - first.score ||
      Number(second.inLang) - Number(first.inLang) ||
      first.taskId.localeCompare(second.taskId),
  );
  return scored.slice(0, lexicon.maxResults).map(({ taskId, score }) => ({ taskId, score }));
}
