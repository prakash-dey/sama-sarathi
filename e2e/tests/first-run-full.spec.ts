import { expect, test } from "@playwright/test";
import { quiz, scenarios } from "@saarthi/content";
import { createProfile, expectCaptionContains, openApp, QUIZ_QUESTION_COUNT, readStorage, takeQuiz, uiString, walkIntro } from "./helpers";

test("first run: explanation slides, consent toggle, 10-question pre-check, lands in story 1", async ({ page }) => {
  expect(quiz.questions).toHaveLength(QUIZ_QUESTION_COUNT);
  await openApp(page);
  await createProfile(page, { name: "Asha", language: "en" });

  // Slide 1: the eye icon and what Saarthi watches, spoken and captioned.
  await expect(page.getByTestId("intro-icon-1")).toBeVisible();
  await expectCaptionContains(page, uiString("introBodyWatch", "en"));
  await expect(page.getByTestId("consent-toggle")).toBeHidden();
  await page.getByTestId("intro-next").click();
  await expectCaptionContains(page, uiString("introBodyMemory", "en"));
  await page.getByTestId("intro-next").click();
  await expectCaptionContains(page, uiString("introBodyPause", "en"));

  // Consent starts off; the learner turns it on.
  const toggle = page.getByTestId("consent-toggle");
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("intro-start").click();

  // Pre-check: 10 questions, no right/wrong feedback while answering.
  await expect(page.getByTestId("quiz-counter")).toHaveText(uiString("quizQuestionOf", "en", { a: "1", b: String(QUIZ_QUESTION_COUNT) }));
  await page.getByTestId(`quiz-option-${quiz.questions[0]?.options[0]?.id ?? ""}`).click();
  await expect(page.getByTestId("quiz-counter")).toHaveText(uiString("quizQuestionOf", "en", { a: "2", b: String(QUIZ_QUESTION_COUNT) }));
  await expect(page.getByTestId("saarthi-bubble")).not.toContainText(/correct|wrong/i);
  for (const question of quiz.questions.slice(1)) await page.getByTestId(`quiz-option-${question.options[0]?.id ?? ""}`).click();
  await expect(page.getByTestId("screen-quiz-summary")).toBeVisible();
  await page.getByTestId("quiz-continue").click();
  await expect(page.getByTestId("screen-player")).toHaveAttribute("data-scenario", scenarios[0]?.id ?? "");

  // What was stored: a pseudonymous code, the consent, and the 10 answers.
  const stored = await readStorage(page);
  expect(stored.profiles[0]).toMatchObject({ name: "Asha", allowFacilitatorDetail: true });
  expect(String(stored.profiles[0]?.["code"])).toMatch(/^L-[A-Z2-9]{4}$/);
  const quizRecord = stored.memory.find((record) => record.item["kind"] === "quiz");
  expect(quizRecord?.item).toMatchObject({ kind: "quiz", quizId: "pre", total: QUIZ_QUESTION_COUNT });
  expect(quizRecord?.item["answers"]).toHaveLength(QUIZ_QUESTION_COUNT);
});

test("first run: consent stays off unless the learner turns it on, and a returning learner goes straight Home", async ({ page }) => {
  await openApp(page);
  await createProfile(page, { name: "Asha", language: "en" });
  await walkIntro(page);
  await takeQuiz(page);
  await page.getByTestId("quiz-continue").click();
  await expect(page.getByTestId("screen-player")).toBeVisible();
  expect((await readStorage(page)).profiles[0]).toMatchObject({ allowFacilitatorDetail: false });

  await page.reload();
  await page.getByTestId("profile-Asha").click();
  await expect(page.getByTestId("screen-home")).toBeVisible();
  await expect(page.getByTestId("suggested-scenario")).toContainText(scenarios[0] ? (scenarios[0].title.en) : "");
  await expect(page.getByTestId("go-precheck")).toBeHidden();
});
