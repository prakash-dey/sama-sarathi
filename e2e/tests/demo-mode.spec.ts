import { expect, test } from "@playwright/test";
import { scenarios } from "@saarthi/content";
import { DEMO_ADVANCE_MS, RUKO_DURATION_MS } from "../../apps/desktop/src/config";
import { findScenario, openApp, readStorage, SCENARIO_BANK_OTP } from "./helpers";

const scenario = findScenario(SCENARIO_BANK_OTP);
const DEMO_SHORTCUT = "Control+Shift+D";
// setup, action, then the ruko node: two captions, plus slack for slow machines.
const RUKO_WAIT_MS = 2 * DEMO_ADVANCE_MS + RUKO_DURATION_MS + 10_000;

async function openDemoWith(page: import("@playwright/test").Page, scenarioId: string): Promise<void> {
  await openApp(page);
  await page.keyboard.press(DEMO_SHORTCUT);
  await expect(page.getByTestId("screen-demo-picker")).toBeVisible();
  await page.getByTestId("demo-select-none").click();
  await page.getByTestId(`demo-pick-${scenarioId}`).check();
  await page.getByTestId("demo-start").click();
  await expect(page.getByTestId("screen-demo")).toHaveAttribute("data-scenario", scenarioId);
}

test("demo mode: shortcut, autoplay reaches the Ruko moment and picks the safe option, nothing is saved", async ({ page }) => {
  expect(scenarios.length).toBeGreaterThan(0);
  await openDemoWith(page, scenario.id);
  await expect(page.getByTestId("ruko-overlay")).toBeVisible({ timeout: RUKO_WAIT_MS });
  await expect(page.getByTestId("demo-options")).toBeVisible();
  await expect(page.locator(".demo-safe")).toHaveCount(1);

  // Pause stops the autoplay: the node stays put.
  await page.keyboard.press("Space");
  await expect(page.getByTestId("demo-paused")).toBeVisible();
  await page.keyboard.press("Space");
  await expect(page.getByTestId("demo-paused")).toBeHidden();

  // Right arrow advances without waiting; Esc leaves.
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("demo-options")).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("screen-welcome")).toBeVisible();

  const stored = await readStorage(page);
  expect(stored.keys.filter((key) => key.includes("memory"))).toEqual([]);
  expect(stored.profiles).toEqual([]);
});

test("demo mode: R restarts the story and Left arrow goes to the previous story", async ({ page }) => {
  await openDemoWith(page, scenario.id);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("ruko-overlay")).toBeVisible();
  await page.keyboard.press("r");
  await expect(page.getByTestId("ruko-overlay")).toBeHidden();
  await expect(page.getByTestId("sim-neutral")).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByTestId("screen-demo")).toHaveAttribute("data-scenario", scenario.id);
});
