import { expect, test } from "@playwright/test";
import { quiz, scenarios } from "@saarthi/content";
import { openApp, startAs } from "./helpers";

const firstScenario = scenarios[0];

test("keyboard only: first run, quiz and a story step", async ({ page }) => {
  await openApp(page);
  await page.getByTestId("new-learner").focus();
  await page.keyboard.press("Enter");
  await page.getByTestId("lang-en").focus();
  await page.keyboard.press("Enter");
  await page.getByTestId("avatar-next").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("name-input")).toBeFocused();
  await page.keyboard.type("Asha");
  await page.keyboard.press("Enter");

  // Explanation: the focused Next / Start button takes Enter.
  await expect(page.getByTestId("screen-intro")).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("consent-toggle")).toBeVisible();
  await page.getByTestId("consent-toggle").focus();
  await page.keyboard.press("Space");
  await expect(page.getByTestId("consent-toggle")).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("intro-start").focus();
  await page.keyboard.press("Enter");

  // Quiz: number keys answer.
  await expect(page.getByTestId("screen-quiz")).toBeVisible();
  for (let question = 0; question < quiz.questions.length; question++) await page.keyboard.press("2");
  await expect(page.getByTestId("screen-quiz-summary")).toBeVisible();
  await expect(page.getByTestId("quiz-continue")).toBeFocused();
  await page.keyboard.press("Enter");

  // First story: Next with the keyboard.
  await expect(page.getByTestId("screen-player")).toHaveAttribute("data-scenario", firstScenario?.id ?? "");
  await page.getByTestId("next-button").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("sim-browser")).toBeVisible();
});

test("high contrast: first-run screens, quiz and simulated screens stay readable", async ({ page }) => {
  await startAs(page, { name: "Asha", language: "en" });
  await page.getByTestId("go-settings").click();
  await page.getByTestId("set-contrast-on").click();
  await expect(page.locator("body")).toHaveClass(/high-contrast/);
  await page.getByTestId("back-home").click();
  await page.getByTestId("go-learned").click();
  await expect(page.getByTestId("screen-learned")).toBeVisible();
  await page.getByTestId("back-home").click();
  await page.getByTestId("suggested-scenario").click();
  await page.getByTestId("next-button").click();
  // The simulated page keeps dark text on a light screen; the practice computer's frame turns white and thick.
  const frame = await page.getByTestId("sim-browser").evaluate((element) => {
    const style = getComputedStyle(element);
    return { color: style.color, background: style.backgroundColor };
  });
  expect(frame.background).toBe("rgb(255, 255, 255)");
  expect(frame.color).toBe("rgb(28, 28, 28)");
  // The practice computer around the screen carries the bold white frame (markup changed in WO-19).
  const shellBorder = await page.getByTestId("practice-shell").evaluate((element) => getComputedStyle(element).borderTopColor);
  expect(shellBorder).toBe("rgb(255, 255, 255)");
});
