import type { CheckSpec, KnownFolder, LocalizedText } from "@saarthi/core";
import { localize } from "@saarthi/core";
import { MockAdapter } from "@saarthi/platform";
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from "react";
import { useApp } from "../app-context";
import { EXPLORER_APP, SEED_FILES, TASKBAR_APP, type SeedEntry } from "../config";
import { useElementRegistry } from "../lib/element-registry";
import { Icon, type IconName } from "./icons";
import { SHELL_CLOCK_TEXT } from "../lib/shell-apps";
import { prepareActions, type PrepareAction, type PrepareVocabulary } from "../lib/practice-prepare";
import { uiText, useT, type UiKey } from "../ui-strings";

type Folders = Partial<Record<KnownFolder, SeedEntry[]>>;

/** A fresh simulated Windows desktop: MockAdapter seeded with the same files the UI shows. */
export function createPracticeAdapter(): MockAdapter {
  const adapter = new MockAdapter({ os: "windows11" });
  for (const [folder, entries] of Object.entries(SEED_FILES)) {
    for (const entry of entries ?? []) adapter.createItem(folder as KnownFolder, entry.name, entry.type);
  }
  return adapter;
}

const NAV: { folder: KnownFolder; key: UiKey; icon: IconName }[] = [
  { folder: "desktop", key: "desktop", icon: "desktop" },
  { folder: "downloads", key: "downloads", icon: "download" },
  { folder: "documents", key: "documents", icon: "file" },
  { folder: "pictures", key: "pictures", icon: "image" },
];

/** Attributes that let the registry publish an element's role/name/rect to the MockAdapter. */
function uiAttrs(role: string, key: UiKey, app: string) {
  const name = uiText(key);
  return { "data-ui-role": role, "data-ui-name-en": name.en, "data-ui-name-hi": name.hi, "data-ui-app": app };
}

/** The practice desktop's own names for its popup menus, so a task's checks can be mapped onto them. */
const PREPARE_VOCABULARY: PrepareVocabulary = {
  explorerApp: EXPLORER_APP,
  menuNames: { new: [uiText("newBtn").en, uiText("folder").en], item: [uiText("rename").en, uiText("delete").en] },
  editRole: "edit",
};

function iconFor(entry: SeedEntry): IconName {
  if (entry.type === "folder") return "folder";
  return /\.(jpe?g|png)$/i.test(entry.name) ? "image" : "file";
}

interface PracticeDesktopProps {
  adapter: MockAdapter;
  onElementsChanged: () => void;
  /** Checks of the steps already done when a task resumes; the desktop is brought to the state the next step expects. */
  resumeChecks?: CheckSpec[];
}

