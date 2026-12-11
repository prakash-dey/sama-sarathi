import type { ScenarioNode } from "@saarthi/core";
import { useRef } from "react";
import type { ScreenProps } from "./screen-props";

/** A node without `screen` keeps showing the previous screen (docs/SCREENS.md). */
export function useStickyScreen(node: ScenarioNode | null): ScreenProps | undefined {
  const lastScreen = useRef<ScreenProps | undefined>(undefined);
  if (node?.screen) lastScreen.current = node.screen;
  return lastScreen.current;
}
