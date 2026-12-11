import type { AudioRef, Lang, SpeechOutput } from "@saarthi/core";
import type { Speaker } from "./speech";

/** SpeechOutput over a plain Speaker (browser voices, or silent). Recorded clips are not played here. */
export class SpeakerSpeechOutput implements SpeechOutput {
  constructor(private readonly speaker: Speaker) {}
  async speak(text: string, lang: Lang, rate: number, _audio?: AudioRef): Promise<void> {
    this.speaker.speak(text, lang, rate);
  }
  stop(): void {
    this.speaker.stop();
  }
}

/**
 * The UI's `Speaker` (queue several lines, stop clears the queue) on top of a `SpeechOutput`
 * (one line, resolves when finished). Lines play one after another; `stop()` drops the rest.
 */
export class SpeechOutputSpeaker implements Speaker {
  private queue: Promise<void> = Promise.resolve();
  /** Bumped by stop(); lines queued before it must not start. */
  private generation = 0;

  constructor(private readonly output: SpeechOutput) {}

  speak(text: string, lang: Lang, rate: number): void {
    const ticket = this.generation;
    this.queue = this.queue.then(async () => {
      if (ticket !== this.generation) return;
      await this.output.speak(text, lang, rate);
    });
  }

  stop(): void {
    this.generation += 1;
    this.queue = Promise.resolve();
    this.output.stop();
  }
}
