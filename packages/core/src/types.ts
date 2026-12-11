/**
 * Saarthi core contracts.
 *
 * OWNED BY THE ARCHITECT/REVIEWER. Coders implement against these types and
 * must not change them without an approved change request (see docs/CODER_GUIDE.md).
 *
 * Rules:
 *  - This package is pure TypeScript: no DOM, no Node APIs, no network.
 *  - Everything learner-facing is LocalizedText (English + Hindi, plus Hinglish in Latin script).
 */

// ---------------------------------------------------------------------------
// Language
// ---------------------------------------------------------------------------

/**
 * "hinglish" is Hindi-English as people text it, written in Latin script ("Ruko. Mat chhuo.").
 * It is spoken by the Hindi voice after conversion to Devanagari (see HinglishSpeechLexicon).
 */
export type Lang = "en" | "hi" | "hinglish";
export const LANGS: readonly Lang[] = ["en", "hi", "hinglish"] as const;
/** Language a new learner starts with unless the centre settings say otherwise. */
export const DEFAULT_LANG: Lang = "hinglish";

/**
 * Learner-facing text. `en` and `hi` are required. `hinglish` is optional in the type so packs
 * written before it existed still load (localize falls back to English); shipped content must have it.
 */
export interface LocalizedText {
  en: string;
  hi: string;
  hinglish?: string;
}

/** Pre-recorded audio clip ids, one per language. Missing = use TTS. */
export interface AudioRef {
  en?: string;
  hi?: string;
  hinglish?: string;
}

// ---------------------------------------------------------------------------
// Scenarios (the 17-story curriculum) — PRD "Learning content"
// ---------------------------------------------------------------------------

export type ModuleId = "computer-basics" | "online-safety" | "ai-wisely" | "capstone";

/** Which simulated app the scenario runs inside (PRD F7). */
export type SimulatedAppKind =
  | "mail"
  | "browser"
  | "chat"
  | "upi"
  | "file-manager"
  | "ai-chat"
  | "desktop";

/** The five-step scenario pattern, plus a terminal phase. */
export type ScenarioPhase = "setup" | "action" | "ruko" | "explain" | "practise" | "done";

export interface ScenarioOption {
  id: string;
  label: LocalizedText;
  next: string;
  /** True if this is the safe choice. Used for safe-choice-rate metrics. */
  safe: boolean;
  /** Spoken right after the choice, before moving to `next`. */
  feedback?: LocalizedText;
}

export type ScenarioInteraction =
  /** Learner taps "Next" / says "aage". */
  | { type: "continue"; next: string }
  /** A decision point. If `ruko` is true the UI plays the Ruko! interruption first (F8). */
  | { type: "choice"; ruko?: boolean; options: ScenarioOption[] }
  /** Terminal node. */
  | { type: "end" };

export interface ScenarioNode {
  id: string;
  phase: ScenarioPhase;
  /** What Saarthi says on entering this node. */
  say: LocalizedText;
  audio?: AudioRef;
  /** Spoken when the learner asks for a hint on this node (F9). */
  hint?: LocalizedText;
  /**
   * Props for the simulated app screen. Opaque to the engine; each simulated
   * app in the UI defines its own schema (e.g. mail: {from, subject, body, links}).
   */
  screen?: Record<string, unknown>;
  interaction: ScenarioInteraction;
}

export interface Scenario {
  /** Stable id, e.g. "s06-bank-otp". */
  id: string;
  /** 1..17, order in the curriculum. */
  number: number;
  module: ModuleId;
  title: LocalizedText;
  keyLesson: LocalizedText;
  /** Expected minutes, 3–7. */
  durationMin: number;
  app: SimulatedAppKind;
  /** Node id to start at. */
  start: string;
  nodes: Record<string, ScenarioNode>;
}

export interface DecisionRecord {
  nodeId: string;
  phase: ScenarioPhase;
  optionId: string;
  safe: boolean;
  /** 1 for the first answer at this node in this run, 2 for the next, ... */
  tryNumber: number;
}

