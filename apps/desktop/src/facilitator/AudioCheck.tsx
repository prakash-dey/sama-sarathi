import { useState } from "react";
import { useApp } from "../app-context";
import { AUDIO_CHECK_PHRASE } from "../config";
import { useFT } from "./facilitator-strings";

type MicState = "idle" | "recording" | "heard" | "nothing" | "error";

interface AudioCheckProps {
  /** Called when the facilitator confirms they heard the test phrase. */
  onSpeakerHeard: () => void;
  onDone: () => void;
}

/** The 2-minute speaker and microphone check of the set-up flow. Neither part blocks finishing. */
export function AudioCheck({ onSpeakerHeard, onDone }: AudioCheckProps) {
  const app = useApp();
  const translate = useFT();
  const { speechInput } = app.runtime;
  const [heard, setHeard] = useState<boolean | null>(null);
  const [micState, setMicState] = useState<MicState>("idle");
  const [transcript, setTranscript] = useState("");

  const playPhrase = () => {
    setHeard(null);
    app.speaker.speak(AUDIO_CHECK_PHRASE, app.lang, 1);
  };

  const answerHeard = (didHear: boolean) => {
    setHeard(didHear);
    if (didHear) onSpeakerHeard();
  };

  const startRecording = async () => {
    if (!speechInput) return;
    try {
      await speechInput.startListening(app.lang);
      setMicState("recording");
    } catch {
      setMicState("error");
    }
  };

  const stopRecording = async () => {
    if (!speechInput) return;
    try {
      const result = await speechInput.stopListening();
      setTranscript(result?.text ?? "");
      setMicState(result && result.text.trim() !== "" ? "heard" : "nothing");
    } catch {
      setMicState("error");
    }
  };

  return (
    <section className="screen narrow stack" data-testid="screen-audio-check">
      <h1>{translate("audioTitle")}</h1>

      <div className="panel stack">
        <h2>{translate("audioSpeakerStep")}</h2>
        <button type="button" className="btn big" data-testid="audio-play" onClick={playPhrase}>
          {translate("audioPlay")}
        </button>
        <p className="lead">{translate("audioHeard")}</p>
        <div className="row">
          <button type="button" className={`btn choice${heard === true ? " active" : ""}`} data-testid="audio-heard-yes" onClick={() => answerHeard(true)}>
            {translate("audioHeardYes")}
          </button>
          <button type="button" className={`btn choice${heard === false ? " active" : ""}`} data-testid="audio-heard-no" onClick={() => answerHeard(false)}>
            {translate("audioHeardNo")}
          </button>
        </div>
        {heard === false && (
          <p className="notice" data-testid="audio-no-sound">
            {translate("audioNoSound")}
          </p>
        )}
      </div>

      <div className="panel stack">
        <h2>{translate("audioMicStep")}</h2>
        {speechInput?.available ? (
          <>
            <p>{translate("audioMicHint", { phrase: AUDIO_CHECK_PHRASE })}</p>
            <div className="row">
              {micState === "recording" ? (
                <button type="button" className="btn danger big" data-testid="audio-stop" onClick={() => void stopRecording()}>
                  {translate("audioStop")}
                </button>
              ) : (
                <button type="button" className="btn big" data-testid="audio-record" onClick={() => void startRecording()}>
                  {translate("audioRecord")}
                </button>
              )}
            </div>
            {micState === "heard" && <p data-testid="audio-transcript">{translate("audioHeardYou", { text: transcript })}</p>}
            {micState === "nothing" && <p className="notice">{translate("audioHeardNothing")}</p>}
            {micState === "error" && <p className="error">{translate("audioMicError")}</p>}
          </>
        ) : (
          <p className="notice" data-testid="audio-mic-skipped">
            {translate("audioMicSkipped")}
          </p>
        )}
      </div>

      <button type="button" className="btn primary big" data-testid="audio-finish" onClick={onDone}>
        {translate("finish")}
      </button>
    </section>
  );
}
