import { expect, test } from "@playwright/test";
import { scenarios } from "@saarthi/content";
import type { SimulatedAppKind } from "@saarthi/core";
import { passedScenarioItem, reloadAs, seedMemory, startAs } from "./helpers";

/** For each app shape: the test id of the sim app and of one element that proves its content rendered. */
const KEY_ELEMENTS: Record<SimulatedAppKind, { app: string; element: string }> = {
  chat: { app: "sim-chat", element: "chat-message" },
  mail: { app: "sim-mail", element: "mail-address" },
  browser: { app: "sim-browser", element: "browser-lock" },
  upi: { app: "sim-upi", element: "upi-amount" },
  "ai-chat": { app: "sim-ai-chat", element: "ai-assistant-message" },
  "file-manager": { app: "sim-files", element: "fm-item" },
  desktop: { app: "sim-desktop", element: "sim-desktop" },
};
const MAX_STEPS = 12;

// One test per shipped scenario: its first screen with content shows the app's key element.
// New scenarios (other apps) are picked up automatically; every app shape is also covered by SimApps.test.tsx.
for (const scenario of scenarios) {
  test(`${scenario.id}: the ${scenario.app} screen renders`, async ({ page }) => {
    await startAs(page, { name: "Asha", language: "en" });
    await seedMemory(page, scenarios.filter((candidate) => candidate.number < scenario.number).map((candidate) => passedScenarioItem(candidate.id)));
    await reloadAs(page, "Asha");
    await page.getByTestId("go-scenarios").click();
    await page.getByTestId(`play-${scenario.id}`).click();

    const { app, element } = KEY_ELEMENTS[scenario.app];
    for (let step = 0; step < MAX_STEPS && !(await page.getByTestId(app).isVisible()); step++) {
      await page.getByTestId("next-button").click();
    }
    await expect(page.getByTestId(app)).toBeVisible();
    await expect(page.getByTestId(element).first()).toBeVisible();
  });
}
