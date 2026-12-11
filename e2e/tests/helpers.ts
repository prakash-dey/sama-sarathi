import { expect, type Locator, type Page } from "@playwright/test";
import { guideLexicon, quiz, scenarios, tasks } from "@saarthi/content";
import { fill, localize, type Lang, type LocalizedText, type Scenario, type TaskDef } from "@saarthi/core";
// UI chrome strings live in the app; reading them keeps the tests from retyping them.
import { SEED_FILES } from "../../apps/desktop/src/config";
import { STRINGS, type UiKey } from "../../apps/desktop/src/ui-strings";

export const FOLDER_NAME = "Photos";
export const SCENARIO_BANK_OTP = "s06-bank-otp";
export const SCENARIO_PHISHING_EMAIL = "s07-phishing-email";
export const TASK_CREATE_FOLDER = "files.create-folder";
export const TASK_DELETE_FILE = "files.delete-file";
export const TASK_RENAME_FILE = "files.rename-file";

/** Name of the n-th file the practice desktop starts with in a folder (read from the app's seed data). */
export function seedFileName(folder: keyof typeof SEED_FILES, index: number): string {
  const entry = SEED_FILES[folder]?.[index];
  if (!entry) throw new Error(`No seed file ${index} in ${folder}`);
  return entry.name;
}

export function findScenario(id: string): Scenario {
  const scenario = scenarios.find((candidate) => candidate.id === id);
  if (!scenario) throw new Error(`Unknown scenario ${id}`);
  return scenario;
}

export function findTask(id: string): TaskDef {
  const task = tasks.find((candidate) => candidate.id === id);
  if (!task) throw new Error(`Unknown task ${id}`);
  return task;
}

/** UI chrome text in one language, with ${vars} filled. */
export function uiString(key: UiKey, lang: Lang, vars: Record<string, string> = {}): string {
  return fill(localize(STRINGS[key] as LocalizedText, lang), vars);
}

/** Content text in one language, with ${vars} filled. */
export function content(text: LocalizedText, lang: Lang, vars: Record<string, string> = {}): string {
  return fill(localize(text, lang), vars);
}

export function caption(page: Page): Locator {
  return page.getByTestId("saarthi-caption");
}

export async function expectCaption(page: Page, expected: string): Promise<void> {
  await expect(caption(page)).toHaveText(expected);
}

export async function expectCaptionContains(page: Page, expected: string): Promise<void> {
  await expect(caption(page)).toContainText(expected);
}

export interface LearnerSetup {
  name: string;
  language: Lang;
}

export const QUIZ_QUESTION_COUNT = 10;
export const INTRO_SLIDE_COUNT = 3;
const ACTIVE_LEARNER_KEY = "saarthi:v1:active";
const PROFILES_KEY = "saarthi:v1:profiles";
const MEMORY_KEY_PREFIX = "saarthi:v1:memory:";

/** Name, avatar, language: the start of the new-learner wizard, ending on the explanation slides. */
export async function createProfile(page: Page, setup: LearnerSetup): Promise<void> {
  await page.getByTestId("new-learner").click();
  await page.getByTestId(`lang-${setup.language}`).click();
  await page.getByTestId("avatar-next").click();
  await page.getByTestId("name-input").fill(setup.name);
  await page.getByTestId("create-profile").click();
  await expect(page.getByTestId("screen-intro")).toBeVisible();
}

/** Clicks through the three explanation slides; `consent` sets the "let my teacher see" toggle. */
export async function walkIntro(page: Page, consent = false): Promise<void> {
  for (let slide = 1; slide < INTRO_SLIDE_COUNT; slide++) await page.getByTestId("intro-next").click();
  if (consent) await page.getByTestId("consent-toggle").click();
  await page.getByTestId("intro-start").click();
  await expect(page.getByTestId("screen-quiz")).toBeVisible();
}

/** Answers every quiz question: the correct option, or the first one. */
export async function takeQuiz(page: Page, answer: "correct" | "first" = "first"): Promise<void> {
  for (const question of quiz.questions) {
    const option = answer === "correct" ? (question.options.find((candidate) => candidate.correct) ?? question.options[0]) : question.options[0];
    if (!option) throw new Error(`Quiz question ${question.id} has no options`);
    await page.getByTestId(`quiz-option-${option.id}`).click();
  }
  await expect(page.getByTestId("screen-quiz-summary")).toBeVisible();
}

/**
 * Walks the whole first-run flow (wizard, explanation, pre-check) and leaves Saarthi in the
 * first story, as a new learner would be.
 */
export async function completeFirstRun(page: Page, setup: LearnerSetup, consent = false): Promise<void> {
  await createProfile(page, setup);
  await walkIntro(page, consent);
  await takeQuiz(page);
  await page.getByTestId("quiz-continue").click();
  await expect(page.getByTestId("screen-player")).toHaveAttribute("data-scenario", scenarios[0]?.id ?? "");
}

