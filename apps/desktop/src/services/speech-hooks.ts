import type { Transcript } from "@saarthi/core";
import { useEffect, useRef } from "react";
import { useApp } from "../app-context";

/**
 * Receive what the learner said with the talk button while this screen is shown.
 * The newest registration wins and is released when the screen unmounts, so a screen only
 * ever hears transcripts meant for it. Use it like:
 *
 *   useTranscriptHandler((transcript) => answer(transcript.text));
 */
export function useTranscriptHandler(handler: (transcript: Transcript) => void): void {
  const { registerTranscriptHandler } = useApp();
  // Always call the latest closure without re-registering on every render.
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => registerTranscriptHandler((transcript) => latest.current(transcript)), [registerTranscriptHandler]);
}
