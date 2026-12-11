import { describe, expect, test, vi as vitestMock } from "vitest";
import type {
  CheckResult,
  CheckSpec,
  GuideLexicon,
  Lang,
  ScreenRect,
  SystemAdapter,
  SystemEvent,
  TaskDef,
  TaskEffect,
  UiTarget,
} from "@saarthi/core";
import { MockAdapter } from "./mock-adapter";
import { TaskDriver } from "./driver";

const localized = (en: string) => ({ en, hi: `hi:${en}` });

/** Platform stays independent of @saarthi/content, so tests carry their own tiny lexicon. */
const lexicon: GuideLexicon = {
  places: {
    documents: localized("Documents"),
    desktop: localized("Desktop"),
    downloads: localized("Downloads"),
    pictures: localized("Pictures"),
    home: localized("Home"),
    other: localized("elsewhere"),
  },
  itemTypes: { file: localized("file"), folder: localized("folder") },
  offTrackCreated: localized('${itemType} "${name}" is in ${wrongPlace}, not ${rightPlace}'),
};

const newFolderBtn: UiTarget = { role: "button", name: localized("New folder"), app: "file-explorer" };

const task: TaskDef = {
  id: "files.create-folder",
  category: "files",
  title: localized("Create a folder"),
  aliases: { en: ["make folder"], hi: [] },
  done: localized("Done! Your folder ${name} is ready."),
  supportedOs: ["windows11"],
  steps: [
    { id: "open", say: localized("Open File Explorer"), check: { kind: "appActive", app: "file-explorer" }, platforms: {} },
    {
      id: "docs",
      say: localized("Go to Documents"),
      hint: localized("Click Documents on the left"),
      check: { kind: "folderShowing", app: "file-explorer", folder: "documents" },
      platforms: {},
    },
    {
      id: "make",
      say: localized("Click New folder and type a name"),
      hint: localized("Press the New folder button"),
      check: { kind: "created", in: "documents", itemType: "folder", captureAs: "name" },
      platforms: { windows11: { target: newFolderBtn } },
    },
  ],
};

async function flush(): Promise<void> {
  for (let index = 0; index < 20; index++) await Promise.resolve();
}

function setup() {
  let clock = 1_000_000;
  const now = () => clock;
  const adapter = new MockAdapter({ now });
  const evaluate = vitestMock.spyOn(adapter, "evaluate");
  const effects: TaskEffect[] = [];
  const driver = new TaskDriver(task, adapter, { onEffect: (effect) => effects.push(effect) }, { lexicon, now });
  const advance = (millis: number) => {
    clock += millis;
  };
  const tick = async (millis = 1000) => {
    advance(millis);
    driver.tick();
    await flush();
  };
  return { adapter, evaluate, effects, driver, advance, tick };
}

