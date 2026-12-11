import type { QuizOption } from "@saarthi/core";
import { describe, expect, it } from "vitest";
import { matchSpokenOption } from "./spoken-answer";

const options: QuizOption[] = [
  { id: "a", label: { en: "Share it with the caller", hi: "कॉल करने वाले को बताओ" }, correct: false },
  { id: "b", label: { en: "Hang up and call the bank", hi: "फ़ोन काटो और बैंक को फ़ोन करो" }, correct: true },
  { id: "c", label: { en: "Ignore everything", hi: "सब अनदेखा करो" }, correct: false },
];

describe("matchSpokenOption", () => {
  it("matches the option number in English and Hindi", () => {
    expect(matchSpokenOption("two", options, "en")).toBe("b");
    expect(matchSpokenOption("option 3", options, "en")).toBe("c");
    expect(matchSpokenOption("पहला", options, "hi")).toBe("a");
    expect(matchSpokenOption("दो", options, "hi")).toBe("b");
  });

  it("matches the option's own words, ignoring case and punctuation", () => {
    expect(matchSpokenOption("Hang up and call the bank!", options, "en")).toBe("b");
    expect(matchSpokenOption("ignore everything", options, "en")).toBe("c");
  });

  it("returns null when nothing or several options fit", () => {
    expect(matchSpokenOption("", options, "en")).toBeNull();
    expect(matchSpokenOption("banana", options, "en")).toBeNull();
    expect(matchSpokenOption("one or two", options, "en")).toBeNull();
  });
});
