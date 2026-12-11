import { expect, test } from "@playwright/test";
import { quiz } from "@saarthi/content";
import { TOTAL_SCENARIOS } from "../../apps/desktop/src/curriculum";
import { passedScenarioItem, QUIZ_QUESTION_COUNT, readStorage, reloadAs, seedMemory, startAs, takeQuiz, uiString } from "./helpers";

test("post-check is offered after all 17 stories are passed, compares with the pre-check and is saved", async ({ page }) => {
  await startAs(page, { name: "Asha", language: "en" });
  await expect(page.getByTestId("go-postcheck")).toBeHidden();

  const seeded = Array.from({ length: TOTAL_SCENARIOS }, (_unused, index) => passedScenarioItem(`seed-story-${index + 1}`));
  await seedMemory(page, seeded);
  await reloadAs(page, "Asha");
  await expect(page.getByTestId("progress-text")).toHaveText(uiString("progress", "en", { n: String(TOTAL_SCENARIOS), total: String(TOTAL_SCENARIOS) }));
  await page.getByTestId("go-postcheck").click();

  await expect(page.getByTestId("screen-quiz")).toHaveAttribute("data-quiz", "post");
  await takeQuiz(page, "correct");
  await expect(page.getByTestId("quiz-score")).toHaveText(uiString("quizScorePost", "en", { score: String(QUIZ_QUESTION_COUNT), total: String(QUIZ_QUESTION_COUNT) }));
  // The first-run pre-check answered the first option every time.
  const firstOptionCorrect = quiz.questions.filter((question) => question.options[0]?.correct).length;
  await expect(page.getByTestId("quiz-before")).toHaveText(uiString("quizBefore", "en", { score: String(firstOptionCorrect), total: String(QUIZ_QUESTION_COUNT) }));
  await page.getByTestId("quiz-continue").click();

  await expect(page.getByTestId("postcheck-score")).toBeVisible();
  await expect(page.getByTestId("go-postcheck")).toBeHidden();
  const quizzes = (await readStorage(page)).memory.filter((record) => record.item["kind"] === "quiz");
  expect(quizzes.map((record) => record.item["quizId"]).sort()).toEqual(["post", "pre"]);
});
