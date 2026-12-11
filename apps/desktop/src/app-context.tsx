import { hinglishForSpeech, localize, type Lang, type LearnerPrefs, type LearnerProfile, type LearnerStore, type LocalizedText, type MemoryItem, type MemoryRecord, type Transcript } from "@saarthi/core";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BUNDLED_CONTENT, type ContentBundle } from "./content-bundle";
import { loadContentBundle } from "./native/content-source";
import { uiText, type UiKey } from "./ui-strings";
import { HTML_LANG, SPEAKING_MS_MAX, SPEAKING_MS_PADDING, SPEAKING_MS_PER_CHAR, DEFAULT_PREFS } from "./config";
import { createBrowserRuntime } from "./native/runtime";
import type { NativeRuntime } from "./native/ports";
import type { AppWarningCode } from "./native/bridge-names";
import { newId, setActiveLearnerId } from "./services/store";
import type { Speaker } from "./services/speech";

export type Route =
  | { name: "welcome" }
  | { name: "home" }
  | { name: "scenarios" }
  | { name: "player"; id: string }
  /** startStepIndex resumes a saved task (0-based). */
  | { name: "task"; id: string; startStepIndex?: number }
  | { name: "memory" }
  | { name: "settings" }
  /** First run, after the profile is made: the spoken explanation and consent choice. */
  | { name: "intro" }
  /** The 10-question check. `firstRun` continues into the first story afterwards. */
  | { name: "quiz"; quizId: "pre" | "post"; firstRun?: boolean }
  | { name: "learned" }
  /** Demo mode (F19): works without a signed-in learner and saves nothing. */
  | { name: "demo" }
  /** First-run facilitator set-up (password, centre name, audio check). */
  | { name: "setup" }
  /** Facilitator view: asks for the password first. */
  | { name: "facilitator" };

export interface Caption {
  text: string;
  lang: Lang;
}

export interface AppApi {
  route: Route;
  navigate(route: Route): void;
  store: LearnerStore;
  /** Native bridge (real desktop adapter, pointer overlay, companion window), or browser stand-ins. */
  runtime: NativeRuntime;
  learner: LearnerProfile | null;
  /** Language of the signed-in learner, or the welcome-screen choice. */
  lang: Lang;
  setGuestLang(lang: Lang): void;
  /** Signs in and opens `next` (Home by default). */
  signIn(profile: LearnerProfile, next?: Route): void;
  signOut(): void;
  updatePrefs(patch: Partial<LearnerPrefs>): Promise<void>;
  /** Changes profile fields other than prefs (e.g. the facilitator-detail consent). */
  updateProfile(patch: Partial<Pick<LearnerProfile, "allowFacilitatorDetail">>): Promise<void>;
  memory: MemoryRecord[];
  remember(item: MemoryItem): Promise<void>;
  /** Replace the single lastSession record (keeps memory from growing). */
  rememberLastSession(taskId: string, stepIndex: number): Promise<void>;
  forget(recordId: string): Promise<void>;
  forgetAll(): Promise<void>;
  /** Speak lines in order (cancelling anything before) and show them as the caption. */
  say(lines: LocalizedText | LocalizedText[]): void;
  caption: Caption | null;
  speaking: boolean;
  replay(): void;
  speaker: Speaker;
  /** What the app teaches: the installed content pack when valid, else the built-in content. */
  content: ContentBundle;
  /** Re-read the installed content pack (call after installing or rolling back a content update). */
  reloadContent(): Promise<void>;
  /**
   * Talk button (F3) plumbing. A screen registers a handler while it is shown (see
   * `useTranscriptHandler`); the button delivers what the learner said to the newest one.
   * Returns the unregister function.
   */
  registerTranscriptHandler(handler: (transcript: Transcript) => void): () => void;
  /** Called by the talk button. Returns false when no screen is listening. */
  deliverTranscript(transcript: Transcript): boolean;
}

const Ctx = createContext<AppApi | null>(null);

export function useApp(): AppApi {
  const api = useContext(Ctx);
  if (!api) throw new Error("useApp must be used inside <AppProvider>");
  return api;
}

