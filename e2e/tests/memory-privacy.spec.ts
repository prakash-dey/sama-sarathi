import { expect, test, type Page } from "@playwright/test";
import { TEXT_SCALES } from "../../apps/desktop/src/config";
import { completeCreateFolderTask, FOLDER_NAME, goHome, openMemory, openSettings, startAs, uiString } from "./helpers";

const LARGEST_TEXT_SCALE = Math.max(...TEXT_SCALES);

async function rootFontSizePixels(page: Page): Promise<number> {
  return page.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).fontSize));
}

test("memory: delete one item, forget everything", async ({ page }) => {
  await startAs(page, { name: "Asha", language: "en" });
  await completeCreateFolderTask(page, FOLDER_NAME);
  await page.getByTestId("go-home").click();
  await openMemory(page);

  const items = page.getByTestId("memory-item");
  await expect(items.first()).toBeVisible();
  const countBefore = await items.count();
  const deletedText = (await items.first().textContent()) ?? "";
  await items.first().getByTestId("memory-delete").click();
  await expect(items).toHaveCount(countBefore - 1);
  if (countBefore - 1 > 0) await expect(items.filter({ hasText: deletedText })).toHaveCount(0);

  await page.getByTestId("forget-all").click();
  await expect(page.getByTestId("forget-confirm")).toBeVisible();
  await page.getByTestId("forget-yes").click();
  await expect(page.getByTestId("memory-empty")).toBeVisible();
  await expect(page.getByTestId("skills")).toBeHidden();

  await goHome(page);
  await expect(page.getByTestId("progress-text")).toContainText("0");
});

test("settings: Hindi applies immediately and text size 150% grows the font", async ({ page }) => {
  await startAs(page, { name: "Asha", language: "en" });
  await openSettings(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(uiString("settingsTitle", "en"));

  const normalSize = await rootFontSizePixels(page);
  await page.getByTestId(`set-scale-${LARGEST_TEXT_SCALE}`).click();
  await expect.poll(() => rootFontSizePixels(page)).toBeCloseTo(normalSize * LARGEST_TEXT_SCALE, 1);

  await page.getByTestId("set-lang-hi").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(uiString("settingsTitle", "hi"));
  await expect(page.getByTestId("back-home")).toContainText(uiString("home", "hi"));
});
