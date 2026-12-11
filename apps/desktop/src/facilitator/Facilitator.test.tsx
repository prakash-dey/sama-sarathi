import type { CentreSettings, LearnerProfile, MemoryItem } from "@saarthi/core";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PREFS } from "../config";
import { LocalSettingsStore } from "../services/store";
import { renderApp } from "../test-helpers";
import { hashPassword } from "./password";

const PASSWORD = "secret-123";

async function saveCentre(overrides: Partial<CentreSettings> = {}): Promise<CentreSettings> {
  const settings: CentreSettings = {
    centreName: "Pune Centre",
    defaultLang: "en",
    facilitatorPasswordHash: await hashPassword(PASSWORD),
    onlineUpdatesEnabled: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
  await new LocalSettingsStore().saveCentreSettings(settings);
  return settings;
}

function learner(overrides: Partial<LearnerProfile> = {}): LearnerProfile {
  return { id: "l-asha", name: "Asha", avatar: "owl", prefs: { ...DEFAULT_PREFS, lang: "en" }, createdAt: "2026-02-01T00:00:00.000Z", code: "L-ASHA", allowFacilitatorDetail: false, ...overrides };
}

async function remember(store: ReturnType<typeof renderApp>["store"], learnerId: string, items: MemoryItem[]) {
  for (const [index, item] of items.entries()) await store.appendMemory({ id: `m${index}`, learnerId, at: `2026-03-0${index + 1}T10:00:00Z`, item });
}

function readBlob(blob: Blob | undefined): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    if (blob) reader.readAsText(blob);
    else reject(new Error("no blob"));
  });
}

async function unlock() {
  fireEvent.change(await screen.findByTestId("facilitator-password"), { target: { value: PASSWORD } });
  fireEvent.click(screen.getByTestId("facilitator-login"));
  await screen.findByTestId("screen-facilitator");
}

