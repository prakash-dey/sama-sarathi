import { expect, test } from "@playwright/test";
import { findTask, startAs, startTask, TASK_CREATE_FOLDER } from "./helpers";

const COMPANION_VIEWPORT = { width: 400, height: 560 };
const MIN_MASCOT_PX = 72;
const MAX_BUBBLE_HEIGHT_SHARE = 0.45;
const task = findTask(TASK_CREATE_FOLDER);

test("task helper at 400x560 has no horizontal overflow and keeps its controls on screen", async ({ page }) => {
  await page.setViewportSize(COMPANION_VIEWPORT);
  await startAs(page, { name: "Asha", language: "en" });
  await startTask(page, task);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  for (const testId of ["saarthi-bubble", "step-counter", "task-help", "pause-toggle", "task-stop"]) {
    const box = await page.getByTestId(testId).boundingBox();
    expect(box, testId).not.toBeNull();
    expect((box?.x ?? 0) + (box?.width ?? 0), `${testId} right edge`).toBeLessThanOrEqual(COMPANION_VIEWPORT.width);
    expect(box?.x ?? -1, `${testId} left edge`).toBeGreaterThanOrEqual(0);
  }
});

test("companion panel keeps the mascot at least 72px wide and the bubble within 45% of the height", async ({ page }) => {
  await page.setViewportSize(COMPANION_VIEWPORT);
  await startAs(page, { name: "Asha", language: "en" });
  await startTask(page, task);

  const mascot = await page.locator(".saarthi-mascot").boundingBox();
  const bubble = await page.getByTestId("saarthi-bubble").boundingBox();
  expect(mascot?.width ?? 0).toBeGreaterThanOrEqual(MIN_MASCOT_PX);
  expect(bubble?.height ?? Number.MAX_SAFE_INTEGER).toBeLessThanOrEqual(COMPANION_VIEWPORT.height * MAX_BUBBLE_HEIGHT_SHARE);
});
