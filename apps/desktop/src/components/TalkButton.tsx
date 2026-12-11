import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useApp } from "../app-context";
import { TALK_LEVEL_POLL_MS } from "../config";
import { useMascotState } from "../lib/mascot-context";
import { uiText, useT } from "../ui-strings";
import { Icon } from "./icons";

type TalkState = "idle" | "listening" | "working";

const TALK_KEY = " ";

/**
 * Push-to-talk (F3): hold the big round button (or Space while it is focused) and speak, release
 * to send. The transcript goes to the screen that registered with `useTranscriptHandler`.
 * Hidden when there is no on-device speech recognition. Audio never leaves the device.
 */
export function TalkButton() {
  const { runtime, lang, say, deliverTranscript } = useApp();
  const translate = useT();
  const input = runtime.speechInput;
  const [state, setState] = useState<TalkState>("idle");
  const [level, setLevel] = useState(0);
  const { setListening } = useMascotState();
  // The microphone may take a moment to open; a release before that must still stop it.
  const starting = useRef<Promise<void> | null>(null);
  const holding = useRef(false);

  // The mascot perks up its ears while the learner is being heard.
  useEffect(() => {
    setListening(state === "listening");
    return () => setListening(false);
  }, [state, setListening]);

  useEffect(() => {
    if (state !== "listening") {
      setLevel(0);
      return undefined;
    }
    const timer = setInterval(() => void input.level().then(setLevel), TALK_LEVEL_POLL_MS);
    return () => clearInterval(timer);
  }, [state, input]);

  const begin = useCallback(() => {
    if (holding.current) return;
    holding.current = true;
    setState("listening");
    starting.current = input.startListening(lang).catch(() => {
      holding.current = false;
      setState("idle");
      say(uiText("talkFailed"));
    });
  }, [input, lang, say]);

  const finish = useCallback(async () => {
    if (!holding.current) return;
    holding.current = false;
    setState("working");
    await starting.current;
    try {
      const transcript = await input.stopListening();
      if (!transcript) say(uiText("talkNotHeard"));
      else deliverTranscript(transcript);
    } catch {
      say(uiText("talkFailed"));
    } finally {
      setState("idle");
    }
  }, [input, say, deliverTranscript]);

  if (!input.available) return null;

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== TALK_KEY || event.repeat) return;
    event.preventDefault();
    begin();
  };
  const onKeyUp = (event: KeyboardEvent) => {
    if (event.key !== TALK_KEY) return;
    event.preventDefault();
    void finish();
  };
  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    begin();
  };

  const label = translate(state === "listening" ? "talkListening" : state === "working" ? "talkWorking" : "talkHold");
  return (
    <div className="talk">
      <button
        type="button"
        className={`talk-btn is-${state}`}
        data-testid="talk-button"
        aria-label={label}
        aria-pressed={state === "listening"}
        disabled={state === "working"}
        style={{ "--talk-level": level } as React.CSSProperties}
        onPointerDown={onPointerDown}
        onPointerUp={() => void finish()}
        onPointerCancel={() => void finish()}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
      >
        <Icon name="mic" size={1.6} />
      </button>
      <span className="talk-label" data-testid="talk-label" aria-live="polite">
        {label}
      </span>
    </div>
  );
}
