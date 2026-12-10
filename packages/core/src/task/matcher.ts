/**
 * Keyword/alias task matcher (v1). Pure.
 */
import type { Lang, TaskDef } from "../types";

export interface TaskMatch {
  taskId: string;
  score: number;
}

const STOPWORDS = new Set([
  // en + Hinglish
  "how", "do", "i", "a", "the", "to", "can", "you", "please", "me", "my",
  "kaise", "karu", "karun", "kare", "hai", "ka", "ki", "ke", "mujhe",
  // hi
  "कैसे", "करूँ", "करूं", "करें", "है", "का", "की", "के", "मुझे", "एक",
]);

/**
 * Small synonym map folding Hinglish / Devanagari / English variants to one
 * canonical token. Keep it small; extend only with words aliases really use.
 * Keys are post-normalise (lowercase, nukta stripped).
 */
const SYNONYMS: Record<string, string> = {
  // folder / file
  "फोल्डर": "folder",
  "फाइल": "file",
  // make / create
  make: "create", new: "create", banao: "create", banana: "create", banaye: "create",
  banaen: "create", banaiye: "create", banayein: "create", bnao: "create",
  "बनाओ": "create", "बनाना": "create", "बनाएं": "create", "बनाएँ": "create",
  "बनाये": "create", "बनाइए": "create", "बनाऊं": "create", "बनाऊँ": "create",
  // name
  "नाम": "name", naam: "name",
};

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

function tokens(text: string): string[] {
  const n = normalise(text);
  if (n === "") return [];
  return n.split(" ").map((t) => SYNONYMS[t] ?? t);
}

function content(ts: string[]): string[] {
  return ts.filter((t) => !STOPWORDS.has(t));
}

function containsRun(hay: string[], needle: string[]): boolean {
  if (needle.length === 0 || needle.length > hay.length) return false;
  for (let i = 0; i + needle.length <= hay.length; i++) {
    if (needle.every((t, j) => hay[i + j] === t)) return true;
  }
  return false;
}

function scoreAlias(utt: string[], uttContent: Set<string>, alias: string): number {
  const a = tokens(alias);
  if (a.length === 0) return 0;
  if (a.length === utt.length && a.every((t, i) => utt[i] === t)) return 1.0;
  if (containsRun(utt, a)) return 0.9;
  const ac = [...new Set(content(a))];
  if (ac.length === 0) return 0;
  const shared = ac.filter((t) => uttContent.has(t)).length;
  return (shared / ac.length) * 0.8;
}

const THRESHOLD = 0.5;

/** Best matches (max 3), score desc. Aliases of both languages count; `lang` only breaks ties. */
export function matchTask(utterance: string, tasks: TaskDef[], lang: Lang): TaskMatch[] {
  const utt = tokens(utterance);
  if (utt.length === 0) return [];
  const uttContent = new Set(content(utt));
  const scored: { taskId: string; score: number; inLang: boolean }[] = [];
  for (const task of tasks) {
    let best = 0;
    let bestInLang = false;
    for (const l of ["en", "hi"] as const) {
      for (const alias of task.aliases[l]) {
        const s = scoreAlias(utt, uttContent, alias);
        if (s > best || (s === best && s > 0 && l === lang)) {
          best = s;
          bestInLang = l === lang;
        }
      }
    }
    if (best >= THRESHOLD) scored.push({ taskId: task.id, score: best, inLang: bestInLang });
  }
  scored.sort(
    (a, b) => b.score - a.score || Number(b.inLang) - Number(a.inLang) || a.taskId.localeCompare(b.taskId),
  );
  return scored.slice(0, 3).map(({ taskId, score }) => ({ taskId, score }));
}
