import { expect, test } from "@playwright/test";
import { findTask, startAs, startTask, TASK_CREATE_FOLDER } from "./helpers";

const COMPANION_VIEWPORT = { width: 400, height: 560 };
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
