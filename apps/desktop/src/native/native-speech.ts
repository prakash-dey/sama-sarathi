import type { AudioRef, Lang, SpeechOutput, Transcript } from "@saarthi/core";
import { invoke } from "@tauri-apps/api/core";
import type { LevelledSpeechInput } from "../services/speech-input";
import { COMMANDS } from "./bridge-names";

/** Mirror of `Availability` in crates/saarthi-speech. */
export interface SpeechStatus {
  ttsLanguages: Lang[];
  sttAvailable: boolean;
}

const NO_SPEECH: SpeechStatus = { ttsLanguages: [], sttAvailable: false };

/** A failed status call (old shell, no commands) means "no native speech", never a crash. */
export async function readSpeechStatus(): Promise<SpeechStatus> {
  try {
    return await invoke<SpeechStatus>(COMMANDS.speechStatus);
  } catch {
    return NO_SPEECH;
  }
}

/**
 * Piper voice (or a recorded clip) through the Rust shell. When the shell has no voice for the
 * language, or speaking fails, it falls back to `fallback` (on-device browser voices, else silent).
 * The caption is always shown by the UI, whatever happens here.
 */
export class NativeSpeechOutput implements SpeechOutput {
  constructor(private readonly fallback: SpeechOutput) {}

  async speak(text: string, lang: Lang, rate: number, audio?: AudioRef): Promise<void> {
    const status = await readSpeechStatus();
    if (!status.ttsLanguages.includes(lang)) return this.fallback.speak(text, lang, rate, audio);
    try {
      await invoke<void>(COMMANDS.speechSpeak, { text, lang, rate, clipId: audio?.[lang] ?? null });
    } catch {
      await this.fallback.speak(text, lang, rate, audio);
    }
  }

  stop(): void {
    this.fallback.stop();
    void invoke<void>(COMMANDS.speechStop).catch(() => undefined);
  }
}

/** Push-to-talk through whisper.cpp in the Rust shell; audio never leaves the device. */
export class NativeSpeechInput implements LevelledSpeechInput {
  private constructor(readonly available: boolean) {}

  static async create(): Promise<NativeSpeechInput> {
    return new NativeSpeechInput((await readSpeechStatus()).sttAvailable);
  }

  startListening(lang: Lang): Promise<void> {
    return invoke<void>(COMMANDS.speechListenStart, { lang });
  }

  stopListening(): Promise<Transcript | null> {
    return invoke<Transcript | null>(COMMANDS.speechListenStop);
  }

  level(): Promise<number> {
    return invoke<number>(COMMANDS.speechListenLevel).catch(() => 0);
  }
}
