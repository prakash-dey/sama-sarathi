import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { COMPANION_MAX_WIDTH_PX } from "../config";
import { createBrowserRuntime } from "../native/runtime";
import { LocalLearnerStore, LocalSettingsStore } from "../services/store";
import { renderApp, TEST_LEARNER } from "../test-helpers";

const COMPANION_HEIGHT_PX = 560;

function setWindowSize(width: number, height: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: height });
  window.dispatchEvent(new Event("resize"));
}

describe("Task screen", () => {
  beforeEach(() => window.localStorage.clear());

  it("companion layout at 400x560: Saarthi bubble, step counter, Help, Practise instead, Pause watching, Stop; no practice desktop", async () => {
    setWindowSize(COMPANION_MAX_WIDTH_PX - 20, COMPANION_HEIGHT_PX);
    // An installed desktop app has finished the facilitator set-up; otherwise the first-launch gate would open it.
    await new LocalSettingsStore().saveCentreSettings({ centreName: "Pune", defaultLang: "en", facilitatorPasswordHash: "unused", onlineUpdatesEnabled: false, createdAt: "2026-01-01T00:00:00.000Z" });
    const realDesktopRuntime = { ...createBrowserRuntime(new LocalLearnerStore()), guidesRealDesktop: true };
    renderApp({ name: "task", id: "files.create-folder" }, { runtime: realDesktopRuntime });
    const task = await screen.findByTestId("screen-task");
    expect(task.className).toContain("compact");
    for (const testId of ["saarthi-bubble", "step-counter", "task-help", "practice-instead", "pause-toggle", "task-stop"]) {
      expect(screen.getByTestId(testId), testId).toBeTruthy();
    }
    expect(screen.queryByTestId("practice-desktop")).toBeNull();
  });

  it("is not compact on the practice desktop", async () => {
    renderApp({ name: "task", id: "files.create-folder" });
    expect((await screen.findByTestId("screen-task")).className).not.toContain("compact");
    expect(screen.getByTestId("practice-desktop")).toBeTruthy();
  });

  it("Stop ends the task without changing anything", async () => {
    renderApp({ name: "task", id: "files.create-folder" });
    fireEvent.click(await screen.findByTestId("task-stop"));
    expect((await screen.findByTestId("task-finished")).textContent).toContain("stopped");
  });

  it("remembers a stepHelp record when the learner asks for help", async () => {
    const { store } = renderApp({ name: "task", id: "files.create-folder" });
    fireEvent.click(await screen.findByTestId("task-help"));
    await waitFor(async () => {
      const items = (await store.listMemory(TEST_LEARNER.id)).map((record) => record.item);
      expect(items).toContainEqual({ kind: "stepHelp", taskId: "files.create-folder", stepIndex: 0, reason: "hint" });
    });
  });

  it("resuming at step 3 brings the practice desktop to Explorer open on Documents", async () => {
    renderApp({ name: "task", id: "files.create-folder", startStepIndex: 2 });
    expect(await screen.findByTestId("explorer-window")).toBeTruthy();
    expect(screen.getByTestId("nav-documents").className).toContain("active");
    expect(screen.getByTestId("step-counter").textContent).toContain("3");
  });

  it("resuming at the name-box step shows the name box", async () => {
    renderApp({ name: "task", id: "files.create-folder", startStepIndex: 4 });
    expect(await screen.findByTestId("name-edit")).toBeTruthy();
  });
});
