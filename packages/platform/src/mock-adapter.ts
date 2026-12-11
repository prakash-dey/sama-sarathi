import type {
  CheckContext,
  CheckResult,
  CheckSpec,
  KnownFolder,
  Lang,
  LocalizedText,
  OsId,
  ScreenRect,
  SystemAdapter,
  SystemEvent,
  UiTarget,
} from "@saarthi/core";
import { fill, localize, templateVars } from "@saarthi/core";

export interface MockUiElement {
  role: string;
  name: LocalizedText;
  app?: string;
  rect: ScreenRect;
}

type ItemType = "file" | "folder";
type Place = KnownFolder | "other";

interface MockItem {
  inFolder: Place;
  name: string;
  itemType: ItemType;
  createdAt: number;
}

interface MockRename {
  inFolder: Place;
  itemType: ItemType;
  newName: string;
  at: number;
}

function substitute(text: string, vars: Record<string, string>): string {
  // Unlike core's fill, the mock resolves missing variables to "" so unfilled text never leaks a placeholder.
  const blanks = Object.fromEntries(templateVars(text).map((name) => [name, ""]));
  return fill(text, { ...blanks, ...vars });
}

function selectionKey(app: string, folder: Place): string {
  return `${app}|${folder}`;
}

/** In-memory simulated desktop. No timers; every method is synchronous except the async adapter API. */
export class MockAdapter implements SystemAdapter {
  readonly os: OsId;
  private readonly now: () => number;
  private activeApp: string | null = null;
  private readonly folders = new Map<string, KnownFolder | null>();
  private elements: MockUiElement[] = [];
  private items: MockItem[] = [];
  private readonly renames: MockRename[] = [];
  /** Selected item name per app and folder view, keyed by selectionKey(). */
  private readonly selections = new Map<string, string>();
  private readonly settings = new Map<string, string | number | boolean>();
  private readonly listeners = new Set<(event: SystemEvent) => void>();

  constructor(options: { os?: OsId; now?: () => number } = {}) {
    this.os = options.os ?? "windows11";
    this.now = options.now ?? (() => Date.now());
  }

  // --- simulation controls -------------------------------------------------

  setActiveApp(app: string | null): void {
    this.activeApp = app;
    if (app !== null) this.emit({ type: "appActive", app, at: this.now() });
  }

  showFolder(app: string, folder: KnownFolder | null): void {
    this.folders.set(app, folder);
    this.emit({ type: "appActive", app, at: this.now() });
  }

  /** Selects (or with null, clears the selection of) an item in the folder the app is currently showing. */
  selectItem(app: string, name: string | null): void {
    const folder = this.folders.get(app) ?? null;
    if (folder === null) return;
    const key = selectionKey(app, folder);
    if (name === null) this.selections.delete(key);
    else this.selections.set(key, name);
    this.emit({ type: "appActive", app, at: this.now() });
  }

  showElement(element: MockUiElement): void {
    this.hideElement(element.role, element.name.en);
    this.elements.push(element);
  }

  hideElement(role: string, nameEn: string): void {
    const lowered = nameEn.toLowerCase();
    this.elements = this.elements.filter((element) => !(element.role === role && element.name.en.toLowerCase() === lowered));
  }

  createItem(inFolder: Place, name: string, itemType: ItemType): void {
    const at = this.now();
    this.items.push({ inFolder, name, itemType, createdAt: at });
    this.emit({ type: "fs", change: "created", itemType, in: inFolder, name, at });
  }

  deleteItem(inFolder: Place, name: string): void {
    const index = this.items.findIndex((item) => item.inFolder === inFolder && item.name === name);
    if (index < 0) return;
    const [item] = this.items.splice(index, 1);
    if (!item) return;
    this.dropSelection(inFolder, name);
    this.emit({ type: "fs", change: "deleted", itemType: item.itemType, in: inFolder, name, at: this.now() });
  }

  renameItem(inFolder: Place, oldName: string, newName: string): void {
    const item = this.items.find((item) => item.inFolder === inFolder && item.name === oldName);
    if (!item) return;
    item.name = newName;
    this.renames.push({ inFolder, itemType: item.itemType, newName, at: this.now() });
    this.renameSelection(inFolder, oldName, newName);
    this.emit({ type: "fs", change: "renamed", itemType: item.itemType, in: inFolder, name: newName, at: this.now() });
  }

  setSetting(key: string, value: string | number | boolean): void {
    this.settings.set(key, value);
  }

  learnerInput(): void {
    this.emit({ type: "learnerInput", at: this.now() });
  }

  // --- SystemAdapter -------------------------------------------------------