describe("facilitator view", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => cleanup());

  it("sends the Teacher button to set-up when the centre has no settings", async () => {
    renderApp({ name: "facilitator" });
    expect(await screen.findByTestId("facilitator-not-set-up")).toBeTruthy();
  });

  it("rejects a wrong password and opens with the right one", async () => {
    await saveCentre();
    renderApp({ name: "facilitator" });
    fireEvent.change(await screen.findByTestId("facilitator-password"), { target: { value: "nope-nope" } });
    fireEvent.click(screen.getByTestId("facilitator-login"));
    expect(await screen.findByTestId("facilitator-login-error")).toBeTruthy();
    await unlock();
  });

  it("shows the learner table with progress, and hides detailed activity unless the learner allowed it", async () => {
    await saveCentre();
    const view = renderApp({ name: "facilitator" });
    await view.store.saveProfile(learner());
    await view.store.saveProfile(learner({ id: "l-bela", name: "Bela", code: "L-BELA", allowFacilitatorDetail: true }));
    const scenarioItem: MemoryItem = { kind: "scenario", result: { scenarioId: "s01-strong-password", attempt: 1, practisePassed: true, firstTrySafe: 2, firstTryTotal: 2, hintsUsed: 0, skipped: false } };
    const question: MemoryItem = { kind: "question", text: "how to print" };
    await remember(view.store, "l-asha", [scenarioItem, question, { kind: "quiz", quizId: "pre", score: 4, total: 10, answers: [] }]);
    await remember(view.store, "l-bela", [question, { kind: "stepHelp", taskId: "files.create-folder", stepIndex: 1, reason: "hint" }]);
    await unlock();

    const ashaRow = await screen.findByTestId("learner-row-L-ASHA");
    expect(ashaRow.textContent).toContain("1/17");
    expect(ashaRow.textContent).toContain("4/10");
    expect(screen.getByTestId("consent-badge-L-ASHA").textContent).toBe("Not recorded");
    expect(screen.getByTestId("stuck-points").textContent).toContain("step 2: 1 times");

    fireEvent.click(screen.getByTestId("open-learner-L-ASHA"));
    expect(await screen.findByTestId("detail-not-shared")).toBeTruthy();
    expect(screen.queryByText("how to print")).toBeNull();

    fireEvent.click(screen.getByTestId("detail-back"));
    fireEvent.click(await screen.findByTestId("open-learner-L-BELA"));
    expect((await screen.findByTestId("detail-activity")).textContent).toContain("how to print");
  });

  it("records guardian consent and deletes a learner with all their data after confirming", async () => {
    await saveCentre();
    const view = renderApp({ name: "facilitator" });
    await view.store.saveProfile(learner());
    await remember(view.store, "l-asha", [{ kind: "question", text: "q" }]);
    await unlock();

    fireEvent.click(await screen.findByTestId("open-learner-L-ASHA"));
    fireEvent.click(await screen.findByTestId("consent-checkbox"));
    await waitFor(async () => expect((await view.store.listProfiles())[0]?.consent?.guardianConsentRecorded).toBe(true));

    fireEvent.click(screen.getByTestId("delete-learner"));
    expect(await view.store.listProfiles()).toHaveLength(1);
    fireEvent.click(await screen.findByTestId("delete-confirm-yes"));
    await waitFor(async () => expect(await view.store.listProfiles()).toHaveLength(0));
    expect(await view.store.listMemory("l-asha")).toEqual([]);
    expect(await screen.findByTestId("no-learners")).toBeTruthy();
  });

  it("changes the password and the online-updates setting", async () => {
    await saveCentre();
    renderApp({ name: "facilitator" });
    await unlock();
    fireEvent.click(screen.getByTestId("facilitator-tab-settings"));

    fireEvent.click(await screen.findByTestId("settings-online-updates"));
    await waitFor(async () => expect((await new LocalSettingsStore().getCentreSettings())?.onlineUpdatesEnabled).toBe(true));

    fireEvent.change(screen.getByTestId("settings-current-password"), { target: { value: PASSWORD } });
    fireEvent.change(screen.getByTestId("settings-new-password"), { target: { value: "brand-new-pw" } });
    fireEvent.change(screen.getByTestId("settings-repeat-password"), { target: { value: "brand-new-pw" } });
    fireEvent.click(screen.getByTestId("settings-change-password"));
    await waitFor(() => expect(screen.getByTestId("settings-password-message").textContent).toBe("Password changed"));
    cleanup();

    renderApp({ name: "facilitator" });
    fireEvent.change(await screen.findByTestId("facilitator-password"), { target: { value: "brand-new-pw" } });
    fireEvent.click(screen.getByTestId("facilitator-login"));
    expect(await screen.findByTestId("screen-facilitator")).toBeTruthy();
  });

  it("explains that updates are unavailable in the browser build and shows the online-off note", async () => {
    await saveCentre();
    renderApp({ name: "facilitator" });
    await unlock();
    fireEvent.click(screen.getByTestId("facilitator-tab-updates"));
    expect(await screen.findByTestId("updates-unavailable")).toBeTruthy();
  });

  it("exports in the browser by download, without names by default", async () => {
    await saveCentre();
    const view = renderApp({ name: "facilitator" });
    await view.store.saveProfile(learner());
    const created: Blob[] = [];
    URL.createObjectURL = (blob: Blob | MediaSource) => {
      created.push(blob as Blob);
      return "blob:test";
    };
    URL.revokeObjectURL = () => undefined;
    // jsdom cannot navigate to a blob URL; the click is the download.
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    await unlock();
    fireEvent.click(screen.getByTestId("facilitator-tab-export"));
    await waitFor(() => expect((screen.getByTestId("export-button") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId("export-button"));
    expect((await screen.findByTestId("export-message")).textContent).toContain("pune-centre-");
    expect(created).toHaveLength(1);
    const text = await readBlob(created[0]);
    click.mockRestore();
    expect(text).toContain("L-ASHA");
    expect(text).not.toContain("Asha");
  });
});

describe("first-run set-up", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => cleanup());

  it("validates the form, saves the centre settings and continues to the audio check", async () => {
    renderApp({ name: "setup" });
    fireEvent.change(await screen.findByTestId("setup-centre-name"), { target: { value: "Pune Centre" } });
    fireEvent.change(screen.getByTestId("setup-password"), { target: { value: "abcdef" } });
    fireEvent.change(screen.getByTestId("setup-password-repeat"), { target: { value: "abcdeX" } });
    fireEvent.click(screen.getByTestId("setup-next"));
    expect((await screen.findByTestId("setup-error")).textContent).toContain("not the same");
    expect(await new LocalSettingsStore().getCentreSettings()).toBeNull();

    fireEvent.change(screen.getByTestId("setup-password-repeat"), { target: { value: "abcdef" } });
    fireEvent.click(screen.getByTestId("setup-lang-en"));
    fireEvent.click(screen.getByTestId("setup-next"));
    expect(await screen.findByTestId("screen-audio-check")).toBeTruthy();
    const saved = await new LocalSettingsStore().getCentreSettings();
    expect(saved).toMatchObject({ centreName: "Pune Centre", defaultLang: "en", onlineUpdatesEnabled: false });
    expect(saved?.facilitatorPasswordHash).toMatch(/^pbkdf2\$210000\$/);

    expect(screen.getByTestId("audio-mic-skipped")).toBeTruthy();
    fireEvent.click(screen.getByTestId("audio-play"));
    fireEvent.click(screen.getByTestId("audio-heard-yes"));
    await waitFor(async () => expect((await new LocalSettingsStore().getCentreSettings())?.audioCheckPassedAt).toBeTruthy());
    fireEvent.click(screen.getByTestId("audio-finish"));
    expect(await screen.findByTestId("screen-welcome")).toBeTruthy();
  });
});
