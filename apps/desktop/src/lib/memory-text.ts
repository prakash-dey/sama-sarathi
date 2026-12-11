import { localize, type LocalizedText, type MemoryRecord } from "@saarthi/core";
import type { ContentBundle } from "../content-bundle";
import { uiText } from "../ui-strings";
import { buildLocalized } from "./localized-text";

function taskTitle(tasks: ContentBundle["tasks"], taskId: string | undefined): LocalizedText {
  return tasks.find((task) => task.id === taskId)?.title ?? uiText("memUnknownTask");
}

function withTitle(key: Parameters<typeof uiText>[0], title: LocalizedText, extra: Record<string, string> = {}): LocalizedText {
  return buildLocalized((lang) => {
    const part = localize(title, lang);
    return localize(uiText(key, { ...extra, task: part, title: part }), lang);
  });
}

/** One remembered record in plain language (every language). Never shows anything that is not stored. */
export function describeMemory(record: MemoryRecord, content: Pick<ContentBundle, "scenarios" | "tasks">): LocalizedText {
  const { scenarios, tasks } = content;
  const item = record.item;
  switch (item.kind) {
    case "lastSession":
      return item.scenarioId
        ? withTitle("memLastSessionStory", scenarios.find((scenario) => scenario.id === item.scenarioId)?.title ?? uiText("memUnknownTask"))
        : withTitle("memLastSession", taskTitle(tasks, item.taskId));
    case "taskDone": {
      const detail = Object.values(item.vars)[0];
      return detail ? withTitle("memTaskDoneWith", taskTitle(tasks, item.taskId), { name: detail }) : withTitle("memTaskDone", taskTitle(tasks, item.taskId));
    }
    case "struggle":
      return withTitle("memStruggle", taskTitle(tasks, item.taskId));
    case "question":
      return uiText("memQuestion", { text: item.text });
    case "scenario": {
      const title = scenarios.find((scenario) => scenario.id === item.result.scenarioId)?.title ?? uiText("memUnknownTask");
      const key = item.result.skipped ? "memScenarioSkipped" : item.result.practisePassed ? "memScenarioPassed" : "memScenarioDone";
      return withTitle(key, title);
    }
    case "quiz":
      return uiText("memQuiz", { score: String(item.score), total: String(item.total) });
    case "stepHelp":
      return withTitle("memStepHelp", taskTitle(tasks, item.taskId), { step: String(item.stepIndex + 1) });
  }
}
