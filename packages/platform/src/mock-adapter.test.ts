import { describe, expect, test } from "vitest";
import type { CheckContext, SystemEvent, UiTarget } from "@saarthi/core";
import { MockAdapter } from "./mock-adapter";

function setup() {
  let clock = 1000;
  const adapter = new MockAdapter({ now: () => clock });
  const events: SystemEvent[] = [];
  adapter.subscribe((event) => events.push(event));
  const checkContext = (overrides: Partial<CheckContext> = {}): CheckContext => ({ vars: {}, stepStartedAt: 0, lang: "en", ...overrides });
  return { adapter, events, checkContext, advance: (millis: number) => (clock += millis) };
}

const rect = { x: 1, y: 2, width: 3, height: 4 };
const target: UiTarget = { role: "button", name: { en: "New folder", hi: "नया फ़ोल्डर" }, app: "file-explorer" };

describe("MockAdapter", () => {
  test("defaults os to windows11", () => {
    expect(new MockAdapter().os).toBe("windows11");
    expect(new MockAdapter({ os: "linux" }).os).toBe("linux");
  });

  test("appActive and folderShowing", async () => {
    const { adapter, checkContext, events } = setup();
    expect((await adapter.evaluate({ kind: "appActive", app: "file-explorer" }, checkContext())).status).toBe("fail");
    adapter.setActiveApp("file-explorer");
    expect(events[0]).toMatchObject({ type: "appActive", app: "file-explorer" });
    expect((await adapter.evaluate({ kind: "appActive", app: "file-explorer" }, checkContext())).status).toBe("pass");
    const check = { kind: "folderShowing", app: "file-explorer", folder: "documents" } as const;
    expect((await adapter.evaluate(check, checkContext())).status).toBe("fail");
    adapter.showFolder("file-explorer", "documents");
    expect(events.at(-1)).toMatchObject({ type: "appActive", app: "file-explorer" });
    expect((await adapter.evaluate(check, checkContext())).status).toBe("pass");
    adapter.setActiveApp("notepad");
    expect((await adapter.evaluate(check, checkContext())).status).toBe("fail");
  });

  test("uiVisible matches by role, name in lang (case-insensitive), en fallback and app", async () => {
    const { adapter, checkContext } = setup();
    adapter.showElement({ role: "button", name: target.name, app: "file-explorer", rect });
    expect(await adapter.locate(target, "en")).toEqual(rect);
    expect(await adapter.locate({ ...target, name: { en: "NEW FOLDER", hi: "x" } }, "en")).toEqual(rect);
    expect(await adapter.locate(target, "hi")).toEqual(rect);
    // hi label differs on the target but en matches: falls back to en
    expect(await adapter.locate({ ...target, name: { en: "new folder", hi: "कुछ और" } }, "hi")).toEqual(rect);
    expect(await adapter.locate({ ...target, app: "other" }, "en")).toBeNull();
    expect(await adapter.locate({ ...target, role: "menuitem" }, "en")).toBeNull();
    expect((await adapter.evaluate({ kind: "uiVisible", target }, checkContext())).status).toBe("pass");
    adapter.hideElement("button", "new folder");
    expect((await adapter.evaluate({ kind: "uiVisible", target }, checkContext())).status).toBe("fail");
  });

  test("created passes only for items after stepStartedAt, captures name", async () => {
    const { adapter, checkContext, events, advance } = setup();
    adapter.createItem("documents", "old", "folder");
    advance(100);
    const check = { kind: "created", in: "documents", itemType: "folder", captureAs: "name" } as const;
    const context = checkContext({ stepStartedAt: 1050 });
    expect((await adapter.evaluate(check, context)).status).toBe("fail");
    adapter.createItem("documents", "Bills", "folder");
    expect(events.at(-1)).toMatchObject({ type: "fs", change: "created", in: "documents", name: "Bills", at: 1100 });
    advance(10);
    adapter.createItem("documents", "Bills2", "folder");
    const result = await adapter.evaluate(check, context);
    expect(result).toEqual({ status: "pass", captured: { name: "Bills2" } });
    // wrong item type does not count
    expect((await adapter.evaluate({ ...check, itemType: "file" }, context)).status).toBe("fail");
  });

  test("created elsewhere fails with observed", async () => {
    const { adapter, checkContext, advance } = setup();
    advance(10);
    adapter.createItem("desktop", "Oops", "folder");
    const result = await adapter.evaluate({ kind: "created", in: "documents", itemType: "folder" }, checkContext({ stepStartedAt: 1000 }));
    expect(result).toEqual({ status: "fail", observed: 'folder "Oops" created in desktop' });
  });

  test("exists substitutes vars; delete and rename emit events", async () => {
    const { adapter, checkContext, events } = setup();
    adapter.createItem("documents", "Bills", "folder");
    const check = { kind: "exists", in: "documents", name: "${n}", itemType: "folder" } as const;
    expect((await adapter.evaluate(check, checkContext({ vars: { n: "Bills" } }))).status).toBe("pass");
    adapter.renameItem("documents", "Bills", "Taxes");
    expect(events.at(-1)).toMatchObject({ change: "renamed", name: "Taxes" });
    expect((await adapter.evaluate(check, checkContext({ vars: { n: "Bills" } }))).status).toBe("fail");
    expect((await adapter.evaluate(check, checkContext({ vars: { n: "Taxes" } }))).status).toBe("pass");
    adapter.deleteItem("documents", "Taxes");
    expect(events.at(-1)).toMatchObject({ change: "deleted", name: "Taxes" });
    expect((await adapter.evaluate(check, checkContext({ vars: { n: "Taxes" } }))).status).toBe("fail");
  });

  test("selected needs the active app to show the folder with an item selected; captures its name", async () => {
    const { adapter, checkContext, events } = setup();
    adapter.createItem("documents", "notes.txt", "file");
    const check = { kind: "selected", in: "documents", itemType: "file", captureAs: "fileName" } as const;
    expect((await adapter.evaluate(check, checkContext())).status).toBe("fail");
    adapter.setActiveApp("file-explorer");
    adapter.showFolder("file-explorer", "documents");
    expect((await adapter.evaluate(check, checkContext())).status).toBe("fail");
    adapter.selectItem("file-explorer", "notes.txt");
    expect(events.at(-1)).toMatchObject({ type: "appActive", app: "file-explorer" });
    expect(await adapter.evaluate(check, checkContext())).toEqual({ status: "pass", captured: { fileName: "notes.txt" } });
    expect((await adapter.evaluate({ ...check, itemType: "folder" }, checkContext())).status).toBe("fail");
    expect((await adapter.evaluate({ ...check, in: "desktop" }, checkContext())).status).toBe("fail");
    // Selection belongs to the folder view: leaving and returning keeps it, another app does not see it.
    adapter.showFolder("file-explorer", "desktop");
    expect((await adapter.evaluate(check, checkContext())).status).toBe("fail");
    adapter.showFolder("file-explorer", "documents");
    expect((await adapter.evaluate(check, checkContext())).status).toBe("pass");
    adapter.selectItem("file-explorer", null);
    expect((await adapter.evaluate(check, checkContext())).status).toBe("fail");
  });

  test("renamed passes only for renames after stepStartedAt and captures the new name", async () => {
    const { adapter, checkContext, advance } = setup();
    adapter.createItem("documents", "notes.txt", "file");
    adapter.renameItem("documents", "notes.txt", "early.txt");
    advance(100);
    const check = { kind: "renamed", in: "documents", itemType: "file", captureAs: "newName" } as const;
    const context = checkContext({ stepStartedAt: 1050 });
    expect((await adapter.evaluate(check, context)).status).toBe("fail");
    adapter.renameItem("documents", "early.txt", "shopping.txt");
    expect(await adapter.evaluate(check, context)).toEqual({ status: "pass", captured: { newName: "shopping.txt" } });
    expect((await adapter.evaluate({ ...check, in: "desktop" }, context)).status).toBe("fail");
    expect((await adapter.evaluate({ ...check, itemType: "folder" }, context)).status).toBe("fail");
  });

  test("renaming a selected item keeps it selected under the new name; deleting clears it", async () => {
    const { adapter, checkContext } = setup();
    adapter.createItem("documents", "a.txt", "file");
    adapter.setActiveApp("file-explorer");
    adapter.showFolder("file-explorer", "documents");
    adapter.selectItem("file-explorer", "a.txt");
    adapter.renameItem("documents", "a.txt", "b.txt");
    const check = { kind: "selected", in: "documents", itemType: "file", captureAs: "fileName" } as const;
    expect(await adapter.evaluate(check, checkContext())).toEqual({ status: "pass", captured: { fileName: "b.txt" } });
    adapter.deleteItem("documents", "b.txt");
    expect((await adapter.evaluate(check, checkContext())).status).toBe("fail");
  });

  test("deleted substitutes vars and passes once the item is gone", async () => {
    const { adapter, checkContext } = setup();
    adapter.createItem("documents", "photo.jpg", "file");
    const check = { kind: "deleted", in: "documents", name: "${fileName}", itemType: "file" } as const;
    const context = checkContext({ vars: { fileName: "photo.jpg" } });
    expect((await adapter.evaluate(check, context)).status).toBe("fail");
    adapter.deleteItem("documents", "photo.jpg");
    expect((await adapter.evaluate(check, context)).status).toBe("pass");
  });

  test("setting uses strict equality; askLearner is unknown", async () => {
    const { adapter, checkContext } = setup();
    adapter.setSetting("volume", 5);
    expect((await adapter.evaluate({ kind: "setting", key: "volume", equals: 5 }, checkContext())).status).toBe("pass");
    expect((await adapter.evaluate({ kind: "setting", key: "volume", equals: "5" }, checkContext())).status).toBe("fail");
    expect((await adapter.evaluate({ kind: "setting", key: "nope", equals: true }, checkContext())).status).toBe("fail");
    expect((await adapter.evaluate({ kind: "askLearner" }, checkContext())).status).toBe("unknown");
  });

  test("learnerInput emits and unsubscribe stops events", () => {
    const { adapter, events } = setup();
    const extra: SystemEvent[] = [];
    const off = adapter.subscribe((event) => extra.push(event));
    adapter.learnerInput();
    off();
    adapter.learnerInput();
    expect(events).toHaveLength(2);
    expect(extra).toHaveLength(1);
  });
});
