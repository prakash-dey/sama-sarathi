import { useEffect, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { RUKO_RING_PADDING_PX } from "../config";
import { RUKO_TARGET_ATTRIBUTE } from "../lib/shell-apps";
import { useT } from "../ui-strings";
import { Icon } from "./icons";

/** Half the widest caption, so a caption aimed near an edge of the strip stays inside it. */
const CAPTION_EDGE_REM = 7.5;

interface SpotlightBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

/**
 * The box to ring, in the coordinates of `container`: the marked element, or the whole container when
 * nothing is marked (or the browser reports no size). Padded and kept inside the container.
 */
export function measureSpotlight(container: HTMLElement): SpotlightBox {
  const bounds = container.getBoundingClientRect();
  // Absolute children are placed from the container's scrolled origin, so scrolling is added back.
  const width = Math.max(bounds.width, container.scrollWidth);
  const height = Math.max(bounds.height, container.scrollHeight);
  const whole: SpotlightBox = { top: 0, left: 0, width, height };
  const target = container.querySelector<HTMLElement>(`[${RUKO_TARGET_ATTRIBUTE}]`);
  if (!target) return whole;
  const found = target.getBoundingClientRect();
  if (found.width === 0 || found.height === 0) return whole;
  const left = Math.max(0, found.left - bounds.left + container.scrollLeft - RUKO_RING_PADDING_PX);
  const top = Math.max(0, found.top - bounds.top + container.scrollTop - RUKO_RING_PADDING_PX);
  const right = Math.min(width, found.right - bounds.left + container.scrollLeft + RUKO_RING_PADDING_PX);
  const bottom = Math.min(height, found.bottom - bounds.top + container.scrollTop + RUKO_RING_PADDING_PX);
  return { top, left, width: right - left, height: bottom - top };
}

/**
 * Ruko, in context: a pulsing pink ring round the risky element (or the whole practice window). The "Ruko"
 * caption is drawn in the strip above the window, outside it, so it never covers anything the learner reads;
 * a small pointer under the caption aims at the ring's horizontal centre.
 */
export function RukoSpotlight({ containerRef, captionHostRef }: { containerRef: RefObject<HTMLElement>; captionHostRef: RefObject<HTMLElement> }) {
  const translate = useT();
  const [box, setBox] = useState<SpotlightBox | null>(null);
  const [pointerX, setPointerX] = useState<number | null>(null);

  // A passive effect, so the parent window and the caption strip have their refs even when mounted together with Ruko.
  useEffect(() => {
    const container = containerRef.current;
    const host = captionHostRef.current;
    if (!container) return;
    const place = () => {
      const found = measureSpotlight(container);
      setBox(found);
      if (host) setPointerX(container.getBoundingClientRect().left - host.getBoundingClientRect().left + found.left + found.width / 2);
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [containerRef, captionHostRef]);

  const style = box ? { top: box.top, left: box.left, width: box.width, height: box.height } : undefined;
  const captionHost = captionHostRef.current;
  return (
    <>
      <div className={`ruko-spot${box ? "" : " is-measuring"}`} data-testid="ruko-overlay" role="alert" style={style} />
      {captionHost &&
        createPortal(
          <span className="ruko-caption" data-testid="ruko-caption" style={pointerX === null ? undefined : { left: `clamp(${CAPTION_EDGE_REM}rem, ${pointerX}px, calc(100% - ${CAPTION_EDGE_REM}rem))` }}>
            <Icon name="stopHand" size={1.3} />
            <span>{translate("rukoCaption")}</span>
          </span>,
          captionHost,
        )}
    </>
  );
}
