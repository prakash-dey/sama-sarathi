import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { renderApp } from "../test-helpers";

describe("Home", () => {
  beforeEach(() => window.localStorage.clear());

  it("opens the task helper for 'folder kaise banaye'", async () => {
    renderApp({ name: "home" });
    fireEvent.change(await screen.findByTestId("ask-input"), { target: { value: "folder kaise banaye" } });
    fireEvent.click(screen.getByTestId("ask-submit"));
    expect(await screen.findByTestId("screen-task")).toBeTruthy();
    expect(screen.getByTestId("step-counter").textContent).toContain("1");
  });

  it("records an unknown question and says she does not know it", async () => {
    const { store } = renderApp({ name: "home" });
    fireEvent.change(await screen.findByTestId("ask-input"), { target: { value: "launch rocket" } });
    fireEvent.click(screen.getByTestId("ask-submit"));
    expect(await screen.findByTestId("ask-unknown")).toBeTruthy();
    await screen.findByTestId("ask-unknown");
    const saved = await store.listMemory("learner-priya");
    expect(saved.some((record) => record.item.kind === "question")).toBe(true);
  });
});