export interface ScenarioRunState {
  scenarioId: string;
  nodeId: string;
  /** Node ids visited, in order (includes current). */
  history: string[];
  decisions: DecisionRecord[];
  hintsUsed: number;
  /** 1 for the learner's first run of this scenario, 2 for the next, ... */
  attempt: number;
  status: "running" | "completed" | "skipped";
}

export type ScenarioEvent =
  | { type: "continue" }
  | { type: "choose"; optionId: string }
  | { type: "hint" }
  /** Go back to the most recent choice node and answer again. */
  | { type: "retry" }
  /** Abandon the scenario (F9 "skip ahead"). */
  | { type: "skip" };

/** Side effects the UI must perform. The engine never performs I/O itself. */
export type ScenarioEffect =
  | { type: "speak"; text: LocalizedText; audio?: AudioRef }
  | { type: "ruko" }
  | { type: "showNode"; node: ScenarioNode }
  | { type: "completed"; result: ScenarioResult }
  | { type: "invalid"; reason: string };

export interface ScenarioResult {
  scenarioId: string;
  attempt: number;
  /** All practise-phase decisions were safe on their first try. Unlocks the next scenario. */
  practisePassed: boolean;
  /** First-try decisions that were safe / total first-try decisions. */
  firstTrySafe: number;
  firstTryTotal: number;
  hintsUsed: number;
  skipped: boolean;
}

// ---------------------------------------------------------------------------
// Task library (guided real-computer tasks) — PRD "Task guidance"
// ---------------------------------------------------------------------------

export type OsId = "windows11" | "linux" | "macos";

export type TaskCategory = "files" | "documents" | "internet" | "settings" | "apps";

/** Well-known folders, resolved to real paths by the platform adapter. */
export type KnownFolder = "documents" | "desktop" | "downloads" | "pictures" | "home";

/**
 * A UI element, identified by accessibility role + visible label, never by
 * screen position (PRD risk: screens differ between versions).
 */
export interface UiTarget {
  /** Accessibility role, normalised: "button" | "menuitem" | "treeitem" | "edit" | "window" | ... */
  role: string;
  /** Visible label per language of the OS UI. */
  name: LocalizedText;
  /** Optional app id that owns the element, e.g. "file-explorer". */
  app?: string;
}

/**
 * Platform-neutral description of how to confirm a step (PRD "How Saarthi checks each step").
 * `${var}` in strings is substituted from the task run's captured variables.
 */
export type CheckSpec =
  | { kind: "appActive"; app: string }
  | { kind: "folderShowing"; app: string; folder: KnownFolder }
  | { kind: "uiVisible"; target: UiTarget }
  /** A new file/folder appeared in `in`. Its name is captured into `captureAs` if given. */
  | { kind: "created"; in: KnownFolder; itemType: "file" | "folder"; captureAs?: string }
  | { kind: "exists"; in: KnownFolder; name: string; itemType: "file" | "folder" }
  /** An item is selected in the app's current folder view. Its name is captured into `captureAs` if given. */
  | { kind: "selected"; in: KnownFolder; itemType: "file" | "folder"; captureAs?: string }
  /** An item in `in` was renamed after the step started. The new name is captured into `captureAs` if given. */
  | { kind: "renamed"; in: KnownFolder; itemType: "file" | "folder"; captureAs?: string }
  /** An item named `name` (may use ${var}) no longer exists in `in`. */
  | { kind: "deleted"; in: KnownFolder; name: string; itemType: "file" | "folder" }
  | { kind: "setting"; key: string; equals: string | number | boolean }
  /** No system check possible: ask the learner (PRD: "only asks if no check is possible"). */
  | { kind: "askLearner" };

/** Per-OS details for one step: where to point and what the button is called. */
export interface StepPlatformDetail {
  /** Overrides TaskStep.say on this OS. */
  say?: LocalizedText;
  /** Where the on-screen pointer goes (F26). null = no pointer for this step. */
  target?: UiTarget | null;
  /** Overrides TaskStep.check on this OS. */
  check?: CheckSpec;
}

