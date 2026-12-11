import type { AudioRef, Lang, SpeechOutput } from "@saarthi/core";
import { describe, expect, it } from "vitest";
import { SpeechOutputSpeaker } from "./speech-output";

/** Finishes each line only when the test says so. */
class ControlledOutput implements SpeechOutput {
  readonly started: string[] = [];
  stops = 0;
  private release: (() => void) | null = null;
  speak(text: string, _lang: Lang, _rate: number, _audio?: AudioRef): Promise<void> {
    this.started.push(text);
    return new Promise((resolve) => {
      this.release = resolve;
    });
  }
  finishLine(): void {
    this.release?.();
  }
  stop(): void {
    this.stops += 1;
  }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("SpeechOutputSpeaker", () => {
  it("speaks queued lines one after another", async () => {
    const output = new ControlledOutput();
    const speaker = new SpeechOutputSpeaker(output);
    speaker.speak("one", "en", 1);
    speaker.speak("two", "en", 1);
    await flush();
    expect(output.started).toEqual(["one"]);
    output.finishLine();
    await flush();
    expect(output.started).toEqual(["one", "two"]);
  });

  it("stop() drops lines that have not started and stops the current one", async () => {
    const output = new ControlledOutput();
    const speaker = new SpeechOutputSpeaker(output);
    speaker.speak("one", "en", 1);
    speaker.speak("two", "en", 1);
    await flush();
    speaker.stop();
    output.finishLine();
    await flush();
    expect(output.started).toEqual(["one"]);
    expect(output.stops).toBe(1);
  });
});
