import { RUKO_BEEP_HZ, RUKO_BEEP_SECONDS, RUKO_BEEP_VOLUME } from "../config";

/** A short, gentle "pay attention" beep for the Ruko effect (WebAudio, no files, no network). */
export function playBeep(): void {
  try {
    const AudioContextClass: typeof AudioContext | undefined =
      typeof window === "undefined" ? undefined : (window.AudioContext ?? undefined);
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = RUKO_BEEP_HZ;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(RUKO_BEEP_VOLUME, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + RUKO_BEEP_SECONDS);
    osc.onended = () => {
      void ctx.close();
    };
  } catch {
    /* audio is optional */
  }
}
