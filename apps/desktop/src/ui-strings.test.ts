import { describe, expect, it } from "vitest";
import { STRINGS } from "./ui-strings";

describe("ui-strings", () => {
  it("has non-empty English and Hindi for every key", () => {
    for (const [key, text] of Object.entries(STRINGS)) {
      expect(text.en.trim(), `${key} en`).not.toBe("");
      expect(text.hi.trim(), `${key} hi`).not.toBe("");
    }
  });
});
