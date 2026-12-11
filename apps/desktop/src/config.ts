import type { KnownFolder, Lang, LearnerPrefs } from "@saarthi/core";

/** All tunable values in one place. */

/** How often the task helper checks the practice desktop. */
export const TICK_INTERVAL_MS = 1000;
/** How often the pointer ring re-finds its target. */
export const POINTER_POLL_MS = 250;
/** How often the practice desktop publishes element rectangles to the adapter. */
export const ELEMENT_SYNC_MS = 250;
/** Full-screen pause (Ruko effect) before the choice appears. */
export const RUKO_DURATION_MS = 1200;
export const RUKO_BEEP_HZ = 660;
export const RUKO_BEEP_SECONDS = 0.4;
export const RUKO_BEEP_VOLUME = 0.25;

/** Rough speaking time, used only to animate Saarthi's mouth. */
export const SPEAKING_MS_PER_CHAR = 70;
export const SPEAKING_MS_PADDING = 400;
export const SPEAKING_MS_MAX = 12000;

/** How often the talk button reads the microphone level while the learner is speaking. */
export const TALK_LEVEL_POLL_MS = 100;

export const VOICE_RATES = [0.75, 1, 1.25] as const;
export const TEXT_SCALES = [1, 1.25, 1.5] as const;

export const PIN_LENGTH = 4;
export const NAME_MAX_LENGTH = 24;

export const DEFAULT_LANG: Lang = "hi";
export const DEFAULT_PREFS: LearnerPrefs = { lang: DEFAULT_LANG, voiceRate: 1, textScale: 1, audio: true, highContrast: false };

/** The eight bundled avatar pictures (art lives in components/Avatars.tsx). */
export const AVATAR_IDS = ["cat", "owl", "elephant", "fish", "sun", "flower", "star", "boat"] as const;
export type AvatarId = (typeof AVATAR_IDS)[number];

/** App id the practice desktop reports for File Explorer and the taskbar. */
export const EXPLORER_APP = "file-explorer";
export const TASKBAR_APP = "taskbar";

export interface SeedEntry {
  name: string;
  type: "file" | "folder";
}
/** Files the practice desktop starts with. */
export const SEED_FILES: Partial<Record<KnownFolder, SeedEntry[]>> = {
  documents: [
    { name: "notes.txt", type: "file" },
    { name: "photo.jpg", type: "file" },
  ],
  desktop: [{ name: "todo.txt", type: "file" }],
  downloads: [],
  pictures: [],
};

/** Extra space around a target so the pointer ring does not touch it. */
export const POINTER_PADDING_PX = 8;
