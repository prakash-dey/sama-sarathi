import type { LearnerProfile, SpeechInput } from "@saarthi/core";
import { render } from "@testing-library/react";
import { App } from "./App";
import { AppProvider, type Route } from "./app-context";
import { DEFAULT_PREFS } from "./config";
import type { NativeRuntime } from "./native/ports";
import { SilentSpeaker } from "./services/speech";
import { LocalLearnerStore } from "./services/store";

export const TEST_LEARNER: LearnerProfile = {
  id: "learner-priya",
  name: "Priya",
  avatar: "cat",
  prefs: { ...DEFAULT_PREFS, lang: "en" },
  createdAt: "2026-01-01T00:00:00.000Z",
  code: "L-TEST",
  allowFacilitatorDetail: false,
};

export interface RenderOptions {
  runtime?: NativeRuntime;
  speechInput?: SpeechInput;
  learner?: LearnerProfile;
}

export function renderApp(route: Route, options: RenderOptions = {}) {
  const store = new LocalLearnerStore();
  const speaker = new SilentSpeaker();
  const view = render(
    <AppProvider
      store={store}
      speaker={speaker}
      initialRoute={route}
      initialLearner={options.learner ?? TEST_LEARNER}
      {...(options.runtime ? { runtime: options.runtime } : {})}
      {...(options.speechInput ? { speechInput: options.speechInput } : {})}
    >
      <App />
    </AppProvider>,
  );
  return { ...view, store, speaker };
}
