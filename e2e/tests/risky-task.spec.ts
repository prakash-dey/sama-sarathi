import { expect, test } from "@playwright/test";
import { content, expectCaptionContains, expectStep, findTask, goHome, startAs, startTask, TASK_DELETE_FILE, uiString } from "./helpers";

const task = findTask(TASK_DELETE_FILE);
const riskTip = task.risky?.tip;

test("risky task: Are you sure, No cancels, Yes starts step 1", async ({ page }) => {
  if (!riskTip) throw new Error("Delete task must be marked risky");
  await startAs(page, { name: "Asha", language: "en" });

  await startTask(page, task);
  const panel = page.getByTestId("risk-panel");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText(uiString("areYouSure", "en"));
  await expectCaptionContains(page, content(riskTip, "en"));

  await page.getByTestId("confirm-no").click();
  await expect(panel).toBeHidden();
  await expect(page.getByTestId("task-finished")).toContainText(uiString("taskCancelled", "en"));
  await expect(page.getByTestId("step-counter")).toBeHidden();

  await goHome(page);
  await startTask(page, task);
  await expect(panel).toBeVisible();
  await page.getByTestId("confirm-yes").click();
  await expect(panel).toBeHidden();
  await expectStep(page, 1, task);
});
