import type { LearnerStore, PackStore, ScreenRect, SettingsStore, SpeechInput, SystemAdapter, TrustedKey, UpdateSource } from "@saarthi/core";
import type { AppWarningCode } from "./bridge-names";

/** Shows the "look here" ring for a REAL desktop target; null hides it. */
export interface PointerPresenter {
  point(rect: ScreenRect | null): Promise<void>;
}

/** Shrinks the app to a side panel while a real task is guided. */
export interface CompanionWindow {
  enter(): Promise<void>;
  leave(): Promise<void>;
}

/** Startup problems reported by the shell (e.g. an unreadable learner store). */
export interface WarningFeed {
  /** Warnings raised before the UI was ready; each is returned once. */
  take(): Promise<AppWarningCode[]>;
  subscribe(listener: (code: AppWarningCode) => void): () => void;
}

/** The JSON files of the installed content pack, by pack-relative path. */
export interface ActiveContentFiles {
  version: string;
  files: Record<string, string>;
}

/** Source of runtime content. `null` = no pack installed, use the content built into the app. */
export interface ContentFeed {
  readActive(): Promise<ActiveContentFiles | null>;
}

/** Where an export ended up. The shell never reveals paths: a USB drive is named by its position. */
export type ExportDestination = { kind: "usb"; driveIndex: number } | { kind: "download" };

export interface ExportSink {
  /** `fileName` is a plain name (no folders). Returns null when no USB drive is connected. */
  save(fileName: string, json: string): Promise<ExportDestination | null>;
}

export interface NativeRuntime {
  adapter: SystemAdapter;
  store: LearnerStore;
  /** null in the browser build: no installable packs there. */
  packStore: PackStore | null;
  updateSources: () => Promise<UpdateSource[]>;
  pointer: PointerPresenter;
  companion: CompanionWindow;
  warnings: WarningFeed;
  /** Facilitator and centre settings (encrypted on the desktop, localStorage in the browser). */
  settings: SettingsStore;
  content: ContentFeed;
  exporter: ExportSink;
  /** Public keys of a developer's own signing key; always empty in release builds. */
  devTrustedKeys: () => Promise<TrustedKey[]>;
  /** Separate store for the voice pack (Piper/whisper models); filled in by the speech work. */
  voicePackStore?: PackStore;
  /** Identifier of this platform's app pack (see UpdateManagerOptions.appPackId). */
  appPackId: string;
  /** Push-to-talk, when the shell provides it (speech work, M4). */
  speechInput?: SpeechInput;
  /** True when guiding the learner's real Windows desktop; false = practice desktop only. */
  guidesRealDesktop: boolean;
}
