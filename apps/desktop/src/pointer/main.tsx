import type { ScreenRect } from "@saarthi/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { PointerRing } from "../components/PointerRing";
import { EVENTS } from "../native/bridge-names";
import "../pointer-ring.css";
import "./pointer.css";

/** Entry of the transparent overlay window: draws the ring wherever the shell says (logical px of this window). */
function PointerOverlay() {
  const [rect, setRect] = useState<ScreenRect | null>(null);
  useEffect(() => {
    let stopListening: (() => void) | null = null;
    let disposed = false;
    void listen<ScreenRect>(EVENTS.pointerTarget, (message) => setRect(message.payload)).then((unlisten) => {
      if (disposed) unlisten();
      else stopListening = unlisten;
    });
    return () => {
      disposed = true;
      stopListening?.();
    };
  }, []);
  return rect ? <PointerRing rect={rect} /> : null;
}

const container = document.getElementById("root");
if (!container) throw new Error("#root is missing");
createRoot(container).render(<PointerOverlay />);
