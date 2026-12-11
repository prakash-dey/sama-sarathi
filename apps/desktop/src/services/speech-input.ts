import type { Lang, SpeechInput, Transcript } from "@saarthi/core";

/** Push-to-talk plus the live microphone level (0..1) the talk button draws. */
export interface LevelledSpeechInput extends SpeechInput {
  level(): Promise<number>;
}

/** Browser build and machines without a voice pack: no listening. The Web Speech recognition API
 *  is deliberately NOT used because it streams audio to a server. */
export class UnavailableSpeechInput implements LevelledSpeechInput {
  readonly available = false;
  async startListening(_lang: Lang): Promise<void> {
    throw new Error("speech input is not available");
  }
  async stopListening(): Promise<Transcript | null> {
    return null;
  }
  async level(): Promise<number> {
    return 0;
  }
}
