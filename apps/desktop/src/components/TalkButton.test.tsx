import type { Lang, Transcript } from "@saarthi/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppProvider } from "../app-context";
import { createBrowserRuntime } from "../native/runtime";
import type { LevelledSpeechInput } from "../services/speech-input";
import { useTranscriptHandler } from "../services/speech-hooks";
import { SilentSpeaker } from "../services/speech";
import { LocalLearnerStore } from "../services/store";
import { TEST_LEARNER } from "../test-helpers";
import { TalkButton } from "./TalkButton";

class FakeInput implements LevelledSpeechInput {
  readonly started: Lang[] = [];
  constructor(
    readonly available: boolean,
    private readonly transcript: Transcript | null,
  ) {}
  async startListening(lang: Lang): Promise<void> {
    this.started.push(lang);
  }
  async stopListening(): Promise<Transcript | null> {
    return this.transcript;
  }
  async level(): Promise<number> {
    return 0.5;
  }
}

function Listener({ heard }: { heard: string[] }) {
  useTranscriptHandler((transcript) => heard.push(transcript.text));
  return <TalkButton />;
}

function renderTalk(input: LevelledSpeechInput, heard: string[]) {
  const store = new LocalLearnerStore();
  const runtime = { ...createBrowserRuntime(store), speechInput: input };
  return render(
    <AppProvider store={store} runtime={runtime} speaker={new SilentSpeaker()} initialLearner={TEST_LEARNER} initialRoute={{ name: "home" }}>
      <Listener heard={heard} />
    </AppProvider>,
  );
}

describe("TalkButton", () => {
  it("is hidden when speech input is unavailable", () => {
    renderTalk(new FakeInput(false, null), []);
    expect(screen.queryByTestId("talk-button")).toBeNull();
  });

  it("listens while held and hands the transcript to the current screen on release", async () => {
    const heard: string[] = [];
    const input = new FakeInput(true, { text: "folder kaise banaye", lang: "en" });
    renderTalk(input, heard);
    const button = await screen.findByTestId("talk-button");
    fireEvent.keyDown(button, { key: " " });
    expect(input.started).toEqual(["en"]);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    fireEvent.keyUp(button, { key: " " });
    await screen.findByText("Hold and speak", { selector: ".talk-label" });
    expect(heard).toEqual(["folder kaise banaye"]);
  });
});
