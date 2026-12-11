import { DEFAULT_LANG, type KnownFolder, type Lang, type LearnerPrefs } from "@saarthi/core";

/** All tunable values in one place. */

/** How often the task helper checks the practice desktop. */
export const TICK_INTERVAL_MS = 1000;
/** How often the pointer ring re-finds its target. */
export const POINTER_POLL_MS = 250;
/** How often the practice desktop publishes element rectangles to the adapter. */
export const ELEMENT_SYNC_MS = 250;
/** How long the Ruko spotlight stays up (and the choice is held back) before the choice appears. */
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

/** A learner's language when nothing else is chosen: Hinglish (shared with the contracts). */
export { DEFAULT_LANG };

/** Value of the document's `lang` attribute per learner language (Hinglish is Hindi written in Latin script). */
export const HTML_LANG: Record<Lang, string> = { en: "en", hi: "hi", hinglish: "hi-Latn" };

/** Language pickers, in display order (Hinglish first). Names are written in their own language, whatever the UI language. */
export const LANG_CHOICES: readonly { lang: Lang; label: string }[] = [
  { lang: "hinglish", label: "Hinglish" },
  { lang: "hi", label: "हिन्दी" },
  { lang: "en", label: "English" },
];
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

/** Learner codes shown in facilitator exports instead of names, e.g. "L-7K2Q". No 0/O/1/I so they can be read aloud. */
export const LEARNER_CODE_PREFIX = "L-";
export const LEARNER_CODE_LENGTH = 4;
export const LEARNER_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const LEARNER_CODE_MAX_ATTEMPTS = 1000;

/** Window width at or below which the Task screen uses its compact companion layout (keep in sync with styles.css). */
export const COMPANION_MAX_WIDTH_PX = 420;

/** Demo mode (F19): keyboard shortcut on the Welcome screen, and autoplay pacing. */
export const DEMO_SHORTCUT = { key: "d", ctrl: true, shift: true } as const;
/** How long a caption stays before the demo moves on by itself. */
export const DEMO_ADVANCE_MS = 3500;
/** How long the demo waits at a choice before it picks the safe option. */
export const DEMO_CHOICE_PAUSE_MS = 3000;

/** Spoken answers shorter than this are not matched against option labels (a stray "a" must not pick one). */
export const SPOKEN_MATCH_MIN_CHARS = 4;

/**
 * Languages a spoken answer is compared against, per learner language. Whisper hears Hinglish as Hindi and
 * writes Devanagari or Latin, so a Hinglish learner is matched against the Hinglish AND Hindi labels,
 * and may use Hindi or English number words.
 */
export const SPOKEN_LABEL_LANGS: Record<Lang, readonly Lang[]> = { en: ["en"], hi: ["hi"], hinglish: ["hinglish", "hi"] };
export const SPOKEN_NUMBER_LANGS: Record<Lang, readonly Lang[]> = { en: ["en", "hi"], hi: ["hi", "en"], hinglish: ["hinglish", "hi", "en"] };

// --- Facilitator, export and runtime content (WO-14) -------------------------------------------

/** Where the parts of an installed content pack live, relative to the pack's `files/` folder. */
export const CONTENT_PACK_PATHS = {
  scenarios: "scenarios/",
  tasks: "tasks/",
  guideLexicon: "lexicon/guide.json",
  matcherLexicon: "lexicon/matcher.json",
  hinglishSpeechLexicon: "lexicon/hinglish-speech.json",
  quiz: "quiz.json",
} as const;

/** Version label of the content built into the app (what the shell reports before any pack is installed). */
export const BUNDLED_CONTENT_VERSION = "0.0.0";

export const FACILITATOR_PASSWORD_MIN_LENGTH = 6;
export const CENTRE_NAME_MAX_LENGTH = 60;

/** App pack id of this platform (see UpdateManagerOptions.appPackId). */
export const APP_PACK_ID = "saarthi-app-windows11-x64";

/** The fixed phrases of the mic and speaker check. */
export const AUDIO_CHECK_PHRASE = "Namaste Saarthi";

/** Export file names: `<centre>-<date>.json`; the names-file adds this suffix. */
export const EXPORT_NAMES_SUFFIX = "-names";
export const EXPORT_FILE_EXTENSION = ".json";
/** Longest centre-name part of an export file name. */
export const EXPORT_NAME_PART_MAX = 40;

/** localStorage key for the facilitator's centre settings in the browser build (after the store's prefix). */
export const CENTRE_SETTINGS_KEY = "centre";
/** Shell setting key for the centre settings. */
export const CENTRE_SETTINGS_NATIVE_KEY = "centre";

/** Version label shown for the app in the browser build, which has no installer. */
export const BROWSER_APP_VERSION = "web";

/** Manifest ids of the packs this app installs (see UpdateTarget in @saarthi/updates). */
export const CONTENT_PACK_ID = "saarthi-content";
export const VOICE_PACK_ID = "saarthi-voice";

// --- Practice desktop look and in-context Ruko (WO-19) -----------------------------------------

/** Space a Ruko caption needs above the ringed element; with less room it goes below. */
export const RUKO_CAPTION_HEIGHT_PX = 56;
/** Gap between a ringed element and its Ruko ring. */
export const RUKO_RING_PADDING_PX = 6;
/** How long the mascot keeps its "thinking" face after the practice desktop changes and Saarthi checks it again. */
export const THINKING_HOLD_MS = 700;
