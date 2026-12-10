import { expect, test } from "@playwright/test";
import { createLearner, openApp, uiString } from "./helpers";

test("first run: create a learner, switch learner, add a Hindi learner", async ({ page }) => {
  await openApp(page);
  await createLearner(page, { name: "Asha", language: "en" });
  await expect(page.getByTestId("home-greeting")).toHaveText(uiString("hello", "en", { name: "Asha" }));
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  await page.getByTestId("switch-learner").click();
  await expect(page.getByTestId("screen-welcome")).toBeVisible();
  await expect(page.getByTestId("profile-Asha")).toBeVisible();

  await createLearner(page, { name: "Ravi", language: "hi" });
  await expect(page.getByTestId("home-greeting")).toHaveText(uiString("hello", "hi", { name: "Ravi" }));
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await expect(page.getByTestId("go-scenarios")).toContainText(uiString("scenarios", "hi"));
});