/** The single place tests make a learner: full first run, then back to Home so tests start from there. */
export async function createLearner(page: Page, setup: LearnerSetup): Promise<void> {
  await completeFirstRun(page, setup);
  await page.getByTestId("back-scenarios").click();
  await page.getByTestId("back-home").click();
  await expect(page.getByTestId("screen-home")).toBeVisible();
}

/** What the app has stored in this browser: profiles and the signed-in learner's memory records. */
export async function readStorage(page: Page): Promise<{ profiles: Record<string, unknown>[]; memory: { id: string; item: Record<string, unknown> }[]; keys: string[] }> {
  return page.evaluate(
    ({ activeKey, profilesKey, memoryPrefix }) => {
      const activeId = window.localStorage.getItem(activeKey);
      const profiles = JSON.parse(window.localStorage.getItem(profilesKey) ?? "[]");
      const memory = activeId ? JSON.parse(window.localStorage.getItem(`${memoryPrefix}${activeId}`) ?? "[]") : [];
      return { profiles, memory, keys: Object.keys(window.localStorage) };
    },
    { activeKey: ACTIVE_LEARNER_KEY, profilesKey: PROFILES_KEY, memoryPrefix: MEMORY_KEY_PREFIX },
  );
}

/** Adds memory records for the signed-in learner straight into localStorage (then reload and pick the profile). */
export async function seedMemory(page: Page, items: Record<string, unknown>[]): Promise<void> {
  await page.evaluate(
    ({ activeKey, memoryPrefix, records }) => {
      const activeId = window.localStorage.getItem(activeKey);
      if (!activeId) throw new Error("No signed-in learner to seed");
      const key = `${memoryPrefix}${activeId}`;
      const existing = JSON.parse(window.localStorage.getItem(key) ?? "[]");
      const added = (JSON.parse(records) as Record<string, unknown>[]).map((item, index) => ({ id: `seed-${index}`, learnerId: activeId, at: "2026-01-02T00:00:00.000Z", item }));
      window.localStorage.setItem(key, JSON.stringify([...existing, ...added]));
    },
    { activeKey: ACTIVE_LEARNER_KEY, memoryPrefix: MEMORY_KEY_PREFIX, records: JSON.stringify(items) },
  );
}

/** A passed-scenario memory item. */
export function passedScenarioItem(scenarioId: string): Record<string, unknown> {
  return { kind: "scenario", result: { scenarioId, attempt: 1, practisePassed: true, firstTrySafe: 1, firstTryTotal: 1, hintsUsed: 0, skipped: false } };
}

/** Reloads the app and signs the named learner back in. */
export async function reloadAs(page: Page, name: string): Promise<void> {
  await page.reload();
  await page.getByTestId(`profile-${name}`).click();
  await expect(page.getByTestId("screen-home")).toBeVisible();
}

/** Fresh app with empty storage (each Playwright test already gets a new context). */
export async function openApp(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.getByTestId("screen-welcome")).toBeVisible();
}

export async function startAs(page: Page, setup: LearnerSetup): Promise<void> {
  await openApp(page);
  await createLearner(page, setup);
}

export async function goHome(page: Page): Promise<void> {
  await page.getByTestId("back-home").or(page.getByTestId("go-home")).first().click();
  await expect(page.getByTestId("screen-home")).toBeVisible();
}

export async function openStories(page: Page): Promise<void> {
  await page.getByTestId("go-scenarios").click();
  await expect(page.getByTestId("screen-scenarios")).toBeVisible();
}

export async function openMemory(page: Page): Promise<void> {
  await page.getByTestId("go-memory").click();
  await expect(page.getByTestId("screen-memory")).toBeVisible();
}

export async function openSettings(page: Page): Promise<void> {
  await page.getByTestId("go-settings").click();
  await expect(page.getByTestId("screen-settings")).toBeVisible();
}

export async function askForTask(page: Page, question: string): Promise<void> {
  await page.getByTestId("ask-input").fill(question);
  await page.getByTestId("ask-submit").click();
  await expect(page.getByTestId("screen-task")).toBeVisible();
}

/** Asks Saarthi using the first English alias of a task, as a learner would type it. */
export async function startTask(page: Page, task: TaskDef): Promise<void> {
  const alias = task.aliases.en[0];
  if (!alias) throw new Error(`Task ${task.id} has no English alias`);
  await askForTask(page, alias);
}

export function stepCounter(page: Page): Locator {
  return page.getByTestId("step-counter");
}

export async function expectStep(page: Page, stepNumber: number, task: TaskDef, lang: Lang = "en"): Promise<void> {
  await expect(stepCounter(page)).toHaveText(uiString("stepOf", lang, { a: String(stepNumber), b: String(task.steps.length) }));
}

/** Practice-desktop actions, one per guide step. */
export async function openExplorer(page: Page): Promise<void> {
  await page.getByTestId("taskbar-file-explorer").click();
}

