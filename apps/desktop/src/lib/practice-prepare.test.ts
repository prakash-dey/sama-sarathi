import { tasks } from "@saarthi/content";
import { resolveStep, type CheckSpec, type TaskDef } from "@saarthi/core";
import { describe, expect, it } from "vitest";
import { prepareActions, type PrepareVocabulary } from "./practice-prepare";

const vocabulary: PrepareVocabulary = { explorerApp: "file-explorer", menuNames: { new: ["New", "Folder"], item: ["Rename", "Delete"] }, editRole: "edit" };

function checksBefore(task: TaskDef, stepIndex: number): CheckSpec[] {
  return task.steps.slice(0, stepIndex).map((_step, index) => resolveStep(task, "windows11", index).check);
}
function taskById(id: string): TaskDef {
  const task = tasks.find((candidate) => candidate.id === id);
  if (!task) throw new Error(id);
  return task;
}

describe("prepareActions", () => {
  it("does nothing at the first step", () => {
    expect(prepareActions([], vocabulary)).toEqual([]);
  });

  it("opens Explorer and the folder from appActive and folderShowing checks", () => {
    const create = taskById("files.create-folder");
    expect(prepareActions(checksBefore(create, 2), vocabulary)).toEqual([{ type: "openExplorer" }, { type: "openFolder", folder: "documents" }]);
  });

  it("opens the New menu when the next step is to pick Folder from it", () => {
    const create = taskById("files.create-folder");
    expect(prepareActions(checksBefore(create, 3), vocabulary).at(-1)).toEqual({ type: "openMenu", menu: "new" });
  });

  it("starts a new-folder name box after the Folder item was clicked", () => {
    const create = taskById("files.create-folder");
    expect(prepareActions(checksBefore(create, 4), vocabulary).at(-1)).toEqual({ type: "startEditing", mode: "new" });
  });

  it("selects a file, then starts a rename for the rename task", () => {
    const rename = taskById("files.rename-file");
    expect(prepareActions(checksBefore(rename, 2), vocabulary)).toEqual([
      { type: "openFolder", folder: "documents" },
      { type: "select", itemType: "file" },
      { type: "startEditing", mode: "rename" },
    ]);
  });

  it("skips checks that are about files and cannot be replayed", () => {
    expect(prepareActions([{ kind: "created", in: "documents", itemType: "folder" }, { kind: "askLearner" }], vocabulary)).toEqual([]);
  });
});
