import { expect, test } from "@playwright/test";
import { content, expectCaptionContains, expectStep, findTask, goHome, openExplorer, openFolder, startAs, startTask, TASK_CREATE_FOLDER, uiString } from "./helpers";

const task = findTask(TASK_CREATE_FOLDER);
const RESUME_STEP_NUMBER = 3;

test("Continue on Home resumes an unfinished task at the saved step", async ({ page }) => {
  await startAs(page, { name: "Asha", language: "en" });
  await startTask(page, task);
  await openExplorer(page);
  await openFolder(page, "documents");
  await expectStep(page, RESUME_STEP_NUMBER, task);

  await goHome(page);
  await page.getByTestId("continue-task").click();
  await expect(page.getByTestId("screen-task")).toHaveAttribute("data-task", task.id);
  await expectStep(page, RESUME_STEP_NUMBER, task);
  // The practice desktop is brought back to where step 3 expects it: Explorer open on Documents.
  await expect(page.getByTestId("explorer-window")).toBeVisible();
  await expect(page.getByTestId("nav-documents")).toHaveClass(/active/);
  const resumeLine = uiString("resumeFromStep", "en", { step: String(RESUME_STEP_NUMBER) });
  await expectCaptionContains(page, resumeLine);
  await expectCaptionContains(page, content(task.steps[RESUME_STEP_NUMBER - 1]?.say ?? { en: "", hi: "" }, "en"));
});
