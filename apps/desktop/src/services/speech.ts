import type { Lang } from "@saarthi/core";

/** Anything that can speak. The UI never talks to speechSynthesis directly. */
export interface Speaker {
  /** Queue `text` after whatever is being said. */
  speak(text: string, lang: Lang, rate: number): void;
  /** Stop speaking and clear the queue. */
  stop(): void;
}

/** Does nothing. Used in tests and when audio is off. Captions still show. */
export class SilentSpeaker implements Speaker {
  /** Everything that was asked to be spoken, for test assertions. */
  readonly spoken: { text: string; lang: Lang; rate: number }[] = [];
  speak(text: string, lang: Lang, rate: number): void {
    this.spoken.push({ text, lang, rate });
  }
  stop(): void {
    /* nothing to stop */
  }
}

/** Voices for `lang`, ONLY on-device ones (remote voices would send the text to a server). */
export function pickLocalVoice(voices: SpeechSynthesisVoice[], lang: Lang): SpeechSynthesisVoice | null {
  const prefix = lang === "en" ? "en" : "hi";
  const local = voices.filter((voice) => voice.localService === true && voice.lang.toLowerCase().replace("_", "-").startsWith(prefix));
  // Prefer Indian English for English lines.
  const preferred = local.find((voice) => voice.lang.toLowerCase().replace("_", "-") === `${prefix}-in`);
  return preferred ?? local[0] ?? null;
}

/**
 * Browser speech using ONLY local (on-device) voices. If there is no local voice
 * for the language it stays silent; the caption is still on screen.
 */
export class WebSpeechSpeaker implements Speaker {
  private readonly synth: SpeechSynthesis | null =
    typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;

  speak(text: string, lang: Lang, rate: number): void {
    if (!this.synth || typeof SpeechSynthesisUtterance === "undefined") return;
    const voice = pickLocalVoice(this.synth.getVoices(), lang);
    if (!voice) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = rate;
    this.synth.speak(utterance);
  }

  stop(): void {
    this.synth?.cancel();
  }
}