  async evaluate(check: CheckSpec, checkContext: CheckContext): Promise<CheckResult> {
    switch (check.kind) {
      case "appActive":
        return this.activeApp === check.app
          ? { status: "pass" }
          : { status: "fail", observed: `active app ${this.activeApp ?? "none"}` };
      case "folderShowing": {
        const showing = this.folders.get(check.app) ?? null;
        return this.activeApp === check.app && showing === check.folder
          ? { status: "pass" }
          : { status: "fail", observed: `${check.app} showing ${showing ?? "nothing"}` };
      }
      case "uiVisible": {
        const rect = this.findElement(check.target, checkContext.lang);
        return rect ? { status: "pass" } : { status: "fail", observed: "element not visible" };
      }
      case "created": {
        const fresh = this.items.filter((item) => item.itemType === check.itemType && item.createdAt >= checkContext.stepStartedAt);
        const here = fresh.filter((item) => item.inFolder === check.in);
        const latest = here[here.length - 1];
        if (latest) {
          const result: CheckResult = { status: "pass" };
          if (check.captureAs) result.captured = { [check.captureAs]: latest.name };
          return result;
        }
        const elsewhere = fresh[fresh.length - 1];
        if (elsewhere) {
          return { status: "fail", observed: `${elsewhere.itemType} "${elsewhere.name}" created in ${elsewhere.inFolder}` };
        }
        return { status: "fail", observed: "nothing created" };
      }
      case "exists": {
        const name = substitute(check.name, checkContext.vars);
        const found = this.items.some((item) => item.inFolder === check.in && item.itemType === check.itemType && item.name === name);
        return found ? { status: "pass" } : { status: "fail", observed: `${name} not found in ${check.in}` };
      }
      case "selected": {
        const name = this.selectedItemName(check.in);
        const found = name !== undefined && this.items.some((item) => item.inFolder === check.in && item.itemType === check.itemType && item.name === name);
        if (!found) return { status: "fail", observed: `nothing selected in ${check.in}` };
        return check.captureAs ? { status: "pass", captured: { [check.captureAs]: name } } : { status: "pass" };
      }
      case "renamed": {
        const fresh = this.renames.filter((rename) => rename.inFolder === check.in && rename.itemType === check.itemType && rename.at >= checkContext.stepStartedAt);
        const latest = fresh[fresh.length - 1];
        if (!latest) return { status: "fail", observed: `nothing renamed in ${check.in}` };
        return check.captureAs ? { status: "pass", captured: { [check.captureAs]: latest.newName } } : { status: "pass" };
      }
      case "deleted": {
        const name = substitute(check.name, checkContext.vars);
        const stillThere = this.items.some((item) => item.inFolder === check.in && item.itemType === check.itemType && item.name === name);
        return stillThere ? { status: "fail", observed: `${name} still in ${check.in}` } : { status: "pass" };
      }
      case "setting": {
        const value = this.settings.get(check.key);
        return value === check.equals
          ? { status: "pass" }
          : { status: "fail", observed: `${check.key}=${value === undefined ? "unset" : String(value)}` };
      }
      case "askLearner":
        return { status: "unknown" };
    }
  }

  async locate(target: UiTarget, lang: Lang): Promise<ScreenRect | null> {
    return this.findElement(target, lang);
  }

  subscribe(listener: (event: SystemEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  // --- internals -----------------------------------------------------------

  /** The selection counts only while the active app is showing the folder it was made in. */
  private selectedItemName(folder: KnownFolder): string | undefined {
    if (this.activeApp === null || this.folders.get(this.activeApp) !== folder) return undefined;
    return this.selections.get(selectionKey(this.activeApp, folder));
  }

  private dropSelection(inFolder: Place, name: string): void {
    for (const [key, selectedName] of this.selections) {
      if (key.endsWith(`|${inFolder}`) && selectedName === name) this.selections.delete(key);
    }
  }

  private renameSelection(inFolder: Place, oldName: string, newName: string): void {
    for (const [key, selectedName] of this.selections) {
      if (key.endsWith(`|${inFolder}`) && selectedName === oldName) this.selections.set(key, newName);
    }
  }

  private findElement(target: UiTarget, lang: Lang): ScreenRect | null {
    const wanted = [localize(target.name, lang), target.name.en].map((name) => name.toLowerCase());
    for (const candidate of wanted) {
      const found = this.elements.find(
        (element) =>
          element.role === target.role &&
          (target.app === undefined || element.app === target.app) &&
          (localize(element.name, lang).toLowerCase() === candidate ||
            (candidate === wanted[1] && element.name.en.toLowerCase() === candidate)),
      );
      if (found) return found.rect;
    }
    return null;
  }

  private emit(event: SystemEvent): void {
    for (const listener of [...this.listeners]) listener(event);
  }
}
