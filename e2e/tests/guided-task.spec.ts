import { expect, test } from "@playwright/test";
import { askForTask, content, doStepsUpToNameBox, expectCaptionContains, expectPointerOver, expectStep, FOLDER_NAME, findTask, goHome, openMemory, startAs, TASK_CREATE_FOLDER, typeFolderName, uiString } from "./helpers";

const task = findTask(TASK_CREATE_FOLDER);

test("guided task: create a folder step by step, then memory and recall", async ({ page }) => {
  await startAs(page, { name: "Asha", language: "en" });

  await askForTask(page, "folder kaise banaye");
  await expectStep(page, 1, task);
  await expectPointerOver(page, page.getByTestId("taskbar-file-explorer"));

  await doStepsUpToNameBox(page, task);
  await typeFolderName(page, FOLDER_NAME);

  await expect(page.getByTestId("task-finished")).toBeVisible();
  await expectCaptionContains(page, content(task.done, "en", { folderName: FOLDER_NAME }));

  await page.getByTestId("go-home").click();
  await expect(page.getByTestId("screen-home")).toBeVisible();
  await expect(page.locator(".lead")).toHaveText(uiString("lastMadeFolder", "en", { name: FOLDER_NAME }));
  await openMemory(page);
  await expect(page.getByTestId(`skill-${task.id}`)).toBeVisible();
  await expect(page.getByTestId("memory-list")).toContainText(FOLDER_NAME);
  await goHome(page);
  await expectCaptionContains(page, uiString("lastMadeFolder", "en", { name: FOLDER_NAME }));
});
