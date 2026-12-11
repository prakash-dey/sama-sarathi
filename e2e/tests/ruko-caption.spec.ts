import { expect, test } from "@playwright/test";
import { scenarios } from "@saarthi/content";
import { findScenario, openStories, passedScenarioItem, reloadAs, seedMemory, startAs } from "./helpers";

const SCENARIO_UPI_COLLECT = "s09-upi-collect-refund";
const MAX_STEPS_TO_RUKO = 6;

test("at the Ruko moment the caption and the ring are both in view, even when the ring is low in the window", async ({ page }) => {
  const scenario = findScenario(SCENARIO_UPI_COLLECT);
  await startAs(page, { name: "Asha", language: "en" });
  await seedMemory(page, scenarios.filter((candidate) => candidate.number < scenario.number).map((candidate) => passedScenarioItem(candidate.id)));
  await reloadAs(page, "Asha");
  await openStories(page);
  await page.getByTestId(`play-${scenario.id}`).click();

  for (let step = 0; step < MAX_STEPS_TO_RUKO && !(await page.getByTestId("ruko-overlay").isVisible()); step++) {
    await page.getByTestId("next-button").click();
  }
  await expect(page.getByTestId("ruko-overlay")).toBeVisible();
  await expect(page.getByTestId("upi-pin-pad")).toBeVisible();

  // Scroll the way a learner (or the browser) would to see the ringed PIN pad; the caption must come along.
  await page.getByTestId("ruko-overlay").scrollIntoViewIfNeeded();
  const viewport = page.viewportSize();
  const captionBox = await page.getByTestId("ruko-caption").boundingBox();
  const ringBox = await page.getByTestId("ruko-overlay").boundingBox();
  expect(viewport).not.toBeNull();
  expect(captionBox).not.toBeNull();
  expect(ringBox).not.toBeNull();
  expect(captionBox?.y ?? -1).toBeGreaterThanOrEqual(0);
  expect((captionBox?.y ?? 0) + (captionBox?.height ?? 0)).toBeLessThanOrEqual(viewport?.height ?? 0);
  expect((ringBox?.y ?? 0) + (ringBox?.height ?? 0)).toBeGreaterThan(0);
  await expect(page.getByTestId("ruko-caption")).toBeInViewport();
});
