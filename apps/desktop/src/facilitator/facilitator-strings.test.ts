import { describe, expect, it } from "vitest";
import { FACILITATOR_STRINGS } from "./facilitator-strings";

describe("facilitator strings", () => {
  it("has non-empty English and Hindi for every key", () => {
    for (const [key, text] of Object.entries(FACILITATOR_STRINGS)) {
      expect(text.en.trim(), `${key} en`).not.toBe("");
      expect(text.hi.trim(), `${key} hi`).not.toBe("");
    }
  });
});
