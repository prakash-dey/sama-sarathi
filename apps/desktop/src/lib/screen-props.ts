/** Safe readers for the opaque `screen` props of a scenario node. */
export type ScreenProps = Record<string, unknown>;

export function readText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function readRecord(value: unknown): ScreenProps {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as ScreenProps) : {};
}

export function readList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
