import { localize, type LearnerStore, type SettingsStore } from "@saarthi/core";
import { MockAdapter } from "@saarthi/platform";
import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import { APP_PACK_ID, DEFAULT_LANG } from "../config";
import { WebSpeechSpeaker } from "../services/speech";
import { UnavailableSpeechInput } from "../services/speech-input";
import { SpeakerSpeechOutput } from "../services/speech-output";
import { LocalLearnerStore, LocalSettingsStore } from "../services/store";
import { uiText } from "../ui-strings";
import { COMMANDS, EVENTS, type AppWarningCode } from "./bridge-names";
import { DownloadExportSink } from "./download-export-sink";
import { readDevTrustedKeys } from "./dev-trusted-keys";
import type { CompanionWindow, ContentFeed, NativeRuntime, PointerPresenter, WarningFeed } from "./ports";
import { NativeSpeechInput, NativeSpeechOutput } from "./native-speech";
import { TauriAdapter } from "./tauri-adapter";
import { TauriContentFeed } from "./tauri-content-feed";
import { TauriExportSink } from "./tauri-export-sink";
import { TauriLearnerStore } from "./tauri-learner-store";
import { TauriSettingsStore } from "./tauri-settings-store";
import { TauriPackStore } from "./tauri-pack-store";
import { TauriCompanion, TauriPointer } from "./tauri-pointer";
import { UsbUpdateSource } from "./usb-update-source";

/** Tauri injects this into every webview it creates; plain browsers do not have it. */
export function isNativeShell(): boolean {
  return "__TAURI_INTERNALS__" in window;
}

/** The browser build points with the in-page ring and never resizes anything. */
const inPagePointer: PointerPresenter = { point: async () => undefined };
const noCompanion: CompanionWindow = { enter: async () => undefined, leave: async () => undefined };
const noWarnings: WarningFeed = { take: async () => [], subscribe: () => () => undefined };
const bundledContentOnly: ContentFeed = { readActive: async () => null };

/** Browser / test runtime: mock desktop, localStorage store, nothing native. */
export function createBrowserRuntime(store: LearnerStore = new LocalLearnerStore(), settings: SettingsStore = new LocalSettingsStore()): NativeRuntime {
  return {
    adapter: new MockAdapter({ os: "windows11" }),
    store,
    packStore: null,
    updateSources: async () => [],
    pointer: inPagePointer,
    companion: noCompanion,
    warnings: noWarnings,
    settings,
    content: bundledContentOnly,
    exporter: new DownloadExportSink(),
    devTrustedKeys: async () => [],
    appPackId: APP_PACK_ID,
    speechOutput: new SpeakerSpeechOutput(new WebSpeechSpeaker()),
    speechInput: new UnavailableSpeechInput(),
    voicePackStore: null,
    guidesRealDesktop: false,
  };
}

function createTauriWarningFeed(): WarningFeed {
  return {
    take: () => invoke<AppWarningCode[]>(COMMANDS.takeWarnings),
    subscribe(listener) {
      let unsubscribed = false;
      let stopListening: (() => void) | null = null;
      void listen<AppWarningCode>(EVENTS.appWarning, (message) => listener(message.payload)).then((unlisten) => {
        if (unsubscribed) unlisten();
        else stopListening = unlisten;
      });
      return () => {
        unsubscribed = true;
        stopListening?.();
      };
    },
  };
}

async function createNativeRuntime(): Promise<NativeRuntime> {
  const usbLabel = localize(uiText("usbSourceLabel"), DEFAULT_LANG);
  return {
    adapter: await TauriAdapter.create(),
    store: new TauriLearnerStore(),
    packStore: new TauriPackStore(),
    updateSources: async () => [new UsbUpdateSource(usbLabel)],
    pointer: new TauriPointer(),
    companion: new TauriCompanion(),
    warnings: createTauriWarningFeed(),
    settings: new TauriSettingsStore(),
    content: new TauriContentFeed(),
    exporter: new TauriExportSink(),
    devTrustedKeys: readDevTrustedKeys,
    appPackId: APP_PACK_ID,
    speechOutput: new NativeSpeechOutput(new SpeakerSpeechOutput(new WebSpeechSpeaker())),
    speechInput: await NativeSpeechInput.create(),
    voicePackStore: TauriPackStore.forVoicePacks(),
    guidesRealDesktop: true,
  };
}

export function createRuntime(): Promise<NativeRuntime> {
  return isNativeShell() ? createNativeRuntime() : Promise.resolve(createBrowserRuntime());
}