export async function openFolder(page: Page, folder: "documents" | "desktop" | "downloads" | "pictures"): Promise<void> {
  await page.getByTestId(`nav-${folder}`).click();
}

export async function startNewFolder(page: Page): Promise<void> {
  await page.getByTestId("new-button").click();
  await page.getByTestId("menu-folder").click();
}

export async function typeFolderName(page: Page, name: string): Promise<void> {
  await page.getByTestId("name-edit").fill(name);
  await page.getByTestId("name-edit").press("Enter");
}

/** Text the guide shows for "folder made in the wrong place". */
export function offTrackText(wrongPlace: "desktop" | "documents", rightPlace: "desktop" | "documents", name: string, lang: Lang = "en"): string {
  const { places, itemTypes, offTrackCreated } = guideLexicon;
  return content(offTrackCreated, lang, {
    itemType: localize(itemTypes["folder"] as LocalizedText, lang),
    name,
    wrongPlace: localize(places[wrongPlace] as LocalizedText, lang),
    rightPlace: localize(places[rightPlace] as LocalizedText, lang),
  });
}

export interface ChoiceOptions {
  safe: { id: string; feedback?: LocalizedText };
  unsafe: { id: string; feedback?: LocalizedText };
}

/** The first safe and first unsafe option of a choice node, read from the scenario content. */
export function choiceOptions(scenario: Scenario, nodeId: string): ChoiceOptions {
  const node = scenario.nodes[nodeId];
  if (!node || node.interaction.type !== "choice") throw new Error(`${scenario.id}/${nodeId} is not a choice node`);
  const safe = node.interaction.options.find((option) => option.safe);
  const unsafe = node.interaction.options.find((option) => !option.safe);
  if (!safe || !unsafe) throw new Error(`${scenario.id}/${nodeId} needs a safe and an unsafe option`);
  return { safe, unsafe };
}

/** Plays a story from its start, always choosing the safe option, until the result card shows. */
export async function playScenarioSafely(page: Page, scenario: Scenario): Promise<void> {
  await page.getByTestId(`play-${scenario.id}`).click();
  await expect(page.getByTestId("screen-player")).toHaveAttribute("data-scenario", scenario.id);
  let nodeId: string | undefined = scenario.start;
  while (nodeId) {
    const node: Scenario["nodes"][string] | undefined = scenario.nodes[nodeId];
    if (!node) throw new Error(`Missing node ${nodeId}`);
    if (node.interaction.type === "continue") {
      await page.getByTestId("next-button").click();
      nodeId = node.interaction.next;
    } else if (node.interaction.type === "choice") {
      const { safe } = choiceOptions(scenario, nodeId);
      await page.getByTestId(`option-${safe.id}`).click();
      nodeId = node.interaction.options.find((option) => option.id === safe.id)?.next;
    } else {
      nodeId = undefined;
    }
  }
  await expect(page.getByTestId("scenario-result")).toBeVisible();
}

/** Asserts the pointer ring is visible and overlaps the target element's box. */
export async function expectPointerOver(page: Page, target: Locator): Promise<void> {
  const pointer = page.getByTestId("pointer");
  await expect(pointer).toBeVisible();
  await expect
    .poll(async () => {
      const pointerBox = await pointer.boundingBox();
      const targetBox = await target.boundingBox();
      if (!pointerBox || !targetBox) return false;
      const overlapWidth = Math.min(pointerBox.x + pointerBox.width, targetBox.x + targetBox.width) - Math.max(pointerBox.x, targetBox.x);
      const overlapHeight = Math.min(pointerBox.y + pointerBox.height, targetBox.y + targetBox.height) - Math.max(pointerBox.y, targetBox.y);
      return overlapWidth > 0 && overlapHeight > 0;
    })
    .toBe(true);
}

/** Does the first four guide steps (Explorer, Documents, New, Folder), leaving the name box open. */
export async function doStepsUpToNameBox(page: Page, task: TaskDef): Promise<void> {
  await openExplorer(page);
  await expectStep(page, 2, task);
  await openFolder(page, "documents");
  await expectStep(page, 3, task);
  await page.getByTestId("new-button").click();
  await expectStep(page, 4, task);
  await page.getByTestId("menu-folder").click();
  await expectStep(page, 5, task);
}

/** Finishes the create-folder task in the right place (Documents). */
export async function completeCreateFolderTask(page: Page, folderName: string): Promise<void> {
  const task = findTask(TASK_CREATE_FOLDER);
  await startTask(page, task);
  await doStepsUpToNameBox(page, task);
  await typeFolderName(page, folderName);
  await expect(page.getByTestId("task-finished")).toBeVisible();
}

export async function selectFile(page: Page, name: string): Promise<void> {
  await page.getByTestId(`item-${name}`).click();
}

/** Starts renaming the selected file with F2, as the task tells the learner to. */
export async function startRenameWithKeyboard(page: Page): Promise<void> {
  await page.keyboard.press("F2");
  await expect(page.getByTestId("name-edit")).toBeVisible();
}
