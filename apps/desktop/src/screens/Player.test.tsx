import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { renderApp } from "../test-helpers";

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
});
