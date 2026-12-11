import type { AudioRef, Lang, SpeechOutput } from "@saarthi/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NativeSpeechInput, NativeSpeechOutput } from "./native-speech";

const invoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({ invoke: (command: string, args?: unknown) => invoke(command, args) }));

class RecordingOutput implements SpeechOutput {
  readonly spoken: string[] = [];
  async speak(text: string, _lang: Lang, _rate: number, _audio?: AudioRef): Promise<void> {
    this.spoken.push(text);
  }
  stop(): void {}
}

describe("native speech", () => {
  beforeEach(() => {
    invoke.mockReset();
  });

  it("speaks through the shell, passing the clip for the language", async () => {
    invoke.mockImplementation(async (command: string) => (command === "speech_status" ? { ttsLanguages: ["hi"], sttAvailable: true } : undefined));
    const fallback = new RecordingOutput();
    await new NativeSpeechOutput(fallback).speak("namaste", "hi", 1, { hi: "welcome-hi" });
    expect(invoke).toHaveBeenCalledWith("speech_speak", { text: "namaste", lang: "hi", rate: 1, clipId: "welcome-hi" });
    expect(fallback.spoken).toEqual([]);
  });

  it("falls back to the browser voice when the shell has no voice for the language", async () => {
    invoke.mockResolvedValue({ ttsLanguages: ["en"], sttAvailable: false });
    const fallback = new RecordingOutput();
    await new NativeSpeechOutput(fallback).speak("namaste", "hi", 1);
    expect(fallback.spoken).toEqual(["namaste"]);
  });

  it("falls back when speaking fails, and treats a missing status command as no speech", async () => {
    invoke.mockImplementation(async (command: string) => {
      if (command === "speech_status") return { ttsLanguages: ["en"], sttAvailable: true };
      throw new Error("speech unavailable");
    });
    const fallback = new RecordingOutput();
    await new NativeSpeechOutput(fallback).speak("hello", "en", 1);
    expect(fallback.spoken).toEqual(["hello"]);

  });

  it("treats a shell without speech commands as having no speech", async () => {
    invoke.mockImplementation(() => Promise.reject(new Error("unknown command")));
    expect((await NativeSpeechInput.create()).available).toBe(false);
  });
});
