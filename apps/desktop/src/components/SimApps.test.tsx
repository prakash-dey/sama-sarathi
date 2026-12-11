import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppProvider } from "../app-context";
import { SilentSpeaker } from "../services/speech";
import { LocalLearnerStore } from "../services/store";
import { TEST_LEARNER } from "../test-helpers";
import type { SimulatedAppKind } from "@saarthi/core";
import type { ScreenProps } from "../lib/screen-props";
import { SimApp } from "./SimApps";

function show(app: SimulatedAppKind, screenProps: ScreenProps | undefined, lang: "en" | "hi" = "en") {
  return render(
    <AppProvider store={new LocalLearnerStore()} speaker={new SilentSpeaker()} initialRoute={{ name: "home" }} initialLearner={{ ...TEST_LEARNER, prefs: { ...TEST_LEARNER.prefs, lang } }}>
      <SimApp app={app} screen={screenProps} />
    </AppProvider>,
  );
}

describe("simulated apps", () => {
  it("chat: attachment, verified badge, number and Hindi text", () => {
    show(
      "chat",
      { contact: { en: "Bank", hi: "बैंक" }, contactNumber: "+91 98XXXXXX21", verified: true, messages: [{ from: "contact", text: { en: "Hi", hi: "नमस्ते" }, attachment: { kind: "image", label: { en: "Photo", hi: "फ़ोटो" } } }] },
      "hi",
    );
    expect(screen.getByTestId("chat-contact").textContent).toContain("बैंक");
    expect(screen.getByTestId("chat-number").textContent).toBe("+91 98XXXXXX21");
    expect(screen.getByTestId("chat-verified")).toBeTruthy();
    expect(screen.getByTestId("chat-attachment").textContent).toContain("फ़ोटो");
    expect(screen.getByTestId("chat-message").textContent).toContain("नमस्ते");
  });

  it("mail: attachment name", () => {
    show("mail", { from: "Shop", fromAddress: "a@b.in", subject: "Hi", body: "Body", attachment: { name: "invoice.pdf.exe" } });
    expect(screen.getByTestId("mail-attachment").textContent).toContain("invoice.pdf.exe");
  });

  it("browser: lock icon, body, button and a scam pop-up with a phone number", () => {
    show("browser", { url: "http://x.example", title: "Site", secure: false, body: "Page text", button: "Continue", popup: { title: "Virus!", body: "Call now", phone: "1800-000-000", button: "Call" } });
    expect(screen.getByTestId("browser-lock").getAttribute("data-secure")).toBe("false");
    expect(screen.getByTestId("browser-body").textContent).toBe("Page text");
    expect(screen.getByTestId("browser-button").textContent).toBe("Continue");
    expect(screen.getByTestId("popup-phone").textContent).toContain("1800-000-000");
  });

  it("browser: https without an explicit flag counts as secure", () => {
    show("browser", { url: "https://x.example", title: "Site" });
    expect(screen.getByTestId("browser-lock").getAttribute("data-secure")).toBe("true");
    expect(screen.queryByTestId("browser-popup")).toBeNull();
  });

  it("upi: the app adds the rupee sign once to a bare amount", () => {
    show("upi", { payee: "Refund Dept", payeeId: "refund@upi", amount: "4,500", requestType: "collect" });
    expect(screen.getByTestId("upi-amount").textContent).toBe("₹4,500");
  });

  it("upi: a collect request shows the amount, the payee and the PIN pad", () => {
    show("upi", { payee: "Refund Dept", payeeId: "refund@upi", amount: "4,999", requestType: "collect", pinPrompt: true });
    expect(screen.getByTestId("upi-amount").textContent).toContain("4,999");
    expect(screen.getByTestId("upi-headline").textContent).toContain("Refund Dept");
    expect(screen.getByTestId("upi-pin-pad")).toBeTruthy();
  });

  it("ai-chat: every assistant message has an AI label when aiLabel is set, and a draft box shows", () => {
    show("ai-chat", { assistantName: "Helper", aiLabel: true, draft: "Dear sir", messages: [{ from: "learner", text: "Hi" }, { from: "assistant", text: "Hello" }, { from: "assistant", text: "More" }] });
    expect(screen.getAllByTestId("ai-label")).toHaveLength(2);
    expect(screen.getByTestId("ai-draft").textContent).toContain("Dear sir");
  });

  it("ai-chat: no label when aiLabel is false", () => {
    show("ai-chat", { assistantName: "Helper", aiLabel: false, messages: [{ from: "assistant", text: "Hello" }] });
    expect(screen.queryByTestId("ai-label")).toBeNull();
  });

  it("file-manager: items with warning icons and a dialog", () => {
    show("file-manager", { location: "Pen drive", items: [{ name: "photos", kind: "folder" }, { name: "setup.exe", kind: "app", warning: true }], dialog: { title: "Run this?", body: "Unknown program" } });
    expect(screen.getAllByTestId("fm-item")).toHaveLength(2);
    expect(screen.getAllByTestId("fm-warning")).toHaveLength(1);
    expect(screen.getByTestId("fm-dialog").textContent).toContain("Run this?");
  });

  it("desktop: window titles, notification toast and lock screen", () => {
    show("desktop", { wallpaper: "plain", notification: { app: "Mail", title: "New mail", body: "Click here" }, lockScreen: true, windows: [{ title: "Notes" }, { title: "Browser" }] });
    expect(screen.getAllByTestId("desktop-window")).toHaveLength(2);
    expect(screen.getByTestId("desktop-notification").textContent).toContain("New mail");
    expect(screen.getByTestId("desktop-lock")).toBeTruthy();
  });

  it("the capstone's screen.app overrides the scenario app", () => {
    show("desktop", { app: "upi", payee: "Shop", payeeId: "s@upi", amount: "10", requestType: "pay" });
    expect(screen.getByTestId("sim-upi")).toBeTruthy();
    expect(screen.queryByTestId("sim-desktop")).toBeNull();
  });

  it("no screen: a neutral card", () => {
    show("mail", undefined);
    expect(screen.getByTestId("sim-neutral")).toBeTruthy();
  });
});
