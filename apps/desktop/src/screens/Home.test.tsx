import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { newId } from "../services/store";
import { TOTAL_SCENARIOS } from "../curriculum";
import { LocalLearnerStore } from "../services/store";
import { renderApp, TEST_LEARNER } from "../test-helpers";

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

  it("suggests the first story that is open and not yet passed", async () => {
    renderApp({ name: "home" });
    expect((await screen.findByTestId("suggested-scenario")).textContent).toContain("password");
  });

  it("offers the first check when none was taken", async () => {
    renderApp({ name: "home" });
    expect(await screen.findByTestId("go-precheck")).toBeTruthy();
    expect(screen.queryByTestId("go-postcheck")).toBeNull();
  });

  it("offers the after-check once all stories are passed", async () => {
    const store = new LocalLearnerStore();
    for (let number = 1; number <= TOTAL_SCENARIOS; number++) {
      await store.appendMemory({
        id: newId("m"),
        learnerId: TEST_LEARNER.id,
        at: "2026-01-02T00:00:00.000Z",
        item: { kind: "scenario", result: { scenarioId: `seed-${number}`, attempt: 1, practisePassed: true, firstTrySafe: 1, firstTryTotal: 1, hintsUsed: 0, skipped: false } },
      });
    }
    renderApp({ name: "home" });
    expect(await screen.findByTestId("go-postcheck")).toBeTruthy();
  });
});
