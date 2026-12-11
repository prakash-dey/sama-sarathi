/** How the Saarthi mascot looks right now. Local to the desktop app: the contracts do not know about faces. */
export const MASCOT_MOODS = ["idle", "listening", "thinking", "speaking", "celebrating", "concerned", "sleeping"] as const;
export type MascotMood = (typeof MASCOT_MOODS)[number];

/** What the app knows at one moment; `resolveMascotMood` turns it into one face. */
export interface MoodSignals {
  /** Set by the screen being shown (Ruko or an unsafe answer: concerned, a badge: celebrating, a check running: thinking, watching paused: sleeping). */
  screenMood: MascotMood | null;
  /** The learner is holding the talk button. */
  listening: boolean;
  /** Saarthi's voice is playing. */
  speaking: boolean;
}

/**
 * Priority, highest first. Sleeping is a deliberate pause and must not be woken by chatter.
 * Listening beats everything else so the learner always sees they are being heard.
 * A screen's own mood (concerned, celebrating, thinking) beats plain speaking, because the
 * words and the face should agree: Saarthi speaks the Ruko line while looking concerned.
 */
export function resolveMascotMood({ screenMood, listening, speaking }: MoodSignals): MascotMood {
  if (screenMood === "sleeping") return "sleeping";
  if (listening) return "listening";
  if (screenMood !== null) return screenMood;
  return speaking ? "speaking" : "idle";
}

export interface ScenarioMoodInput {
  /** The Ruko pause is showing. */
  ruko: boolean;
  /** The story is over. */
  finished: boolean;
  /** The learner earned the badge (only meaningful when finished). */
  badgeEarned: boolean;
  /** The learner's latest answer was the unsafe one. */
  lastAnswerUnsafe: boolean;
  /** The learner is being asked to choose right now (the previous answer no longer applies). */
  choosing: boolean;
}

/** The face a practice story asks for: concerned at Ruko or after an unsafe answer, celebrating on a badge. */
export function scenarioMood({ ruko, finished, badgeEarned, lastAnswerUnsafe, choosing }: ScenarioMoodInput): MascotMood | null {
  if (ruko) return "concerned";
  if (finished) return badgeEarned ? "celebrating" : "concerned";
  if (lastAnswerUnsafe && !choosing) return "concerned";
  return null;
}

export interface TaskMoodInput {
  /** The learner paused watching. */
  paused: boolean;
  /** Saarthi is asking "are you sure?" about a risky step. */
  confirmingRisk: boolean;
  /** The task ended without being cancelled. */
  finishedOk: boolean;
  /** Saarthi is looking at the desktop again after something changed. */
  checking: boolean;
}

/** The face a guided task asks for: asleep while watching is paused, concerned before a risky step, proud when done, thinking while checking. */
export function taskMood({ paused, confirmingRisk, finishedOk, checking }: TaskMoodInput): MascotMood | null {
  if (paused) return "sleeping";
  if (confirmingRisk) return "concerned";
  if (finishedOk) return "celebrating";
  return checking ? "thinking" : null;
}
