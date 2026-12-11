import type { CheckSpec, KnownFolder } from "@saarthi/core";

export type MenuKind = "new" | "item";
export type EditMode = "new" | "rename";

/** One thing to do to the practice desktop so it looks the way a step expects. */
export type PrepareAction =
  | { type: "openExplorer" }
  | { type: "openFolder"; folder: KnownFolder }
  | { type: "select"; itemType: "file" | "folder" }
  | { type: "openMenu"; menu: MenuKind }
  | { type: "startEditing"; mode: EditMode };

/** What the practice desktop calls things, so checks (which name UI elements) can be mapped to its parts. */
export interface PrepareVocabulary {
  explorerApp: string;
  /** English names (menu and its items) that belong to each popup menu. */
  menuNames: Record<MenuKind, string[]>;
  /** Role of the name box. */
  editRole: string;
}

const MENU_ROLES = new Set(["menu", "menuitem"]);

interface ReplayContext {
  folder: KnownFolder | null;
  menu: MenuKind | null;
  hasSelection: boolean;
}

/**
 * The actions that recreate the state step N expects, derived only from the checks of the steps
 * before it (appActive = open the app, folderShowing = show the folder, a visible menu = open it, ...).
 * Checks about files themselves (created, deleted, ...) cannot be replayed and are skipped.
 */
export function prepareActions(earlierChecks: CheckSpec[], vocabulary: PrepareVocabulary): PrepareAction[] {
  const actions: PrepareAction[] = [];
  const context: ReplayContext = { folder: null, menu: null, hasSelection: false };
  const showFolder = (folder: KnownFolder) => {
    if (context.folder === folder) return;
    actions.push({ type: "openFolder", folder });
    context.folder = folder;
    context.menu = null;
    context.hasSelection = false;
  };
  for (const check of earlierChecks) {
    if (check.kind === "appActive" && check.app === vocabulary.explorerApp) actions.push({ type: "openExplorer" });
    else if (check.kind === "folderShowing" && check.app === vocabulary.explorerApp) showFolder(check.folder);
    else if (check.kind === "selected") {
      showFolder(check.in);
      actions.push({ type: "select", itemType: check.itemType });
      context.hasSelection = true;
    } else if (check.kind === "uiVisible" && check.target.app === vocabulary.explorerApp) {
      if (MENU_ROLES.has(check.target.role)) {
        const menu = (Object.keys(vocabulary.menuNames) as MenuKind[]).find((kind) => vocabulary.menuNames[kind].includes(check.target.name.en));
        if (menu) {
          actions.push({ type: "openMenu", menu });
          context.menu = menu;
        }
      } else if (check.target.role === vocabulary.editRole) {
        const mode: EditMode = context.menu === "new" || !context.hasSelection ? "new" : "rename";
        actions.push({ type: "startEditing", mode });
        context.menu = null;
      }
    }
  }
  return actions;
}
