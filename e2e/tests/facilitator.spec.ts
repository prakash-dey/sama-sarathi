import { expect, test } from "@playwright/test";
import { createLearner, openApp } from "./helpers";

const PASSWORD = "centre-pass-1";

test("facilitator: set up the centre, see a learner, open updates and export", async ({ page }) => {
  await openApp(page);
  await createLearner(page, { name: "Asha", language: "en" });
  await page.getByTestId("switch-learner").click();

  // No settings yet: the Teacher button leads to set-up.
  await page.getByTestId("teacher-entry").click();
  await page.getByTestId("start-setup").click();
  await page.getByTestId("setup-centre-name").fill("Pune Centre");
  await page.getByTestId("setup-lang-en").click();
  await page.getByTestId("setup-password").fill(PASSWORD);
  await page.getByTestId("setup-password-repeat").fill(PASSWORD);
  await page.getByTestId("setup-next").click();
  await expect(page.getByTestId("screen-audio-check")).toBeVisible();
  await page.getByTestId("audio-heard-yes").click();
  await page.getByTestId("audio-finish").click();
  await expect(page.getByTestId("screen-welcome")).toBeVisible();

  await page.getByTestId("teacher-entry").click();
  await page.getByTestId("facilitator-password").fill("wrong-password");
  await page.getByTestId("facilitator-login").click();
  await expect(page.getByTestId("facilitator-login-error")).toBeVisible();
  await page.getByTestId("facilitator-password").fill(PASSWORD);
  await page.getByTestId("facilitator-login").click();

  await expect(page.getByTestId("learner-table")).toContainText("Asha");
  await page.getByTestId("facilitator-tab-updates").click();
  await expect(page.getByTestId("updates-unavailable")).toBeVisible();

  await page.getByTestId("facilitator-tab-export").click();
  const download = page.waitForEvent("download");
  await page.getByTestId("export-button").click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^pune-centre-\d{4}-\d{2}-\d{2}\.json$/);
  await expect(page.getByTestId("export-message")).toBeVisible();
});
