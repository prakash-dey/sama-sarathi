import { expect, test, type Page } from "@playwright/test";
import {
  content,
  expectCaptionContains,
  expectStep,
  findTask,
  openExplorer,
  openFolder,
  seedFileName,
  selectFile,
  startAs,
  startRenameWithKeyboard,
  startTask,
  TASK_DELETE_FILE,
  TASK_RENAME_FILE,
} from "./helpers";

const renameTask = findTask(TASK_RENAME_FILE);
const deleteTask = findTask(TASK_DELETE_FILE);
const fileToRename = seedFileName("documents", 0);
const fileToDelete = seedFileName("documents", 1);
const otherFolderFile = seedFileName("desktop", 0);
const NEW_NAME = "shopping.txt";

async function typeNewName(page: Page, name: string): Promise<void> {
  await page.getByTestId("name-edit").fill(name);
  await page.getByTestId("name-edit").press("Enter");
}

test("rename a file: select, rename box, new name, done text uses the new name", async ({ page }) => {
  await startAs(page, { name: "Asha", language: "en" });
  await startTask(page, renameTask);
  await expectStep(page, 1, renameTask, "en");

  await openExplorer(page);
  await openFolder(page, "documents");
  await expectStep(page, 1, renameTask);
  await selectFile(page, fileToRename);
  await expectStep(page, 2, renameTask);
  await startRenameWithKeyboard(page);
  await expectStep(page, 3, renameTask);
  await typeNewName(page, NEW_NAME);

  await expect(page.getByTestId("task-finished")).toBeVisible();
  await expectCaptionContains(page, content(renameTask.done, "en", { newName: NEW_NAME }));
  await expect(page.getByTestId(`item-${NEW_NAME}`)).toBeVisible();
});

test("rename a file: renaming a file in another folder does not advance the step", async ({ page }) => {
  await startAs(page, { name: "Asha", language: "en" });
  await startTask(page, renameTask);
  await openExplorer(page);
  await openFolder(page, "documents");
  await selectFile(page, fileToRename);
  await expectStep(page, 2, renameTask);

  // Wrong place: rename the Desktop file instead.
  await openFolder(page, "desktop");
  await selectFile(page, otherFolderFile);
  await startRenameWithKeyboard(page);
  await typeNewName(page, NEW_NAME);
  await expect(page.getByTestId(`item-${NEW_NAME}`)).toBeVisible();
  await expectStep(page, 3, renameTask);
  await expect(page.getByTestId("task-finished")).toBeHidden();

  // Now do it in Documents.
  await openFolder(page, "documents");
  await selectFile(page, fileToRename);
  await startRenameWithKeyboard(page);
  await typeNewName(page, NEW_NAME);
  await expect(page.getByTestId("task-finished")).toBeVisible();
  await expectCaptionContains(page, content(renameTask.done, "en", { newName: NEW_NAME }));
});

test("delete a file: risky flow, select, delete, the deleted check passes", async ({ page }) => {
  await startAs(page, { name: "Asha", language: "en" });
  await startTask(page, deleteTask);
  await page.getByTestId("confirm-yes").click();
  await expectStep(page, 1, deleteTask);

  await openExplorer(page);
  await openFolder(page, "documents");
  await expectStep(page, 1, deleteTask);
  await selectFile(page, fileToDelete);
  // The delete button is already on screen, so the guide moves straight on to "is it gone?".
  await expectStep(page, deleteTask.steps.length, deleteTask);
  await page.getByTestId("delete-button").click();

  await expect(page.getByTestId("task-finished")).toBeVisible();
  await expect(page.getByTestId(`item-${fileToDelete}`)).toBeHidden();
  await expectCaptionContains(page, content(deleteTask.done, "en", { fileName: fileToDelete }));
});