describe("TaskDriver with MockAdapter", () => {
  test("drives the whole create-folder flow", async () => {
    const { adapter, evaluate, effects, driver } = setup();
    driver.start();
    await flush();
    expect(effects[0]).toMatchObject({ type: "speak", text: { en: "Open File Explorer" } });
    expect(driver.state.stepIndex).toBe(0);

    adapter.setActiveApp("file-explorer");
    await flush();
    expect(driver.state.stepIndex).toBe(1);
    expect(effects.some((effect) => effect.type === "speak" && effect.text.en === "Go to Documents")).toBe(true);

    adapter.showFolder("file-explorer", "documents"); // emits appActive: re-checked without a tick
    await flush();
    expect(driver.state.stepIndex).toBe(2);
    expect(effects.some((effect) => effect.type === "point" && effect.target?.name.en === "New folder")).toBe(true);

    adapter.createItem("documents", "Bills", "folder");
    await flush();
    expect(driver.state.status).toBe("completed");
    const done = effects.find((effect) => effect.type === "completed");
    expect(done).toMatchObject({ type: "completed", result: { unaided: true, vars: { name: "Bills" }, cancelled: false } });
    expect(effects.some((effect) => effect.type === "speak" && effect.text.en === "Done! Your folder Bills is ready.")).toBe(true);
    expect(effects.some((effect) => effect.type === "runCheck")).toBe(false);
    expect(evaluate.mock.calls.length).toBeLessThanOrEqual(10);
  });

  test("resumes at the saved step", async () => {
    const { adapter, effects, driver } = setup();
    const resumed = new TaskDriver(task, adapter, { onEffect: (effect) => effects.push(effect) }, { lexicon, startStepIndex: 1 });
    resumed.start();
    await flush();
    expect(resumed.state.stepIndex).toBe(1);
    expect(effects[0]).toMatchObject({ type: "speak", text: { en: "Go to Documents" } });
    adapter.setActiveApp("file-explorer");
    adapter.showFolder("file-explorer", "documents");
    await flush();
    expect(resumed.state.stepIndex).toBe(2);
    resumed.stop();
    driver.stop();
  });

  test("reports off-track when the folder is created in the wrong place", async () => {
    const { adapter, effects, driver } = setup();
    driver.start();
    adapter.setActiveApp("file-explorer");
    await flush();
    adapter.showFolder("file-explorer", "documents");
    await flush();
    expect(driver.state.stepIndex).toBe(2);
    adapter.createItem("desktop", "Oops", "folder");
    await flush();
    const off = effects.find((effect) => effect.type === "offTrack");
    expect(off).toMatchObject({ type: "offTrack", observed: 'folder "Oops" created in desktop' });
    expect(driver.state.status).toBe("running");
    expect(driver.state.stepIndex).toBe(2);
  });

  test("offers help after 20 s of inactivity", async () => {
    const { effects, driver, tick } = setup();
    driver.start();
    await flush();
    await tick(19_000);
    expect(effects.filter((effect) => effect.type === "speak")).toHaveLength(1);
    await tick(1_000);
    const speaks = effects.filter((effect) => effect.type === "speak");
    expect(speaks).toHaveLength(2);
    expect(driver.state.hintsUsed).toBe(1);
  });

  test("does not run away on evaluate calls", async () => {
    const { adapter, evaluate, driver } = setup();
    driver.start();
    await flush();
    // Initial check fails and nothing changes: exactly one call, no spinning.
    await flush();
    expect(evaluate).toHaveBeenCalledTimes(1);
    adapter.setActiveApp("file-explorer");
    await flush();
    adapter.showFolder("file-explorer", "documents");
    adapter.setActiveApp("file-explorer");
    await flush();
    adapter.createItem("documents", "A", "folder");
    await flush();
    expect(driver.state.status).toBe("completed");
    expect(evaluate.mock.calls.length).toBeLessThanOrEqual(6);
  });

  test("ignores everything after stop()", async () => {
    const { adapter, evaluate, effects, driver } = setup();
    driver.start();
    await flush();
    const checksBefore = evaluate.mock.calls.length;
    const effectsBefore = effects.length;
    driver.stop();
    adapter.setActiveApp("file-explorer");
    driver.tick();
    driver.send({ type: "hint", at: 1 });
    await flush();
    expect(evaluate.mock.calls.length).toBe(checksBefore);
    expect(effects.length).toBe(effectsBefore);
    expect(driver.state.stepIndex).toBe(0);
  });

  test("handles cancel as terminal", async () => {
    const { effects, driver, evaluate } = setup();
    driver.start();
    await flush();
    driver.send({ type: "cancel" });
    expect(driver.state.status).toBe("cancelled");
    expect(effects.at(-1)).toMatchObject({ type: "completed", result: { cancelled: true } });
    driver.tick();
    await flush();
    expect(evaluate).toHaveBeenCalledTimes(1);
  });

  test("asks for risk confirmation before running checks", async () => {
    const adapter = new MockAdapter();
    const evaluate = vitestMock.spyOn(adapter, "evaluate");
    const effects: TaskEffect[] = [];
    const risky: TaskDef = { ...task, risky: { tip: localized("Be careful") } };
    const driver = new TaskDriver(risky, adapter, { onEffect: (effect) => effects.push(effect) }, { lexicon });
    driver.start();
    await flush();
    expect(driver.state.status).toBe("confirming-risk");
    expect(effects).toEqual([{ type: "speak", text: localized("Be careful") }]);
    expect(evaluate).not.toHaveBeenCalled();
    driver.send({ type: "confirmRisk", proceed: true, at: 1 });
    await flush();
    expect(driver.state.status).toBe("running");
    expect(evaluate).toHaveBeenCalledTimes(1);
  });
});

describe("TaskDriver stale results", () => {
  test("ignores a result for a step that has already moved on, then re-checks the current step", async () => {
    let clock = 5_000;
    const pending: { check: CheckSpec; resolve: (result: CheckResult) => void }[] = [];
    const listeners = new Set<(event: SystemEvent) => void>();
    const adapter: SystemAdapter = {
      os: "windows11",
      evaluate: (check) => new Promise<CheckResult>((resolve) => pending.push({ check, resolve })),
      locate: async (_target: UiTarget, _lang: Lang): Promise<ScreenRect | null> => null,
      subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    };
    const effects: TaskEffect[] = [];
    const driver = new TaskDriver(task, adapter, { onEffect: (effect) => effects.push(effect) }, { lexicon, now: () => clock });
    driver.start();
    expect(pending).toHaveLength(1);
    expect(pending[0]?.check.kind).toBe("appActive");

    // Learner-confirmed pass sneaks in while the adapter is still evaluating step 0.
    clock += 10;
    driver.send({ type: "checkResult", result: { status: "pass" }, at: clock });
    expect(driver.state.stepIndex).toBe(1);
    expect(pending).toHaveLength(1); // step 1 check queued behind the in-flight one

    // The slow step-0 result finally arrives: a pass for the OLD step must not advance step 1.
    pending[0]?.resolve({ status: "pass" });
    await flush();
    expect(driver.state.stepIndex).toBe(1);
    // ...and the current step is checked next.
    expect(pending).toHaveLength(2);
    expect(pending[1]?.check.kind).toBe("folderShowing");
    pending[1]?.resolve({ status: "fail" });
    await flush();
    expect(driver.state.stepIndex).toBe(1);
    expect(pending).toHaveLength(2); // failed, nothing changed: no further evaluate
  });
});

describe("TaskDriver checking state", () => {
  test("reports when a check starts and when its answer is back", async () => {
    const pending: { resolve: (result: CheckResult) => void }[] = [];
    const adapter: SystemAdapter = {
      os: "windows11",
      evaluate: () => new Promise<CheckResult>((resolve) => pending.push({ resolve })),
      locate: async (): Promise<ScreenRect | null> => null,
      subscribe: () => () => undefined,
    };
    const changes: boolean[] = [];
    const driver = new TaskDriver(task, adapter, { onEffect: () => undefined, onCheckingChange: (checking) => changes.push(checking) }, { lexicon });
    expect(driver.isChecking).toBe(false);
    driver.start();
    expect(driver.isChecking).toBe(true);
    expect(changes).toEqual([true]);
    pending[0]?.resolve({ status: "fail" });
    await flush();
    expect(driver.isChecking).toBe(false);
    expect(changes).toEqual([true, false]);
  });
});
