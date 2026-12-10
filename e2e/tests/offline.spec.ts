import { expect, test } from "@playwright/test";
import { createLearner, findScenario, openApp, openStories } from "./helpers";

const firstScenario = findScenario("s01-strong-password");
const APP_ORIGIN = "http://localhost:4173";

test("offline: nothing leaves the device", async ({ page, baseURL }) => {
  const allowedOrigin = baseURL ?? APP_ORIGIN;
  const externalRequests: string[] = [];
  await page.route("**/*", async (route) => {
    const url = route.request().url();
    if (url.startsWith(allowedOrigin) || url.startsWith("data:") || url.startsWith("blob:")) {
      await route.continue();
      return;
    }
    externalRequests.push(url);
    await route.abort();
  });

  await openApp(page);
  await createLearner(page, { name: "Asha", language: "en" });
  await openStories(page);
  await page.getByTestId(`play-${firstScenario.id}`).click();
  await page.getByTestId("next-button").click();
  await expect(page.getByTestId("screen-player")).toBeVisible();

  expect(externalRequests).toEqual([]);
});
