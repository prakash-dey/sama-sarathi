import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MASCOT_MOODS } from "../lib/mascot-mood";
import { MOOD_MOUTHS } from "../lib/mascot-shapes";
import { Mascot } from "./Mascot";

describe("Mascot", () => {
  it("shows each of the seven moods through data-mood", () => {
    for (const mood of MASCOT_MOODS) {
      const { unmount } = render(<Mascot mood={mood} />);
      expect(screen.getByTestId("mascot").getAttribute("data-mood")).toBe(mood);
      expect(MOOD_MOUTHS[mood]).toBeTruthy();
      unmount();
    }
  });
});
