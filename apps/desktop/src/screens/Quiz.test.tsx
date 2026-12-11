import type { Quiz as QuizData, Transcript } from "@saarthi/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { AppProvider } from "../app-context";
import { TalkButton } from "../components/TalkButton";
import { createBrowserRuntime } from "../native/runtime";
import type { LevelledSpeechInput } from "../services/speech-input";
import { SilentSpeaker } from "../services/speech";
import { LocalLearnerStore } from "../services/store";
import { TEST_LEARNER } from "../test-helpers";
import { Quiz } from "./Quiz";

const FIXTURE: QuizData = {
  id: "fixture",
  questions: [1, 2, 3].map((number) => ({
    id: `q${number}`,
    module: "online-safety",
    prompt: { en: `Question ${number}?`, hi: `सवाल ${number}?` },
    options: [
      { id: `q${number}-wrong`, label: { en: "Share the OTP", hi: "OTP बताओ" }, correct: false },
      { id: `q${number}-right`, label: { en: "Hang up", hi: "फ़ोन काटो" }, correct: true },
    ],
  })),
};

class FakeSpeechInput implements LevelledSpeechInput {
  readonly available = true;
  constructor(private readonly heard: string | null) {}
  async startListening(): Promise<void> {}
  async stopListening(): Promise<Transcript | null> {
    return this.heard === null ? null : { text: this.heard, lang: "en" };
  }
  async level(): Promise<number> {
    return 0;
  }
}

function renderQuiz(speechInput?: LevelledSpeechInput, quizId: "pre" | "post" = "pre") {
  const store = new LocalLearnerStore();
  const runtime = { ...createBrowserRuntime(store), ...(speechInput ? { speechInput } : {}) };
  render(
    <AppProvider store={store} runtime={runtime} speaker={new SilentSpeaker()} initialRoute={{ name: "home" }} initialLearner={TEST_LEARNER}>
      <Quiz quizId={quizId} firstRun quizOverride={FIXTURE} />
      <TalkButton />
    </AppProvider>,
  );
  return store;
}

/** Hold the talk button, then release it: the transcript goes to the quiz. */
async function speak() {
  const button = await screen.findByTestId("talk-button");
  fireEvent.keyDown(button, { key: " " });
  fireEvent.keyUp(button, { key: " " });
}

describe("Quiz", () => {
  beforeEach(() => window.localStorage.clear());

  it("asks every question without telling right from wrong, then summarises and saves the answers", async () => {
    const store = renderQuiz();
    expect((await screen.findByTestId("quiz-counter")).textContent).toContain("1");
    fireEvent.click(screen.getByTestId("quiz-option-q1-right"));
    // No feedback while answering: the next question just appears.
    expect(screen.queryByText(/correct|wrong|right/i)).toBeNull();
    fireEvent.click(await screen.findByTestId("quiz-option-q2-wrong"));
    fireEvent.click(await screen.findByTestId("quiz-option-q3-right"));
    expect((await screen.findByTestId("quiz-score")).textContent).toContain("2 of 3");
    await waitFor(async () => {
      const saved = (await store.listMemory(TEST_LEARNER.id)).find((record) => record.item.kind === "quiz");
      expect(saved?.item).toMatchObject({ kind: "quiz", quizId: "pre", score: 2, total: 3 });
      expect(saved?.item.kind === "quiz" && saved.item.answers.map((answer) => answer.correct)).toEqual([true, false, true]);
    });
  });

  it("lets a learner answer by saying the option number or its words", async () => {
    renderQuiz(new FakeSpeechInput("two"));
    await speak();
    expect((await screen.findByTestId("quiz-counter")).textContent).toContain("2");
  });

  it("says it did not catch an answer it cannot match, and stays on the question", async () => {
    renderQuiz(new FakeSpeechInput("banana"));
    await speak();
    expect(await screen.findByTestId("quiz-not-heard")).toBeTruthy();
    expect(screen.getByTestId("quiz-counter").textContent).toContain("1");
  });

  it("has no talk button without speech input", async () => {
    renderQuiz();
    await screen.findByTestId("screen-quiz");
    expect(screen.queryByTestId("talk-button")).toBeNull();
  });

  it("answers with the number keys for keyboard-only learners", async () => {
    renderQuiz();
    await screen.findByTestId("screen-quiz");
    fireEvent.keyDown(window, { key: "2" });
    expect((await screen.findByTestId("quiz-counter")).textContent).toContain("2");
  });
});