export interface TaskStep {
  id: string;
  /** Platform-neutral instruction. May contain ${var}. */
  say: LocalizedText;
  /** Spoken when stuck / on failure. */
  hint?: LocalizedText;
  check: CheckSpec;
  platforms: Partial<Record<OsId, StepPlatformDetail>>;
}

export interface TaskDef {
  /** Stable id, e.g. "files.create-folder". */
  id: string;
  category: TaskCategory;
  title: LocalizedText;
  /** Phrases learners may say to ask for this task, used by the matcher. */
  aliases: {
    en: string[];
    hi: string[];
    /** Typed/spoken Hinglish phrasings in Latin script. */
    hinglish?: string[];
  };
  /** Risky tasks get an "are you sure?" moment and a safety tip first (PRD). */
  risky?: { tip: LocalizedText };
  /** Spoken when the task is done. May contain ${var}. */
  done: LocalizedText;
  steps: TaskStep[];
  /** OSes this task has been written and tested for. */
  supportedOs: OsId[];
}

// ---------------------------------------------------------------------------
// System adapter — the ONLY place OS-specific code lives (PRD "Design choices")
// ---------------------------------------------------------------------------

export interface ScreenRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CheckContext {
  /** Variables captured earlier in this task run. */
  vars: Record<string, string>;
  /** When the current step started (ms epoch); `created` checks only count changes after this. */
  stepStartedAt: number;
  lang: Lang;
}

export interface CheckResult {
  status: "pass" | "fail" | "unknown";
  /** Values captured by the check (e.g. created folder name). */
  captured?: Record<string, string>;
  /** Short machine-readable note of what was actually observed, for off-track handling. */
  observed?: string;
}

export type SystemEvent =
  | {
      type: "fs";
      change: "created" | "deleted" | "renamed" | "modified";
      itemType: "file" | "folder";
      /** Known folder it happened in, if any. Absolute paths never leave the adapter. */
      in: KnownFolder | "other";
      name: string;
      at: number;
    }
  | { type: "appActive"; app: string; at: number }
  | { type: "learnerInput"; at: number };

export interface SystemAdapter {
  readonly os: OsId;
  evaluate(check: CheckSpec, ctx: CheckContext): Promise<CheckResult>;
  /** Screen rectangle of a UI element, or null if not found. */
  locate(target: UiTarget, lang: Lang): Promise<ScreenRect | null>;
  /** Returns an unsubscribe function. */
  subscribe(listener: (e: SystemEvent) => void): () => void;
}

// ---------------------------------------------------------------------------
// Task guide engine state (pure reducer; a driver feeds it adapter results)
// ---------------------------------------------------------------------------

export interface TaskRunState {
  taskId: string;
  os: OsId;
  stepIndex: number;
  vars: Record<string, string>;
  stepStartedAt: number;
  /** Last time the learner did anything or Saarthi spoke; for the 20 s stuck rule. */
  lastActivityAt: number;
  failuresThisStep: number;
  hintsUsed: number;
  status: "confirming-risk" | "running" | "completed" | "cancelled";
}

export type TaskEvent =
  | { type: "confirmRisk"; proceed: boolean; at: number }
  | { type: "checkResult"; result: CheckResult; at: number }
  | { type: "system"; event: SystemEvent }
  | { type: "tick"; now: number }
  | { type: "hint"; at: number }
  | { type: "cancel" };

export type TaskEffect =
  | { type: "speak"; text: LocalizedText }
  | { type: "point"; target: UiTarget | null }
  /** Driver should run this check against the adapter and feed back a checkResult. */
  | { type: "runCheck"; check: CheckSpec; ctx: CheckContext }
  | { type: "offTrack"; observed: string; say: LocalizedText }
  | { type: "completed"; result: TaskRunResult };

export interface TaskRunResult {
  taskId: string;
  /** True if no hints were used and no step failed. Counts toward "learned" (3 in a row). */
  unaided: boolean;
  vars: Record<string, string>;
  cancelled: boolean;
}

/** Inactivity before Saarthi offers help (PRD F28). */
export const STUCK_AFTER_MS = 20_000;

