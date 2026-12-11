import { hinglishForSpeech } from "@saarthi/core";
import { hinglishSpeechLexicon, scenarios } from "@saarthi/content";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { renderApp, TEST_LEARNER } from "../test-helpers";

const HINGLISH_LEARNER = { ...TEST_LEARNER, prefs: { ...TEST_LEARNER.prefs, lang: "hinglish" as const } };

describe("Hinglish learner", () => {
  beforeEach(() => window.localStorage.clear());

  it("hears the Hinglish text converted to Devanagari, with the Hindi voice", async () => {
    const { speaker } = renderApp({ name: "home" }, { learner: HINGLISH_LEARNER });
    await screen.findByTestId("ask-input");
    await waitFor(() => expect(speaker.spoken.length).toBeGreaterThan(0));
    for (const line of speaker.spoken) {
      expect(line.lang).toBe("hi");
      expect(line.text).not.toMatch(/[A-Za-z]{4,}/);
    }
  });

  it("converts a story line with the shipped lexicon (Ruko becomes the Devanagari word)", () => {
    const rukoSay = scenarios.flatMap((scenario) => Object.values(scenario.nodes)).find((node) => node.phase === "ruko")?.say.hinglish ?? "";
    expect(rukoSay).toMatch(/^Ruko/);
    expect(hinglishForSpeech(rukoSay, hinglishSpeechLexicon)).toMatch(/^रुको/);
  });

  it("finds a task from a question typed in Hinglish", async () => {
    renderApp({ name: "home" }, { learner: HINGLISH_LEARNER });
    fireEvent.change(await screen.findByTestId("ask-input"), { target: { value: "mujhe naya folder banana hai" } });
    fireEvent.click(screen.getByTestId("ask-submit"));
    expect(await screen.findByTestId("screen-task")).toBeTruthy();
  });
});
