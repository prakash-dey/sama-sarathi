import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { renderApp, TEST_LEARNER } from "../test-helpers";

describe("Intro (first run explanation)", () => {
  beforeEach(() => window.localStorage.clear());

  it("shows three captioned slides; the last has the consent toggle, off by default", async () => {
    const { store } = renderApp({ name: "intro" });
    await store.saveProfile(TEST_LEARNER);
    expect((await screen.findByTestId("intro-icon-1")).getAttribute("role")).toBe("img");
    expect(screen.queryByTestId("consent-toggle")).toBeNull();
    fireEvent.click(screen.getByTestId("intro-next"));
    fireEvent.click(screen.getByTestId("intro-next"));
    const toggle = await screen.findByTestId("consent-toggle");
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(toggle);
    await waitFor(() => expect(screen.getByTestId("consent-toggle").getAttribute("aria-checked")).toBe("true"));
    const saved = (await store.listProfiles()).find((profile) => profile.id === TEST_LEARNER.id);
    expect(saved?.allowFacilitatorDetail).toBe(true);
  });

  it("starts the pre-check after the last slide", async () => {
    renderApp({ name: "intro" });
    fireEvent.click(await screen.findByTestId("intro-next"));
    fireEvent.click(screen.getByTestId("intro-next"));
    fireEvent.click(screen.getByTestId("intro-start"));
    expect(await screen.findByTestId("screen-quiz")).toBeTruthy();
  });
});
