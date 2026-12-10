/** Ordinal (code-unit) string comparison: deterministic across locales, suitable as an Array.sort comparator. */
export function compareText(first: string, second: string): number {
  return first < second ? -1 : first > second ? 1 : 0;
}
