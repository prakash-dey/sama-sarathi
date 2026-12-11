import type { LearnerStore, PackStore, ScreenRect, SpeechOutput, SystemAdapter, UpdateSource } from "@saarthi/core";
import type { LevelledSpeechInput } from "../services/speech-input";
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

export interface NativeRuntime {
  adapter: SystemAdapter;
  store: LearnerStore;
  /** null in the browser build: no installable packs there. */
  packStore: PackStore | null;
  updateSources: () => Promise<UpdateSource[]>;
  pointer: PointerPresenter;
  companion: CompanionWindow;
  warnings: WarningFeed;
  /** Piper voice / recorded clips in the desktop app; on-device browser voices or silence otherwise. */
  speechOutput: SpeechOutput;
  /** Push-to-talk (whisper.cpp). `available` is false in the browser and without a voice pack. */
  speechInput: LevelledSpeechInput;
  /** Installs the "saarthi-voice" pack (speech models); null in the browser build. */
  voicePackStore: PackStore | null;
  /** True when guiding the learner's real Windows desktop; false = practice desktop only. */
  guidesRealDesktop: boolean;
}
