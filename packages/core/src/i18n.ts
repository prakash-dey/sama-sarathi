import type { Lang, LocalizedText } from "./types";

/** Pick the text for `lang`, falling back to English if that language is empty. */
export function t(text: LocalizedText, lang: Lang): string {
  const v = text[lang];
  return v.trim() === "" ? text.en : v;
}

/** Replace ${name} placeholders; unknown placeholders are left intact. */
export function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\$\{([^}]+)\}/g, (whole, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? (vars[name] ?? whole) : whole,
  );
}
