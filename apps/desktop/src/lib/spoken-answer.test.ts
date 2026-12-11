import type { QuizOption } from "@saarthi/core";
import { describe, expect, it } from "vitest";
import { matchSpokenOption } from "./spoken-answer";

const options: QuizOption[] = [
  { id: "a", label: { en: "Share it with the caller", hi: "कॉल करने वाले को बताओ", hinglish: "Call karne wale ko bata dein" }, correct: false },
  { id: "b", label: { en: "Hang up and call the bank", hi: "फ़ोन काटो और बैंक को फ़ोन करो", hinglish: "Phone kaat kar bank ko phone karein" }, correct: true },
  { id: "c", label: { en: "Ignore everything", hi: "सब अनदेखा करो", hinglish: "Sab andekha karein" }, correct: false },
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

  it("Hinglish learners can answer with the Hinglish label, the Hindi label or a number in any script", () => {
    expect(matchSpokenOption("phone kaat kar bank ko phone karein", options, "hinglish")).toBe("b");
    expect(matchSpokenOption("फ़ोन काटो और बैंक को फ़ोन करो", options, "hinglish")).toBe("b");
    expect(matchSpokenOption("sab andekha karein", options, "hinglish")).toBe("c");
    expect(matchSpokenOption("सब अनदेखा करो", options, "hinglish")).toBe("c");
    for (const transcript of ["do", "दो", "2", "two", "Doosra"]) expect(matchSpokenOption(transcript, options, "hinglish"), transcript).toBe("b");
    expect(matchSpokenOption("teen", options, "hinglish")).toBe("c");
  });

  it("returns null when nothing or several options fit", () => {
    expect(matchSpokenOption("", options, "en")).toBeNull();
    expect(matchSpokenOption("banana", options, "en")).toBeNull();
    expect(matchSpokenOption("one or two", options, "en")).toBeNull();
  });
});
