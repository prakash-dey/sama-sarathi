import { localize, type Lang } from "@saarthi/core";

/** Safe readers for the opaque `screen` props of a scenario node. */
export type ScreenProps = Record<string, unknown>;

/** A plain string field (URLs, numbers, amounts: the same in both languages). */
export function readText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** A learner-facing text field: `string | { en, hi, hinglish }` (docs/SCREENS.md "Text"). */
export function readLocalized(value: unknown, lang: Lang): string {
  if (typeof value === "string") return value;
  const record = readRecord(value);
  const english = readText(record["en"]);
  const hindi = readText(record["hi"]);
  return localize({ en: english, hi: hindi, hinglish: readText(record["hinglish"]) }, lang);
}

export function readRecord(value: unknown): ScreenProps {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as ScreenProps) : {};
}

export function readList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** Index of the last item the test accepts, or -1 (the ES2022 target has no `findLastIndex`). */
export function lastIndexWhere<Item>(list: readonly Item[], accepts: (item: Item) => boolean): number {
  for (let index = list.length - 1; index >= 0; index--) {
    const item = list[index];
    if (item !== undefined && accepts(item)) return index;
  }
  return -1;
}
