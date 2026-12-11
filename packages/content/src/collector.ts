/** Shared plumbing for the content validators: problem collection and primitive guards. */
import type { LocalizedText } from "@saarthi/core";

export class ContentError extends Error {
  readonly problems: string[];
  constructor(what: string, problems: string[]) {
    super(`${what}: ${problems.length} problem(s)\n - ${problems.join("\n - ")}`);
    this.name = "ContentError";
    this.problems = problems;
  }
}

export type JsonObject = Record<string, unknown>;

export function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
export function isString(value: unknown): value is string {
  return typeof value === "string";
}
export function nonEmpty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export class Collector {
  readonly problems: string[] = [];
  add(path: string, message: string): void {
    this.problems.push(`${path}: ${message}`);
  }

  jsonObject(value: unknown, path: string): JsonObject | undefined {
    if (isJsonObject(value)) return value;
    this.add(path, "expected an object");
    return undefined;
  }
  nonEmptyString(record: JsonObject, key: string, path: string): string | undefined {
    const value = record[key];
    if (nonEmpty(value)) return value;
    this.add(`${path}.${key}`, "expected a non-empty string");
    return undefined;
  }
  enumOf(record: JsonObject, key: string, allowed: readonly string[], path: string): string | undefined {
    const value = record[key];
    if (isString(value) && allowed.includes(value)) return value;
    this.add(`${path}.${key}`, `expected one of ${allowed.join(" | ")}, got ${JSON.stringify(value)}`);
    return undefined;
  }
  booleanField(record: JsonObject, key: string, path: string): void {
    if (typeof record[key] !== "boolean") this.add(`${path}.${key}`, "expected a boolean");
  }
  /** LocalizedText with non-empty en AND hi. Returns it when valid. */
  localizedText(value: unknown, path: string): LocalizedText | undefined {
    if (!isJsonObject(value)) {
      this.add(path, "expected { en, hi }");
      return undefined;
    }
    let ok = true;
    for (const lang of ["en", "hi"] as const) {
      if (!nonEmpty(value[lang])) {
        this.add(`${path}.${lang}`, "missing or empty (both en and hi are required)");
        ok = false;
      }
    }
    return ok ? { en: value["en"] as string, hi: value["hi"] as string } : undefined;
  }
  optionalLocalizedText(record: JsonObject, key: string, path: string): void {
    if (record[key] !== undefined) this.localizedText(record[key], `${path}.${key}`);
  }
  /** A screen text: a non-empty plain string (same in both languages) or { en, hi }. */
  screenText(value: unknown, path: string): void {
    if (isString(value)) {
      if (!nonEmpty(value)) this.add(path, "expected a non-empty string or { en, hi }");
      return;
    }
    this.localizedText(value, path);
  }
}
