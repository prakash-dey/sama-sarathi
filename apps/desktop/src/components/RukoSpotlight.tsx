import { useLayoutEffect, useState, type RefObject } from "react";
import { RUKO_CAPTION_HEIGHT_PX, RUKO_RING_PADDING_PX } from "../config";
import { RUKO_TARGET_ATTRIBUTE } from "../lib/shell-apps";
import { useT } from "../ui-strings";
import { Icon } from "./icons";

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

/** Where the caption goes: below the ring when there is room (so it never hides the text above), else above, else inside. */
export function captionPlacement(box: SpotlightBox, containerHeight: number): "above" | "below" | "inside" {
  if (box.height >= containerHeight * 0.9) return "inside";
  if (containerHeight - (box.top + box.height) >= RUKO_CAPTION_HEIGHT_PX) return "below";
  return box.top >= RUKO_CAPTION_HEIGHT_PX ? "above" : "inside";
}

/**
 * Ruko, in context: a pulsing pink ring around the risky element (or the whole practice window) and a
 * short "Ruko" caption. The page stays visible; nothing covers the choices.
 */
export function RukoSpotlight({ containerRef }: { containerRef: RefObject<HTMLElement> }) {
  const translate = useT();
  const [box, setBox] = useState<SpotlightBox | null>(null);
  const [containerHeight, setContainerHeight] = useState(0);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const place = () => {
      setBox(measureSpotlight(container));
      setContainerHeight(container.getBoundingClientRect().height);
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [containerRef]);

  const style = box ? { top: box.top, left: box.left, width: box.width, height: box.height } : undefined;
  const placement = box ? captionPlacement(box, containerHeight) : "inside";
  return (
    <div className={`ruko-spot${box ? "" : " is-measuring"}`} data-testid="ruko-overlay" data-placement={placement} role="alert" style={style}>
      <span className="ruko-caption" data-testid="ruko-caption">
        <Icon name="stopHand" size={1.3} />
        <span>{translate("rukoCaption")}</span>
      </span>
    </div>
  );
}
