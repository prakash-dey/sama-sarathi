import { expect, test } from "@playwright/test";
import { expectCaptionContains, expectStep, findTask, offTrackText, openExplorer, openFolder, startAs, startNewFolder, startTask, TASK_CREATE_FOLDER, typeFolderName } from "./helpers";

const task = findTask(TASK_CREATE_FOLDER);
const WRONG_FOLDER_NAME = "Photos";

test("off track: folder made on the Desktop instead of Documents", async ({ page }) => {
  await startAs(page, { name: "Asha", language: "en" });
  await startTask(page, task);
  await openExplorer(page);
  await openFolder(page, "documents");
  await page.getByTestId("new-button").click();
  await page.getByTestId("menu-folder").click();
  await expectStep(page, 5, task);

  // Leave Documents and make the folder on the Desktop instead.
  await openFolder(page, "desktop");
  await startNewFolder(page);
  await typeFolderName(page, WRONG_FOLDER_NAME);

  const expected = offTrackText("desktop", "documents", WRONG_FOLDER_NAME);
  await expect(page.getByTestId("off-track")).toContainText(expected);
  await expectCaptionContains(page, expected);
  await expect(page.getByTestId("task-finished")).toBeHidden();
  await expectStep(page, 5, task);
});
