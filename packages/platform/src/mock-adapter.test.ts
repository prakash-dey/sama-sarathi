import { describe, expect, it } from "vitest";
import type { CheckContext, SystemEvent, UiTarget } from "@saarthi/core";
import { MockAdapter } from "./mock-adapter";

function setup() {
  let t = 1000;
  const a = new MockAdapter({ now: () => t });
  const events: SystemEvent[] = [];
  a.subscribe((e) => events.push(e));
  const ctx = (over: Partial<CheckContext> = {}): CheckContext => ({ vars: {}, stepStartedAt: 0, lang: "en", ...over });
  return { a, events, ctx, advance: (ms: number) => (t += ms) };
}

const rect = { x: 1, y: 2, width: 3, height: 4 };
const target: UiTarget = { role: "button", name: { en: "New folder", hi: "नया फ़ोल्डर" }, app: "file-explorer" };

describe("MockAdapter", () => {
  it("defaults os to windows11", () => {
    expect(new MockAdapter().os).toBe("windows11");
    expect(new MockAdapter({ os: "linux" }).os).toBe("linux");
  });

  it("appActive and folderShowing", async () => {
    const { a, ctx, events } = setup();
    expect((await a.evaluate({ kind: "appActive", app: "file-explorer" }, ctx())).status).toBe("fail");
    a.setActiveApp("file-explorer");
    expect(events[0]).toMatchObject({ type: "appActive", app: "file-explorer" });
    expect((await a.evaluate({ kind: "appActive", app: "file-explorer" }, ctx())).status).toBe("pass");
    const f = { kind: "folderShowing", app: "file-explorer", folder: "documents" } as const;
    expect((await a.evaluate(f, ctx())).status).toBe("fail");
    a.showFolder("file-explorer", "documents");
    expect(events.at(-1)).toMatchObject({ type: "appActive", app: "file-explorer" });
    expect((await a.evaluate(f, ctx())).status).toBe("pass");
    a.setActiveApp("notepad");
    expect((await a.evaluate(f, ctx())).status).toBe("fail");
  });

  it("uiVisible matches by role, name in lang (case-insensitive), en fallback and app", async () => {
    const { a, ctx } = setup();
    a.showElement({ role: "button", name: target.name, app: "file-explorer", rect });
    expect(await a.locate(target, "en")).toEqual(rect);
    expect(await a.locate({ ...target, name: { en: "NEW FOLDER", hi: "x" } }, "en")).toEqual(rect);
    expect(await a.locate(target, "hi")).toEqual(rect);
    // hi label differs on the target but en matches: falls back to en
    expect(await a.locate({ ...target, name: { en: "new folder", hi: "कुछ और" } }, "hi")).toEqual(rect);
    expect(await a.locate({ ...target, app: "other" }, "en")).toBeNull();
    expect(await a.locate({ ...target, role: "menuitem" }, "en")).toBeNull();
    expect((await a.evaluate({ kind: "uiVisible", target }, ctx())).status).toBe("pass");
    a.hideElement("button", "new folder");
    expect((await a.evaluate({ kind: "uiVisible", target }, ctx())).status).toBe("fail");
  });

  it("created passes only for items after stepStartedAt, captures name", async () => {
    const { a, ctx, events, advance } = setup();
    a.createItem("documents", "old", "folder");
    advance(100);
    const check = { kind: "created", in: "documents", itemType: "folder", captureAs: "name" } as const;
    const c = ctx({ stepStartedAt: 1050 });
    expect((await a.evaluate(check, c)).status).toBe("fail");
    a.createItem("documents", "Bills", "folder");
    expect(events.at(-1)).toMatchObject({ type: "fs", change: "created", in: "documents", name: "Bills", at: 1100 });
    advance(10);
    a.createItem("documents", "Bills2", "folder");
    const r = await a.evaluate(check, c);
    expect(r).toEqual({ status: "pass", captured: { name: "Bills2" } });
    // wrong item type does not count
    expect((await a.evaluate({ ...check, itemType: "file" }, c)).status).toBe("fail");
  });

  it("created elsewhere fails with observed", async () => {
    const { a, ctx, advance } = setup();
    advance(10);
    a.createItem("desktop", "Oops", "folder");
    const r = await a.evaluate({ kind: "created", in: "documents", itemType: "folder" }, ctx({ stepStartedAt: 1000 }));
    expect(r).toEqual({ status: "fail", observed: 'folder "Oops" created in desktop' });
  });

  it("exists substitutes vars; delete and rename emit events", async () => {
    const { a, ctx, events } = setup();
    a.createItem("documents", "Bills", "folder");
    const check = { kind: "exists", in: "documents", name: "${n}", itemType: "folder" } as const;
    expect((await a.evaluate(check, ctx({ vars: { n: "Bills" } }))).status).toBe("pass");
    a.renameItem("documents", "Bills", "Taxes");
    expect(events.at(-1)).toMatchObject({ change: "renamed", name: "Taxes" });
    expect((await a.evaluate(check, ctx({ vars: { n: "Bills" } }))).status).toBe("fail");
    expect((await a.evaluate(check, ctx({ vars: { n: "Taxes" } }))).status).toBe("pass");
    a.deleteItem("documents", "Taxes");
    expect(events.at(-1)).toMatchObject({ change: "deleted", name: "Taxes" });
    expect((await a.evaluate(check, ctx({ vars: { n: "Taxes" } }))).status).toBe("fail");
  });

  it("setting uses strict equality; askLearner is unknown", async () => {
    const { a, ctx } = setup();
    a.setSetting("volume", 5);
    expect((await a.evaluate({ kind: "setting", key: "volume", equals: 5 }, ctx())).status).toBe("pass");
    expect((await a.evaluate({ kind: "setting", key: "volume", equals: "5" }, ctx())).status).toBe("fail");
    expect((await a.evaluate({ kind: "setting", key: "nope", equals: true }, ctx())).status).toBe("fail");
    expect((await a.evaluate({ kind: "askLearner" }, ctx())).status).toBe("unknown");
  });

  it("learnerInput emits and unsubscribe stops events", () => {
    const { a, events } = setup();
    const extra: SystemEvent[] = [];
    const off = a.subscribe((e) => extra.push(e));
    a.learnerInput();
    off();
    a.learnerInput();
    expect(events).toHaveLength(2);
    expect(extra).toHaveLength(1);
  });
});
