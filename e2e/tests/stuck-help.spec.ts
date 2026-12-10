import { test } from "@playwright/test";
import { STUCK_AFTER_MS } from "@saarthi/core";
import { content, expectCaptionContains, findTask, openApp, createLearner, startTask, TASK_CREATE_FOLDER } from "./helpers";

const task = findTask(TASK_CREATE_FOLDER);
const SAFETY_MARGIN_MS = 1000;

test("stuck: doing nothing for 20 seconds brings the step hint", async ({ page }) => {
  const firstStep = task.steps[0];
  if (!firstStep?.hint) throw new Error("Task needs a first step with a hint");
  // The fake clock must be installed before the app starts its timers.
  await page.clock.install();
  await openApp(page);
  await createLearner(page, { name: "Asha", language: "en" });
  await startTask(page, task);

  await page.clock.fastForward(STUCK_AFTER_MS + SAFETY_MARGIN_MS);
  await expectCaptionContains(page, content(firstStep.hint, "en"));
});
