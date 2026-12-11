import type { Lang, LocalizedText } from "./types";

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
