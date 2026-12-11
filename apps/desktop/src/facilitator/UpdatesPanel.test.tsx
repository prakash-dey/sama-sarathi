import type { LearnerStore, TrustedKey } from "@saarthi/core";
import { MemoryPackStore, MemorySource } from "@saarthi/updates";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { App } from "../App";
import { AppProvider } from "../app-context";
import type { NativeRuntime } from "../native/ports";
import { createBrowserRuntime } from "../native/runtime";
import { signedContentPack } from "../native/test-packs";
import { SilentSpeaker } from "../services/speech";
import { LocalLearnerStore, LocalSettingsStore } from "../services/store";
import { hashPassword } from "./password";

async function openUpdates(runtime: NativeRuntime) {
  await new LocalSettingsStore().saveCentreSettings({
    centreName: "Pune",
    defaultLang: "en",
    facilitatorPasswordHash: await hashPassword("secret-123"),
    onlineUpdatesEnabled: false,
    createdAt: "2026-01-01T00:00:00.000Z",
  });
  render(
    <AppProvider store={new LocalLearnerStore()} runtime={runtime} speaker={new SilentSpeaker()} initialRoute={{ name: "facilitator" }}>
      <App />
    </AppProvider>,
  );
  fireEvent.change(await screen.findByTestId("facilitator-password"), { target: { value: "secret-123" } });
  fireEvent.click(screen.getByTestId("facilitator-login"));
  fireEvent.click(await screen.findByTestId("facilitator-tab-updates"));
}

describe("facilitator updates screen", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => cleanup());

  it("lists packs with clear statuses, installs a newer one and can roll back", async () => {
    const source = new MemorySource("usb", "USB");
    const key: TrustedKey = await signedContentPack(source, "newer", "1.1.0");
    await signedContentPack(source, "stranger", "1.2.0");
    const store = new MemoryPackStore({ app: "0.1.0", content: "1.0.0" });
    const runtime: NativeRuntime = { ...createBrowserRuntime({} as LearnerStore), packStore: store, updateSources: async () => [source], devTrustedKeys: async () => [key] };
    await openUpdates(runtime);

    expect((await screen.findByTestId("installed-versions")).textContent).toContain("app 0.1.0, lessons 1.0.0");
    expect(screen.getByTestId("online-note").textContent).toContain("off");
    fireEvent.click(screen.getByTestId("updates-scan"));
    const newer = await screen.findByTestId("pack-newer");
    expect(newer.dataset["status"]).toBe("newer");
    expect(screen.getByTestId("pack-stranger").dataset["status"]).toBe("unknown-key");
    expect(screen.queryByTestId("install-stranger")).toBeNull();

    fireEvent.click(screen.getByTestId("install-newer"));
    await waitFor(() => expect(screen.getByTestId("updates-message").textContent).toContain("Lessons 1.1.0 installed"));
    expect((await store.versions()).content).toBe("1.1.0");

    fireEvent.click(await screen.findByTestId("updates-rollback"));
    fireEvent.click(await screen.findByTestId("rollback-confirm-yes"));
    await waitFor(() => expect(screen.getByTestId("updates-message").textContent).toContain("Back to lessons 1.0.0"));
    expect((await store.versions()).content).toBe("1.0.0");
  });

  it("shows the voice pack version and installs a voice pack into the voice store", async () => {
    const source = new MemorySource("usb", "USB");
    const key = await signedContentPack(source, "voice-1.0.0", "1.0.0", '{"a":1}', "saarthi-voice");
    const store = new MemoryPackStore({ app: "0.1.0", content: "1.0.0" });
    const voiceStore = new MemoryPackStore({ app: "0.1.0", content: "0.0.0" });
    const runtime: NativeRuntime = { ...createBrowserRuntime({} as LearnerStore), packStore: store, voicePackStore: voiceStore, updateSources: async () => [source], devTrustedKeys: async () => [key] };
    await openUpdates(runtime);

    expect((await screen.findByTestId("voice-version")).textContent).toContain("not installed");
    fireEvent.click(screen.getByTestId("updates-scan"));
    fireEvent.click(await screen.findByTestId("install-voice-1.0.0"));
    await waitFor(async () => expect((await voiceStore.versions()).content).toBe("1.0.0"));
    expect((await store.versions()).content).toBe("1.0.0");
    await waitFor(() => expect(screen.getByTestId("voice-version").textContent).toContain("1.0.0"));
  });
});
