import { describe, expect, it } from "vitest";
import { readLocalized } from "./screen-props";

describe("readLocalized", () => {
  it("passes plain strings through and picks the learner's language from { en, hi }", () => {
    expect(readLocalized("+91 98XXXXXX21", "hi")).toBe("+91 98XXXXXX21");
    expect(readLocalized({ en: "Hello", hi: "नमस्ते" }, "hi")).toBe("नमस्ते");
    expect(readLocalized({ en: "Hello", hi: "नमस्ते" }, "en")).toBe("Hello");
  });

  it("falls back to English when the Hindi is blank, and to empty for anything else", () => {
    expect(readLocalized({ en: "Hello", hi: " " }, "hi")).toBe("Hello");
    expect(readLocalized(undefined, "en")).toBe("");
    expect(readLocalized(42, "en")).toBe("");
  });
});
