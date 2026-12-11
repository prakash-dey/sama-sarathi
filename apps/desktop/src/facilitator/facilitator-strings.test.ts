import { hinglishSpeechLexicon } from "@saarthi/content";
import { templateVars } from "@saarthi/core";
import { describe, expect, it } from "vitest";
import { FACILITATOR_STRINGS } from "./facilitator-strings";

describe("facilitator strings", () => {
  it("has non-empty English, Hindi and Hinglish for every key", () => {
    for (const [key, text] of Object.entries(FACILITATOR_STRINGS)) {
      expect(text.en.trim(), `${key} en`).not.toBe("");
      expect(text.hi.trim(), `${key} hi`).not.toBe("");
      expect(text.hinglish.trim(), `${key} hinglish`).not.toBe("");
      expect(text.hinglish, `${key} hinglish is Latin script`).not.toMatch(/[\u0900-\u097F]/);
      expect(templateVars(text.hinglish).sort(), `${key} placeholders`).toEqual(templateVars(text.en).sort());
    }
  });

  it("has every Hinglish word in the speech lexicon, so the Hindi voice can read it", () => {
    const known = new Set([...Object.keys(hinglishSpeechLexicon.words), ...hinglishSpeechLexicon.keepAsEnglish.map((word) => word.toLowerCase())]);
    const unknown = new Set<string>();
    for (const text of Object.values(FACILITATOR_STRINGS)) {
      for (const word of text.hinglish.replace(/\$\{[^}]+\}/g, " ").match(/[\p{L}\p{N}]+/gu) ?? []) {
        if (!/\p{N}/u.test(word) && !known.has(word.toLowerCase())) unknown.add(word.toLowerCase());
      }
    }
    expect([...unknown].sort()).toEqual([]);
  });
});