/** Words for each startup problem the shell can report. */
const WARNING_TEXT: Record<AppWarningCode, UiKey> = {
  "learner-store-unreadable": "warningLearnerStoreUnreadable",
  "content-pack-invalid": "warningContentPackInvalid",
};

export interface AppProviderProps {
  store: LearnerStore;
  /** Defaults to the browser runtime (practice desktop only). */
  runtime?: NativeRuntime;
  speaker: Speaker;
  initialRoute?: Route;
  initialLearner?: LearnerProfile;
  children: ReactNode;
}

export function AppProvider({ store, runtime: runtimeProp, speaker, initialRoute, initialLearner, children }: AppProviderProps) {
  const [fallbackRuntime] = useState(() => createBrowserRuntime(store));
  const runtime = runtimeProp ?? fallbackRuntime;
  const [route, navigate] = useState<Route>(initialRoute ?? { name: "welcome" });
  const [learner, setLearner] = useState<LearnerProfile | null>(initialLearner ?? null);
  const [guestLang, setGuestLang] = useState<Lang>(DEFAULT_PREFS.lang);
  const [memory, setMemory] = useState<MemoryRecord[]>([]);
  const [caption, setCaption] = useState<Caption | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [content, setContent] = useState<ContentBundle>(BUNDLED_CONTENT);
  const linesRef = useRef<string[]>([]);
  const speakTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const lang: Lang = learner?.prefs.lang ?? guestLang;
  const audio = learner?.prefs.audio ?? true;
  const rate = learner?.prefs.voiceRate ?? 1;
  const textScale = learner?.prefs.textScale ?? 1;
  const highContrast = learner?.prefs.highContrast ?? false;

  // Document-level preferences: language, text size, contrast.
  useEffect(() => {
    document.documentElement.lang = HTML_LANG[lang];
    document.documentElement.style.setProperty("--text-scale", String(textScale));
    document.body.classList.toggle("high-contrast", highContrast);
  }, [lang, textScale, highContrast]);

  const learnerId = learner?.id ?? null;
  const reload = useCallback(async () => {
    setMemory(learnerId ? await store.listMemory(learnerId) : []);
  }, [store, learnerId]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const hinglishSpeechLexicon = content.hinglishSpeechLexicon;
  const speakLines = useCallback(
    (texts: string[], speechLang: Lang) => {
      speaker.stop();
      if (speakTimer.current) clearTimeout(speakTimer.current);
      if (!audio) {
        setSpeaking(false);
        return;
      }
      // Hinglish is converted here, once, and spoken with the Hindi voice; the speakers below never see "hinglish".
      const voiceLang: Lang = speechLang === "hinglish" ? "hi" : speechLang;
      for (const text of texts) speaker.speak(speechLang === "hinglish" ? hinglishForSpeech(text, hinglishSpeechLexicon) : text, voiceLang, rate);
      setSpeaking(true);
      const speakingMs = Math.min(SPEAKING_MS_MAX, texts.join(" ").length * SPEAKING_MS_PER_CHAR + SPEAKING_MS_PADDING);
      speakTimer.current = setTimeout(() => setSpeaking(false), speakingMs);
    },
    [speaker, audio, rate, hinglishSpeechLexicon],
  );

  useEffect(
    () => () => {
      speaker.stop();
      if (speakTimer.current) clearTimeout(speakTimer.current);
    },
    [speaker],
  );

  const say = useCallback(
    (lines: LocalizedText | LocalizedText[]) => {
      const list = Array.isArray(lines) ? lines : [lines];
      const texts = list.map((x) => localize(x, lang)).filter((line) => line.trim() !== "");
      linesRef.current = texts;
      setCaption({ text: texts.join(" "), lang });
      speakLines(texts, lang);
    },
    [lang, speakLines],
  );

  const replay = useCallback(() => {
    if (linesRef.current.length > 0) speakLines(linesRef.current, lang);
  }, [lang, speakLines]);

  const remember = useCallback(
    async (item: MemoryItem) => {
      if (!learnerId) return;
      await store.appendMemory({ id: newId("m"), learnerId, at: new Date().toISOString(), item });
      await reload();
    },
    [store, learnerId, reload],
  );

  const rememberLastSession = useCallback(
    async (taskId: string, stepIndex: number) => {
      if (!learnerId) return;
      const old = (await store.listMemory(learnerId)).filter((record) => record.item.kind === "lastSession" && record.item.taskId !== undefined);
      for (const record of old) await store.deleteMemory(learnerId, record.id);
      await store.appendMemory({ id: newId("m"), learnerId, at: new Date().toISOString(), item: { kind: "lastSession", taskId, stepIndex } });
      await reload();
    },
    [store, learnerId, reload],
  );

  const forget = useCallback(
    async (recordId: string) => {
      if (!learnerId) return;
      await store.deleteMemory(learnerId, recordId);
      await reload();
    },
    [store, learnerId, reload],
  );

  const forgetAll = useCallback(async () => {
    if (!learnerId) return;
    await store.deleteAllMemory(learnerId);
    await reload();
  }, [store, learnerId, reload]);

  const signIn = useCallback((profile: LearnerProfile, next: Route = { name: "home" }) => {
    setActiveLearnerId(profile.id);
    setLearner(profile);
    navigate(next);
  }, []);

  const signOut = useCallback(() => {
    speaker.stop();
    setLearner(null);
    setMemory([]);
    setCaption(null);
    linesRef.current = [];
    navigate({ name: "welcome" });
  }, [speaker]);

  const updatePrefs = useCallback(
    async (patch: Partial<LearnerPrefs>) => {
      if (!learner) return;
      const next: LearnerProfile = { ...learner, prefs: { ...learner.prefs, ...patch } };
      await store.saveProfile(next);
      setLearner(next);
    },
    [learner, store],
  );

  const updateProfile = useCallback(
    async (patch: Partial<Pick<LearnerProfile, "allowFacilitatorDetail">>) => {
      if (!learner) return;
      const next: LearnerProfile = { ...learner, ...patch };
      await store.saveProfile(next);
      setLearner(next);
    },
    [learner, store],
  );

  // Problems (startup warnings from the shell, an unusable content pack) are spoken by Saarthi.
  // A warning can arrive more than once (event and the "take" call), so each code is shown once.
  const sayRef = useRef(say);
  sayRef.current = say;
  const shownWarnings = useRef(new Set<AppWarningCode>());
  const showWarning = useCallback((code: AppWarningCode) => {
    if (shownWarnings.current.has(code)) return;
    shownWarnings.current.add(code);
    sayRef.current(uiText(WARNING_TEXT[code]));
  }, []);
  useEffect(() => {
    const unsubscribe = runtime.warnings.subscribe(showWarning);
    void runtime.warnings.take().then((codes) => codes.forEach(showWarning));
    return unsubscribe;
  }, [runtime, showWarning]);

  const reloadContent = useCallback(async () => {
    const loaded = await loadContentBundle(runtime.content);
    setContent(loaded.bundle);
    if (loaded.packRejected) showWarning("content-pack-invalid");
  }, [runtime, showWarning]);
  useEffect(() => {
    void reloadContent();
  }, [reloadContent]);

  const transcriptHandlers = useRef<((transcript: Transcript) => void)[]>([]);
  const registerTranscriptHandler = useCallback((handler: (transcript: Transcript) => void) => {
    transcriptHandlers.current.push(handler);
    return () => {
      transcriptHandlers.current = transcriptHandlers.current.filter((registered) => registered !== handler);
    };
  }, []);
  const deliverTranscript = useCallback((transcript: Transcript) => {
    const newest = transcriptHandlers.current.at(-1);
    newest?.(transcript);
    return newest !== undefined;
  }, []);

  const api = useMemo<AppApi>(
    () => ({
      route, navigate, store, runtime, learner, lang, setGuestLang, signIn, signOut, updatePrefs, updateProfile, memory, remember,
      rememberLastSession, forget, forgetAll, say, caption, speaking, replay, speaker, content, reloadContent,
      registerTranscriptHandler, deliverTranscript,
    }),
    [route, store, runtime, learner, lang, signIn, signOut, updatePrefs, updateProfile, memory, remember, rememberLastSession, forget, forgetAll, say, caption, speaking, replay, speaker, content, reloadContent, registerTranscriptHandler, deliverTranscript],
  );

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