export function PracticeDesktop({ adapter, onElementsChanged, resumeChecks }: PracticeDesktopProps) {
  const translate = useT();
  const { lang } = useApp();
  const rootRef = useElementRegistry(adapter, onElementsChanged);
  const [open, setOpen] = useState(false);
  const [folder, setFolder] = useState<KnownFolder | null>(null);
  const [files, setFiles] = useState<Folders>(() => structuredClone(SEED_FILES));
  const [selected, setSelected] = useState<string | null>(null);
  const [menu, setMenu] = useState<"new" | "item" | null>(null);
  const [editing, setEditing] = useState<{ mode: "new" | "rename"; old?: string } | null>(null);
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  // Resuming a task: replay what the finished steps left on screen (open app, folder, menu, ...).
  useEffect(() => {
    if (!resumeChecks) return;
    replay(prepareActions(resumeChecks, PREPARE_VOCABULARY));
    // Only once, when the desktop first appears.
  }, []);

  const entries = folder ? (files[folder] ?? []) : [];
  const label = (text: LocalizedText) => localize(text, lang);

  /** The adapter must see the selection too, so "selected" checks can pass. */
  const select = (name: string | null) => {
    setSelected(name);
    adapter.selectItem(EXPLORER_APP, name);
  };

  const openExplorer = () => {
    setOpen(true);
    adapter.setActiveApp(EXPLORER_APP);
  };
  const closeExplorer = () => {
    setOpen(false);
    setFolder(null);
    setMenu(null);
    setEditing(null);
    adapter.setActiveApp(null);
    adapter.showFolder(EXPLORER_APP, null);
  };
  const openFolder = (target: KnownFolder) => {
    setFolder(target);
    setSelected(null);
    setMenu(null);
    setEditing(null);
    adapter.showFolder(EXPLORER_APP, target);
    adapter.selectItem(EXPLORER_APP, null);
  };

  const replay = (actions: PrepareAction[]) => {
    let shownFolder: KnownFolder | null = null;
    let chosen: string | null = null;
    for (const action of actions) {
      if (action.type === "openExplorer") openExplorer();
      else if (action.type === "openFolder") {
        openExplorer();
        openFolder(action.folder);
        shownFolder = action.folder;
        chosen = null;
      } else if (action.type === "select") {
        const entry = (shownFolder ? (SEED_FILES[shownFolder] ?? []) : []).find((candidate) => candidate.type === action.itemType);
        if (entry) {
          select(entry.name);
          chosen = entry.name;
        }
      } else if (action.type === "openMenu") setMenu(action.menu);
      else {
        setMenu(null);
        if (action.mode === "rename" && chosen) {
          setValue(chosen);
          setEditing({ mode: "rename", old: chosen });
        } else {
          setValue("");
          setEditing({ mode: "new" });
        }
      }
    }
  };

  const uniqueName = (base: string): string => {
    const names = new Set(entries.map((entry) => entry.name));
    if (!names.has(base)) return base;
    let suffix = 2;
    while (names.has(`${base} (${suffix})`)) suffix++;
    return `${base} (${suffix})`;
  };

  const commit = () => {
    if (!folder || !editing) return;
    if (editing.mode === "new") {
      const name = uniqueName(value.trim() === "" ? label(uiText("newFolderDefault")) : value.trim());
      adapter.createItem(folder, name, "folder");
      setFiles((current) => ({ ...current, [folder]: [...(current[folder] ?? []), { name, type: "folder" }] }));
      select(name);
    } else if (editing.old !== undefined) {
      const old = editing.old;
      const name = value.trim();
      if (name !== "" && name !== old) {
        const unique = uniqueName(name);
        adapter.renameItem(folder, old, unique);
        setFiles((current) => ({ ...current, [folder]: (current[folder] ?? []).map((entry) => (entry.name === old ? { ...entry, name: unique } : entry)) }));
        setSelected(unique); // the adapter already moved its selection with the rename
      }
    }
    setEditing(null);
    setValue("");
  };

  const startRename = (name: string | null) => {
    if (!name) return;
    setMenu(null);
    setValue(name);
    setEditing({ mode: "rename", old: name });
  };

  const deleteSelected = () => {
    if (!folder || !selected) return;
    adapter.deleteItem(folder, selected);
    setFiles((current) => ({ ...current, [folder]: (current[folder] ?? []).filter((entry) => entry.name !== selected) }));
    select(null);
    setMenu(null);
  };

  const onKey = (event: ReactKeyboardEvent) => {
    if (editing) return;
    if (event.key === "F2") {
      event.preventDefault();
      startRename(selected);
    } else if (event.key === "Delete") {
      event.preventDefault();
      deleteSelected();
    } else if (event.key === "Escape") setMenu(null);
  };

  const onContext = (event: ReactMouseEvent, name: string) => {
    event.preventDefault();
    select(name);
    setMenu("item");
  };

  return (
    <div className="practice-desktop" ref={rootRef} data-testid="practice-desktop" aria-label={translate("practiceDesktop")}>
      <div className="wallpaper" aria-hidden="true" />
      {open && (
        <div className="explorer" role="application" aria-label={translate("fileExplorer")} data-testid="explorer-window" onKeyDown={onKey}>
          <div className="explorer-title">
            <span className="explorer-title-name">
              <Icon name="folderOpen" /> {translate("fileExplorer")}
            </span>
            <button type="button" className="win-close" data-testid="explorer-close" aria-label={translate("closeWindow")} onClick={closeExplorer}>
              <Icon name="close" size={1} />
            </button>
          </div>
          <div className="explorer-toolbar">
            <div className="menu-anchor">
              <button
                type="button"
                className="tool-btn"
                data-testid="new-button"
                aria-label={translate("newBtn")}
                aria-haspopup="menu"
                aria-expanded={menu === "new"}
                disabled={!folder}
                {...uiAttrs("button", "newBtn", EXPLORER_APP)}
                onClick={() => setMenu(menu === "new" ? null : "new")}
              >
                <Icon name="plus" /> {translate("newBtn")}
              </button>
              {menu === "new" && (
                <div className="menu" role="menu" aria-label={translate("newBtn")} data-testid="new-menu" {...uiAttrs("menu", "newBtn", EXPLORER_APP)}>
                  <button
                    type="button"
                    role="menuitem"
                    className="menu-item"
                    data-testid="menu-folder"
                    {...uiAttrs("menuitem", "folder", EXPLORER_APP)}
                    onClick={() => {
                      setMenu(null);
                      setValue("");
                      setEditing({ mode: "new" });
                    }}
                  >
                    <Icon name="folder" /> {translate("folder")}
                  </button>
                </div>
              )}
            </div>
            <button type="button" className="tool-btn" data-testid="delete-button" aria-label={translate("delete")} disabled={!selected} {...uiAttrs("button", "delete", EXPLORER_APP)} onClick={deleteSelected}>
              <Icon name="trash" /> {translate("delete")}
            </button>
          </div>
          <div className="explorer-body">
            <ul className="nav-pane" role="tree" aria-label={translate("fileExplorer")}>
              {NAV.map((nav) => (
                <li key={nav.folder} role="none">
                  <button
                    type="button"
                    role="treeitem"
                    aria-selected={folder === nav.folder}
                    aria-label={translate(nav.key)}
                    className={`nav-item${folder === nav.folder ? " active" : ""}`}
                    data-testid={`nav-${nav.folder}`}
                    {...uiAttrs("treeitem", nav.key, EXPLORER_APP)}
                    onClick={() => openFolder(nav.folder)}
                  >
                    <Icon name={nav.icon} /> {translate(nav.key)}
                  </button>
                </li>
              ))}
            </ul>
            <div className="file-pane" data-testid="file-pane" onClick={() => setMenu(null)}>
              {!folder && <p className="muted pane-hint">{translate("pickFolder")}</p>}
              {folder && entries.length === 0 && !editing && <p className="muted pane-hint">{translate("emptyFolder")}</p>}
              <div className="file-grid">
                {entries.map((entry) =>
                  editing?.mode === "rename" && editing.old === entry.name ? null : (
                    <div key={entry.name} className="file-wrap">
                      <button
                        type="button"
                        className={`file-tile${selected === entry.name ? " selected" : ""}`}
                        data-testid={`item-${entry.name}`}
                        aria-pressed={selected === entry.name}
                        onClick={(event) => {
                          event.stopPropagation();
                          select(entry.name);
                          setMenu(null);
                        }}
                        onContextMenu={(event) => onContext(event, entry.name)}
                      >
                        <span className="file-icon">
                          <Icon name={iconFor(entry)} size={2.4} />
                        </span>
                        <span className="file-name">{entry.name}</span>
                      </button>
                      {menu === "item" && selected === entry.name && (
                        <div className="menu item-menu" role="menu" aria-label={entry.name} data-testid="item-menu" {...uiAttrs("menu", "rename", EXPLORER_APP)}>
                          <button type="button" role="menuitem" className="menu-item" data-testid="menu-rename" {...uiAttrs("menuitem", "rename", EXPLORER_APP)} onClick={() => startRename(entry.name)}>
                            <Icon name="pencil" /> {translate("rename")}
                          </button>
                          <button type="button" role="menuitem" className="menu-item" data-testid="menu-delete" {...uiAttrs("menuitem", "delete", EXPLORER_APP)} onClick={deleteSelected}>
                            <Icon name="trash" /> {translate("delete")}
                          </button>
                        </div>
                      )}
                    </div>
                  ),
                )}
                {editing && (
                  <div className="file-wrap">
                    <div className="file-tile editing">
                      <span className="file-icon">
                        <Icon name={editing.mode === "new" ? "folder" : "pencil"} size={2.4} />
                      </span>
                      <input
                        ref={inputRef}
                        className="name-edit"
                        data-testid="name-edit"
                        aria-label={translate("nameBox")}
                        placeholder={editing.mode === "new" ? label(uiText("newFolderDefault")) : ""}
                        value={value}
                        {...uiAttrs("edit", "nameBox", EXPLORER_APP)}
                        onChange={(event) => setValue(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            commit();
                          } else if (event.key === "Escape") {
                            setEditing(null);
                            setValue("");
                          }
                          event.stopPropagation();
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      <div className="taskbar" role="toolbar" aria-label={translate("taskbarLabel")}>
        <button type="button" className="task-icon" aria-label={translate("startButton")} data-testid="start-button" tabIndex={-1}>
          <Icon name="menuGrid" size={1.5} />
        </button>
        <button
          type="button"
          className={`task-icon${open ? " running" : ""}`}
          aria-label={translate("fileExplorer")}
          title={translate("fileExplorer")}
          data-testid="taskbar-file-explorer"
          {...uiAttrs("button", "fileExplorer", TASKBAR_APP)}
          onClick={openExplorer}
        >
          <Icon name="folderOpen" size={1.5} />
        </button>
        <span className="shell-privacy-chip" data-testid="privacy-chip">
          <Icon name="shield" size={1} />
          <span>{translate("privacyChip")}</span>
        </span>
        <span className="clock" aria-hidden="true">
          {SHELL_CLOCK_TEXT}
        </span>
      </div>
    </div>
  );
}
