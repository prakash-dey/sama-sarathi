import type { Transcript } from "@saarthi/core";
import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { createBrowserRuntime } from "../native/runtime";
import type { LevelledSpeechInput } from "../services/speech-input";
import { renderApp } from "../test-helpers";

/** A microphone that always "hears" the same words. */
class FixedSpeechInput implements LevelledSpeechInput {
  readonly available = true;
  constructor(private readonly words: string) {}
  async startListening(): Promise<void> {}
  async stopListening(): Promise<Transcript> {
    return { text: this.words, lang: "en" };
  }
  async level(): Promise<number> {
    return 0;
  }
}

describe("Scenario player", () => {
  beforeEach(() => window.localStorage.clear());

  it("plays s06 with the safe choices to completion and shows the badge", async () => {
    const { store } = renderApp({ name: "player", id: "s06-bank-otp" });
    fireEvent.click(await screen.findByTestId("next-button")); // setup
    fireEvent.click(await screen.findByTestId("next-button")); // action
    expect(await screen.findByTestId("ruko-overlay")).toBeTruthy();
    fireEvent.click(await screen.findByTestId("option-no-otp", {}, { timeout: 4000 }));
    fireEvent.click(await screen.findByTestId("next-button")); // explain
    fireEvent.click(await screen.findByTestId("option-ignore-block"));
    expect(await screen.findByTestId("badge-earned")).toBeTruthy();
    expect(screen.getByTestId("key-lesson").textContent).toContain("never asks for your OTP");
    expect(screen.getByTestId("saarthi-bubble")).toBeTruthy();
    const saved = await store.listMemory("learner-priya");
    expect(saved.some((record) => record.item.kind === "scenario" && record.item.result.practisePassed)).toBe(true);
  });

  it("takes a spoken choice with the talk button, like a tap", async () => {
    const runtime = { ...createBrowserRuntime(), speechInput: new FixedSpeechInput("It asks for my OTP and it is rushing me. I will not send it.") };
    renderApp({ name: "player", id: "s06-bank-otp" }, { runtime });
    fireEvent.click(await screen.findByTestId("next-button")); // setup
    fireEvent.click(await screen.findByTestId("next-button")); // action
    await screen.findByTestId("option-no-otp", {}, { timeout: 4000 });
    const talk = await screen.findByTestId("talk-button");
    fireEvent.keyDown(talk, { key: " " });
    fireEvent.keyUp(talk, { key: " " });
    // Choosing the safe option moves on to the explanation, which has a Next button.
    expect(await screen.findByTestId("next-button")).toBeTruthy();
    expect(screen.queryByTestId("option-no-otp")).toBeNull();
  });
});
