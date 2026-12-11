import type { ScreenRect } from "@saarthi/core";
import { POINTER_PADDING_PX } from "../config";

/** The pulsing ring around a target, used by the practice desktop and by the real-desktop overlay window. */
export function PointerRing({ rect }: { rect: ScreenRect }) {
  return (
    <div
      className="pointer"
      data-testid="pointer"
      aria-hidden="true"
      style={{
        left: rect.x - POINTER_PADDING_PX,
        top: rect.y - POINTER_PADDING_PX,
        width: rect.width + POINTER_PADDING_PX * 2,
        height: rect.height + POINTER_PADDING_PX * 2,
      }}
    />
  );
}