// ---------------------------------------------------------------------------
// Learners, memory, progress — PRD "Memory"
// ---------------------------------------------------------------------------

export interface LearnerPrefs {
  lang: Lang;
  /** 0.5–1.5, 1 = normal. */
  voiceRate: number;
  /** 1.0–1.5 (PRD: text size up to 150%). */
  textScale: number;
  audio: boolean;
  highContrast: boolean;
}

export interface LearnerProfile {
  id: string;
  /** First name only (PRD "Minimal learner data"). */
  name: string;
  /** Avatar picture id from the bundled set. */
  avatar: string;
  /** Hash of the optional 4-digit PIN, never the PIN. */
  pinHash?: string;
  prefs: LearnerPrefs;
  createdAt: string;
  /** Random pseudonymous code used in facilitator exports instead of the name, e.g. "L-7K2Q". */
  code: string;
  /** Guardian consent for learners under 18 (PRD "Consent and transparency"). Recorded by the facilitator. */
  consent?: { guardianConsentRecorded: boolean; recordedAt: string };
  /** Learner allows the facilitator to see detailed activity, not only progress and skills (PRD Memory rules). */
  allowFacilitatorDetail: boolean;
}

/**
 * One remembered fact. Never contains file contents, typed text, passwords,
 * screenshots or voice (PRD "Memory rules").
 */
export type MemoryItem =
  | { kind: "lastSession"; taskId?: string; stepIndex?: number; scenarioId?: string }
  | { kind: "taskDone"; taskId: string; vars: Record<string, string>; unaided: boolean }
  | { kind: "struggle"; taskId: string; stepId: string }
  | { kind: "question"; text: string; matchedTaskId?: string }
  | { kind: "scenario"; result: ScenarioResult }
  | { kind: "quiz"; quizId: "pre" | "post"; score: number; total: number; answers: QuizAnswer[] }
  /** A guided task step that needed help (hint, stuck, off-track); feeds the facilitator's "stuck points". */
  | { kind: "stepHelp"; taskId: string; stepIndex: number; reason: "hint" | "stuck" | "offTrack" };

export interface MemoryRecord {
  id: string;
  learnerId: string;
  /** ISO timestamp. */
  at: string;
  item: MemoryItem;
}

/** Derived, never stored separately from the records it is computed from. */
export interface SkillSummary {
  taskId: string;
  timesDone: number;
  /** Consecutive most-recent unaided completions. */
  unaidedStreak: number;
  /** unaidedStreak >= LEARNED_AFTER_UNAIDED */
  learned: boolean;
}

export const LEARNED_AFTER_UNAIDED = 3;

/** Storage port. Browser dev build uses IndexedDB/localStorage; desktop uses encrypted SQLite. */
export interface LearnerStore {
  listProfiles(): Promise<LearnerProfile[]>;
  saveProfile(p: LearnerProfile): Promise<void>;
  /** Deletes the profile AND all its memory in one step (PRD "Right to delete"). */
  deleteProfile(learnerId: string): Promise<void>;
  appendMemory(r: MemoryRecord): Promise<void>;
  listMemory(learnerId: string): Promise<MemoryRecord[]>;
  deleteMemory(learnerId: string, recordId: string): Promise<void>;
  deleteAllMemory(learnerId: string): Promise<void>;
}

// ---------------------------------------------------------------------------
// Language data passed into engines (lives in @saarthi/content, never hardcoded in core)
// ---------------------------------------------------------------------------

/** Words the task guide needs to describe what happened on the computer. */
export interface GuideLexicon {
  /** Display names of known folders, plus "other" for anywhere else. */
  places: Record<KnownFolder | "other", LocalizedText>;
  itemTypes: Record<"file" | "folder", LocalizedText>;
  /** Spoken when an item was created in the wrong place. Vars: ${itemType} ${name} ${wrongPlace} ${rightPlace}. */
  offTrackCreated: LocalizedText;
}

/**
 * Turns Latin-script Hinglish into Devanagari for the Hindi voice. Data, not code:
 * lives in packages/content/lexicon/hinglish-speech.json.
 */
