import { describe, expect, test } from "vitest";
import { fill, hinglishForSpeech, localize } from "./i18n";
import type { HinglishSpeechLexicon } from "./types";

describe("localize", () => {
  test("picks the requested language", () => {
    expect(localize({ en: "Hello", hi: "नमस्ते" }, "hi")).toBe("नमस्ते");
    expect(localize({ en: "Hello", hi: "नमस्ते" }, "en")).toBe("Hello");
  });
  test("falls back to en when hi is empty", () => {
    expect(localize({ en: "Hello", hi: "" }, "hi")).toBe("Hello");
    expect(localize({ en: "Hello", hi: "  " }, "hi")).toBe("Hello");
  });
});

describe("fill", () => {
  test("replaces known placeholders", () => {
    expect(fill("Folder ${name} in ${where}", { name: "Photos", where: "Documents" })).toBe(
      "Folder Photos in Documents",
    );
  });
  test("leaves unknown placeholders intact", () => {
    expect(fill("Hi ${a} ${b}", { a: "x" })).toBe("Hi x ${b}");
  });
  test("replaces repeated placeholders and handles no placeholders", () => {
    expect(fill("${a}${a}", { a: "1" })).toBe("11");
    expect(fill("plain", {})).toBe("plain");
  });
  test("does not treat inherited object keys as vars", () => {
    expect(fill("${toString}", {})).toBe("${toString}");
  });
});

describe("hinglishForSpeech", () => {
  const lexicon: HinglishSpeechLexicon = { words: { ruko: "रुको", mat: "मत", chhuo: "छुओ", constructor: "x" }, keepAsEnglish: ["OTP", "pin"] };
  test("converts known words and keeps punctuation", () => {
    expect(hinglishForSpeech("Ruko! Mat chhuo.", lexicon)).toBe("रुको! मत छुओ.");
  });
  test("keeps keepAsEnglish, unknown words, numbers and mixed tokens as they are", () => {
    expect(hinglishForSpeech("OTP 123456 mat dena, Rani@123 aur PIN", lexicon)).toBe("OTP 123456 मत dena, Rani@123 aur PIN");
  });
  test("keepAsEnglish wins when a word is in both lists", () => {
    expect(hinglishForSpeech("mat", { words: { mat: "मत" }, keepAsEnglish: ["mat"] })).toBe("mat");
  });
  test("leaves Devanagari and template placeholders untouched", () => {
    expect(hinglishForSpeech("नमस्ते ${name} ruko", lexicon)).toBe("नमस्ते ${name} रुको");
  });
  test("does not treat inherited object keys as words", () => {
    expect(hinglishForSpeech("toString valueOf", lexicon)).toBe("toString valueOf");
  });
});
