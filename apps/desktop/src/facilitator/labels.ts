import type { LocalizedText, QuizScore, TaskDef } from "@saarthi/core";
import { uiText } from "../ui-strings";

/** Title of a task, or a neutral "a task" for ids the installed content no longer has. */
export function taskTitle(tasks: TaskDef[], taskId: string): LocalizedText {
  return tasks.find((task) => task.id === taskId)?.title ?? uiText("memUnknownTask");
}

export function formatQuiz(score: QuizScore | null, placeholder: string): string {
  return score ? `${score.score}/${score.total}` : placeholder;
}