export interface HinglishSpeechLexicon {
  /** Normalised Latin word ("ruko") → Devanagari ("रुको"). */
  words: Record<string, string>;
  /** Words to leave in Latin script and let the voice say as English ("OTP", "UPI"). */
  keepAsEnglish: string[];
}

/** Language data for the task matcher (Hinglish-aware). */
export interface MatcherLexicon {
  /** Words ignored when comparing (already normalised). */
  stopwords: string[];
  /** Variant word (normalised) → canonical word. Keep small; only words aliases use. */
  synonyms: Record<string, string>;
  /** Matches below this score are dropped (0–1). */
  minScore: number;
  /** Maximum matches returned. */
  maxResults: number;
}

// ---------------------------------------------------------------------------
// Quizzes (PRD F15: 10-question pre/post check, answered by voice or tap)
// ---------------------------------------------------------------------------

export interface QuizOption {
  id: string;
  label: LocalizedText;
  correct: boolean;
}

export interface QuizQuestion {
  id: string;
  module: ModuleId;
  prompt: LocalizedText;
  audio?: AudioRef;
  options: QuizOption[];
}

/** The same questions are used before (pre) and after (post) the curriculum, so scores compare. */
export interface Quiz {
  id: string;
  questions: QuizQuestion[];
}

export interface QuizAnswer {
  questionId: string;
  optionId: string;
  correct: boolean;
}

// ---------------------------------------------------------------------------
// Centre settings and facilitator (PRD F17–F19, facilitator set-up)
// ---------------------------------------------------------------------------

export interface CentreSettings {
  centreName: string;
  defaultLang: Lang;
  /** PBKDF2-SHA256 hash, "pbkdf2$<iterations>$<saltBase64>$<hashBase64>". Never the password. */
  facilitatorPasswordHash: string;
  /** Online sync/updates are off unless a facilitator turns them on (PRD "No network by default"). */
  onlineUpdatesEnabled: boolean;
  /** Set once the 2-minute mic and speaker check has passed. */
  audioCheckPassedAt?: string;
  createdAt: string;
}

/** Key/value settings stored encrypted next to learner data. */
export interface SettingsStore {
  getCentreSettings(): Promise<CentreSettings | null>;
  saveCentreSettings(settings: CentreSettings): Promise<void>;
}

/** Anonymised progress export for programme teams (PRD F18). Learner codes, never names. */
export interface AnonymisedExport {
  format: 1;
  centreName: string;
  exportedAt: string;
  appVersion: string;
  contentVersion: string;
  learners: AnonymisedLearner[];
}

export interface AnonymisedLearner {
  code: string;
  createdMonth: string;
  scenariosPassed: number;
  scenariosCompleted: number;
  /** First-try safe decisions / first-try decisions, first attempt of each scenario. */
  firstAttemptSafeRate: number | null;
  /** Same, for repeat attempts (PRD safe-choice-rate metric: first vs repeat attempt). */
  repeatAttemptSafeRate: number | null;
  preQuizScore: number | null;
  postQuizScore: number | null;
  quizTotal: number;
  tasksDone: number;
  tasksLearned: number;
  /** Guided task success, confirmed by Saarthi's own checks. */
  stepHelpCount: number;
}

// ---------------------------------------------------------------------------
// Speech (PRD F2, F3; M4). Implementations: native shell (Piper/whisper.cpp) or browser fallback.
// ---------------------------------------------------------------------------

export interface SpeechOutput {
  /** Plays the pre-recorded clip if `audio` has one for `lang`, else synthesises `text`. Resolves when done or stopped. */
  speak(text: string, lang: Lang, rate: number, audio?: AudioRef): Promise<void>;
  stop(): void;
}

export interface Transcript {
  text: string;
  lang: Lang;
}

/** Push-to-talk (F3). Audio never leaves the device and is discarded right after transcription. */
export interface SpeechInput {
  readonly available: boolean;
  startListening(lang: Lang): Promise<void>;
  /** Stops and returns the transcript, or null if nothing was understood. */
  stopListening(): Promise<Transcript | null>;
}
