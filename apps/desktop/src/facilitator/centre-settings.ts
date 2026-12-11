import type { CentreSettings } from "@saarthi/core";
import { LANGS } from "@saarthi/core";

/** Guard for settings read back from storage: a damaged value is treated as "not set up". */
export function isCentreSettings(value: unknown): value is CentreSettings {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate["centreName"] === "string" &&
    typeof candidate["defaultLang"] === "string" &&
    LANGS.some((lang) => lang === candidate["defaultLang"]) &&
    typeof candidate["facilitatorPasswordHash"] === "string" &&
    typeof candidate["onlineUpdatesEnabled"] === "boolean" &&
    typeof candidate["createdAt"] === "string"
  );
}
