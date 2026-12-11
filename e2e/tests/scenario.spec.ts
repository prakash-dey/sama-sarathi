import { expect, test } from "@playwright/test";
import { TOTAL_SCENARIOS } from "../../apps/desktop/src/curriculum";
import type { Page } from "@playwright/test";
import { scenarios } from "@saarthi/content";
import { choiceOptions, content, expectCaptionContains, findScenario, openStories, passedScenarioItem, playScenarioSafely, reloadAs, SCENARIO_BANK_OTP, SCENARIO_PHISHING_EMAIL, seedMemory, startAs, uiString } from "./helpers";

const scenario = findScenario(SCENARIO_BANK_OTP);
const nextScenario = findScenario(SCENARIO_PHISHING_EMAIL);
// Stories unlock in order: every story before the bank OTP one is passed first.
const PASSED_BEFORE_OTP_STORY = scenario.number - 1;
const storyBefore = scenarios.find((candidate) => candidate.number === scenario.number - 1);
if (!storyBefore) throw new Error(`No story before ${scenario.id}`);
const previousStory = storyBefore;

/**
 * Seeds the stories two or more places before the target as passed, checks the target is still locked,
 * then really plays the story just before it, so the unlock path itself is exercised.
 */
async function unlockByPlayingPreviousStory(page: Page): Promise<void> {
  const earlierIds = scenarios.filter((candidate) => candidate.number < previousStory.number).map((candidate) => candidate.id);
  await seedMemory(page, earlierIds.map(passedScenarioItem));
  await reloadAs(page, "Asha");
  await openStories(page);
  await expect(page.getByTestId(`slot-${scenario.number}`)).toHaveAttribute("data-status", "locked");
  await playScenarioSafely(page, previousStory);
  await page.getByTestId("go-home").click();
  await openStories(page);
}

test("bank OTP story: ruko, unsafe then safe, badge, progress persists", async ({ page }) => {
  await startAs(page, { name: "Asha", language: "en" });
  await unlockByPlayingPreviousStory(page);

  await page.getByTestId(`play-${scenario.id}`).click();
  await expect(page.getByTestId("screen-player")).toHaveAttribute("data-scenario", scenario.id);

  // setup -> action -> ruko
  await page.getByTestId("next-button").click();
  await page.getByTestId("next-button").click();
  await expect(page.getByTestId("ruko-overlay")).toBeVisible();
  // The caption must not cover anything inside the practice window.
  const captionBox = await page.getByTestId("ruko-caption").boundingBox();
  const windowBox = await page.getByTestId("shell-window").boundingBox();
  expect(captionBox).not.toBeNull();
  expect(windowBox).not.toBeNull();
  expect((captionBox?.y ?? 0) + (captionBox?.height ?? 0)).toBeLessThanOrEqual(windowBox?.y ?? 0);
  await expect(page.getByTestId("options")).toBeHidden();
  await expect(page.getByTestId("ruko-overlay")).toBeHidden();
  await expect(page.getByTestId("options")).toBeVisible();

  const ruko = choiceOptions(scenario, "ruko");
  await page.getByTestId(`option-${ruko.unsafe.id}`).click();
  await expectCaptionContains(page, content(ruko.unsafe.feedback ?? { en: "", hi: "" }, "en"));
  await page.getByTestId("next-button").click();

  // explain -> practise: unsafe first, retry, then safe.
  const practise = choiceOptions(scenario, "practise");
  await page.getByTestId(`option-${practise.unsafe.id}`).click();
  await expect(page.getByTestId("badge-missed")).toBeVisible();
  await expect(page.getByTestId(`badge-${scenario.id}`)).toBeHidden();

  // Leaving the failed result without retrying remembers it; play the story again from the list.
  await page.getByTestId("back-scenarios").click();
  await expect(page.getByTestId(`slot-${scenario.number}`)).toHaveAttribute("data-status", "done");
  await playScenarioSafely(page, scenario);

  await expect(page.getByTestId("scenario-result")).toBeVisible();
  await expect(page.getByTestId("badge-earned")).toBeVisible();
  await expect(page.getByTestId("key-lesson")).toHaveText(content(scenario.keyLesson, "en"));

  await page.getByTestId("go-home").click();
  const expectedProgress = uiString("progress", "en", { n: String(PASSED_BEFORE_OTP_STORY + 1), total: String(TOTAL_SCENARIOS) });
  await expect(page.getByTestId("progress-text")).toHaveText(expectedProgress);

  await openStories(page);
  await expect(page.getByTestId(`slot-${scenario.number}`)).toHaveAttribute("data-status", "passed");
  await expect(page.getByTestId(`slot-${nextScenario.number}`)).toHaveAttribute("data-status", "new");

  await page.reload();
  await page.getByTestId(`profile-Asha`).click();
  await expect(page.getByTestId(`badge-${scenario.id}`)).toBeVisible();
  await expect(page.getByTestId("progress-text")).toHaveText(expectedProgress);
});

test("practise unsafe then 'Try this part again' then safe earns the badge", async ({ page }) => {
  await startAs(page, { name: "Asha", language: "en" });
  await unlockByPlayingPreviousStory(page);
  await page.getByTestId(`play-${scenario.id}`).click();
  await page.getByTestId("next-button").click();
  await page.getByTestId("next-button").click();
  await expect(page.getByTestId("options")).toBeVisible();
  await page.getByTestId(`option-${choiceOptions(scenario, "ruko").safe.id}`).click();
  await page.getByTestId("next-button").click();
  await page.getByTestId(`option-${choiceOptions(scenario, "practise").unsafe.id}`).click();
  await expect(page.getByTestId("badge-missed")).toBeVisible();
  await page.getByTestId("retry-practise").click();
  await expect(page.getByTestId("scenario-result")).toBeHidden();
  await page.getByTestId(`option-${choiceOptions(scenario, "practise").safe.id}`).click();
  await expect(page.getByTestId("badge-earned")).toBeVisible();
  await expect(page.getByTestId("retry-practise")).toBeHidden();

  // Only the final, passed completion is remembered: one scenario record, and the badge shows at home.
  await page.getByTestId("go-home").click();
  await expect(page.getByTestId(`badge-${scenario.id}`)).toBeVisible();
});
