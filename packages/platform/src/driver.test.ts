import { describe, expect, it, vi } from "vitest";
import type {
  CheckResult,
  CheckSpec,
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

const lt = (en: string) => ({ en, hi: `hi:${en}` });

const newFolderBtn: UiTarget = { role: "button", name: lt("New folder"), app: "file-explorer" };

const task: TaskDef = {
  id: "files.create-folder",
  category: "files",
  title: lt("Create a folder"),
  aliases: { en: ["make folder"], hi: [] },
  done: lt("Done! Your folder ${name} is ready."),
  supportedOs: ["windows11"],
  steps: [
    { id: "open", say: lt("Open File Explorer"), check: { kind: "appActive", app: "file-explorer" }, platforms: {} },
    {
      id: "docs",
      say: lt("Go to Documents"),
      hint: lt("Click Documents on the left"),
      check: { kind: "folderShowing", app: "file-explorer", folder: "documents" },
      platforms: {},
    },
    {
      id: "make",
      say: lt("Click New folder and type a name"),
      hint: lt("Press the New folder button"),
      check: { kind: "created", in: "documents", itemType: "folder", captureAs: "name" },
      platforms: { windows11: { target: newFolderBtn } },
    },
  ],
};

async function flush(): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

function setup() {
  let t = 1_000_000;
  const now = () => t;
  const adapter = new MockAdapter({ now });
  const evaluate = vi.spyOn(adapter, "evaluate");
  const effects: TaskEffect[] = [];
  const driver = new TaskDriver(task, adapter, { onEffect: (e) => effects.push(e) }, { now });
  const advance = (ms: number) => {
    t += ms;
  };
  const tick = async (ms = 1000) => {
    advance(ms);
    driver.tick();
    await flush();
  };
  return { adapter, evaluate, effects, driver, advance, tick };
}

describe("TaskDriver with MockAdapter", () => {
  it("drives the whole create-folder flow", async () => {
    const { adapter, evaluate, effects, driver, tick } = setup();
    driver.start();
    await flush();
    expect(effects[0]).toMatchObject({ type: "speak", text: { en: "Open File Explorer" } });
    expect(driver.state.stepIndex).toBe(0);

    adapter.setActiveApp("file-explorer");
    await flush();
    expect(driver.state.stepIndex).toBe(1);
    expect(effects.some((e) => e.type === "speak" && e.text.en === "Go to Documents")).toBe(true);

    adapter.showFolder("file-explorer", "documents"); // emits appActive: re-checked without a tick
    await flush();
    expect(driver.state.stepIndex).toBe(2);
    expect(effects.some((e) => e.type === "point" && e.target?.name.en === "New folder")).toBe(true);

    adapter.createItem("documents", "Bills", "folder");
    await flush();
    expect(driver.state.status).toBe("completed");
    const done = effects.find((e) => e.type === "completed");
    expect(done).toMatchObject({ type: "completed", result: { unaided: true, vars: { name: "Bills" }, cancelled: false } });
    expect(effects.some((e) => e.type === "speak" && e.text.en === "Done! Your folder Bills is ready.")).toBe(true);
    expect(effects.some((e) => e.type === "runCheck")).toBe(false);
    expect(evaluate.mock.calls.length).toBeLessThanOrEqual(10);
  });

  it("reports off-track when the folder is created in the wrong place", async () => {
    const { adapter, effects, driver } = setup();
    driver.start();
    adapter.setActiveApp("file-explorer");
    await flush();
    adapter.showFolder("file-explorer", "documents");
    await flush();
    expect(driver.state.stepIndex).toBe(2);
    adapter.createItem("desktop", "Oops", "folder");
    await flush();
    const off = effects.find((e) => e.type === "offTrack");
    expect(off).toMatchObject({ type: "offTrack", observed: 'folder "Oops" created in desktop' });
    expect(driver.state.status).toBe("running");
    expect(driver.state.stepIndex).toBe(2);
  });

  it("offers help after 20 s of inactivity", async () => {
    const { effects, driver, tick } = setup();
    driver.start();
    await flush();
    await tick(19_000);
    expect(effects.filter((e) => e.type === "speak")).toHaveLength(1);
    await tick(1_000);
    const speaks = effects.filter((e) => e.type === "speak");
    expect(speaks).toHaveLength(2);
    expect(driver.state.hintsUsed).toBe(1);
  });

  it("does not run away on evaluate calls", async () => {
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

  it("ignores everything after stop()", async () => {
    const { adapter, evaluate, effects, driver } = setup();
    driver.start();
    await flush();
    const before = evaluate.mock.calls.length;
    const n = effects.length;
    driver.stop();
    adapter.setActiveApp("file-explorer");
    driver.tick();
    driver.send({ type: "hint", at: 1 });
    await flush();
    expect(evaluate.mock.calls.length).toBe(before);
    expect(effects.length).toBe(n);
    expect(driver.state.stepIndex).toBe(0);
  });

  it("handles cancel as terminal", async () => {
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

  it("asks for risk confirmation before running checks", async () => {
    const adapter = new MockAdapter();
    const evaluate = vi.spyOn(adapter, "evaluate");
    const effects: TaskEffect[] = [];
    const risky: TaskDef = { ...task, risky: { tip: lt("Be careful") } };
    const driver = new TaskDriver(risky, adapter, { onEffect: (e) => effects.push(e) });
    driver.start();
    await flush();
    expect(driver.state.status).toBe("confirming-risk");
    expect(effects).toEqual([{ type: "speak", text: lt("Be careful") }]);
    expect(evaluate).not.toHaveBeenCalled();
    driver.send({ type: "confirmRisk", proceed: true, at: 1 });
    await flush();
    expect(driver.state.status).toBe("running");
    expect(evaluate).toHaveBeenCalledTimes(1);
  });
});

describe("TaskDriver stale results", () => {
  it("ignores a result for a step that has already moved on, then re-checks the current step", async () => {
    let t = 5_000;
    const pending: { check: CheckSpec; resolve: (r: CheckResult) => void }[] = [];
    const listeners = new Set<(e: SystemEvent) => void>();
    const adapter: SystemAdapter = {
      os: "windows11",
      evaluate: (check) => new Promise<CheckResult>((resolve) => pending.push({ check, resolve })),
      locate: async (_t: UiTarget, _l: Lang): Promise<ScreenRect | null> => null,
      subscribe: (l) => {
        listeners.add(l);
        return () => listeners.delete(l);
      },
    };
    const effects: TaskEffect[] = [];
    const driver = new TaskDriver(task, adapter, { onEffect: (e) => effects.push(e) }, { now: () => t });
    driver.start();
    expect(pending).toHaveLength(1);
    expect(pending[0]?.check.kind).toBe("appActive");

    // Learner-confirmed pass sneaks in while the adapter is still evaluating step 0.
    t += 10;
    driver.send({ type: "checkResult", result: { status: "pass" }, at: t });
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
