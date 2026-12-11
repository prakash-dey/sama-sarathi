import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppProvider } from "../app-context";
import { RUKO_TARGET_ATTRIBUTE } from "../lib/shell-apps";
import { SilentSpeaker } from "../services/speech";
import { LocalLearnerStore } from "../services/store";
import { TEST_LEARNER } from "../test-helpers";
import type { ScreenProps } from "../lib/screen-props";
import type { SimulatedAppKind } from "@saarthi/core";
import { measureSpotlight } from "./RukoSpotlight";
import { SimApp } from "./SimApps";

function show(app: SimulatedAppKind, screenProps: ScreenProps | undefined, ruko = false) {
  return render(
    <AppProvider store={new LocalLearnerStore()} speaker={new SilentSpeaker()} initialRoute={{ name: "home" }} initialLearner={{ ...TEST_LEARNER, prefs: { ...TEST_LEARNER.prefs, lang: "en" } }}>
      <SimApp app={app} screen={screenProps} ruko={ruko} />
    </AppProvider>,
  );
}

const MAIL: ScreenProps = { from: "Shop", fromAddress: "a@b.in", subject: "Hi", body: "Body", link: { text: "Claim", href: "http://x.example" } };

describe("practice shell", () => {
  it("wraps an app in a window with its name, a taskbar, a clock and the privacy chip", () => {
    show("mail", MAIL);
    expect(screen.getByTestId("practice-shell").getAttribute("data-app")).toBe("mail");
    expect(screen.getByTestId("shell-title").textContent).toBe("Mail");
    expect(screen.getByTestId("shell-taskbar-mail").className).toContain("is-active");
    expect(screen.getByTestId("privacy-chip").textContent).toContain("All on this laptop");
    expect(screen.getByTestId("sim-mail")).toBeTruthy();
  });
  it("shows no brand marks and the neutral card still sits in the shell", () => {
    const { container } = show("browser", undefined);
    expect(screen.getByTestId("sim-neutral")).toBeTruthy();
    expect(container.textContent).not.toMatch(/windows|microsoft|edge|youtube|segoe/i);
  });
});

describe("Ruko spotlight", () => {
  it("is absent until Ruko, then shows the ring and caption with the old test id", () => {
    const { unmount } = show("mail", MAIL, false);
    expect(screen.queryByTestId("ruko-overlay")).toBeNull();
    unmount();
    show("mail", MAIL, true);
    expect(screen.getByTestId("ruko-overlay").getAttribute("role")).toBe("alert");
    expect(screen.getByTestId("ruko-caption").textContent).toContain("Stop");
    // The caption sits outside the window, so it can never cover what the learner reads.
    expect(screen.getByTestId("shell-window").contains(screen.getByTestId("ruko-caption"))).toBe(false);
  });
  it("marks the risky element in each app: the link in mail, the popup in a browser, the warned file", () => {
    show("mail", MAIL);
    expect(screen.getByTestId("mail-link").closest(`[${RUKO_TARGET_ATTRIBUTE}]`)).toBeTruthy();
    show("browser", { url: "http://x.example", title: "Site", popup: { title: "Virus", body: "x", button: "Call" } });
    expect(screen.getByTestId("browser-popup").hasAttribute(RUKO_TARGET_ATTRIBUTE)).toBe(true);
    show("file-manager", { location: "E:", items: [{ name: "a", kind: "folder" }, { name: "b.exe", kind: "app", warning: true }] });
    const items = screen.getAllByTestId("fm-item");
    expect(items.map((item) => item.hasAttribute(RUKO_TARGET_ATTRIBUTE))).toEqual([false, true]);
  });
  it("rings the whole container when nothing is marked or sizes are unknown", () => {
    const container = document.createElement("div");
    expect(measureSpotlight(container)).toEqual({ top: 0, left: 0, width: 0, height: 0 });
    const marked = document.createElement("span");
    marked.setAttribute(RUKO_TARGET_ATTRIBUTE, "true");
    container.append(marked);
    expect(measureSpotlight(container).width).toBe(0);
  });
});
