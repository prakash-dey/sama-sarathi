import type { Scenario, TaskDef } from "@saarthi/core";
import { loadScenario, loadTask } from "./validate.ts";

import s01 from "../scenarios/s01-strong-password.json";
import s06 from "../scenarios/s06-bank-otp.json";
import s07 from "../scenarios/s07-phishing-email.json";
import createFolder from "../tasks/files.create-folder.json";
import renameFile from "../tasks/files.rename-file.json";
import deleteFile from "../tasks/files.delete-file.json";

export { loadScenario, loadTask, ContentError } from "./validate.ts";

/** All shipped scenarios, sorted by curriculum number. Validated at load time. */
export const scenarios: Scenario[] = [s01, s06, s07]
  .map((j) => loadScenario(j))
  .sort((a, b) => a.number - b.number);

/** All shipped tasks. Validated at load time. */
export const tasks: TaskDef[] = [createFolder, renameFile, deleteFile].map((j) => loadTask(j));
