import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { MascotMood } from "./mascot-mood";

interface MascotStateApi {
  /** The mood the current screen asks for (null: no opinion). */
  screenMood: MascotMood | null;
  setScreenMood(mood: MascotMood | null): void;
  /** True while the learner holds the talk button. */
  listening: boolean;
  setListening(listening: boolean): void;
}

const NO_OP = () => undefined;
const MascotStateContext = createContext<MascotStateApi>({ screenMood: null, setScreenMood: NO_OP, listening: false, setListening: NO_OP });

/** Holds the mood signals that live outside the speech state, so any screen can steer the mascot. */
export function MascotStateProvider({ children }: { children: ReactNode }) {
  const [screenMood, setScreenMood] = useState<MascotMood | null>(null);
  const [listening, setListening] = useState(false);
  const api = useMemo(() => ({ screenMood, setScreenMood, listening, setListening }), [screenMood, listening]);
  return <MascotStateContext.Provider value={api}>{children}</MascotStateContext.Provider>;
}

export function useMascotState(): MascotStateApi {
  return useContext(MascotStateContext);
}

/** A screen calls this with the mood it wants; it is released when the screen goes away. */
export function useScreenMood(mood: MascotMood | null): void {
  const { setScreenMood } = useMascotState();
  useEffect(() => {
    setScreenMood(mood);
    return () => setScreenMood(null);
  }, [mood, setScreenMood]);
}
