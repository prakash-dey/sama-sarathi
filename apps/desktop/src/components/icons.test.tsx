import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ICON_NAMES, Icon } from "./icons";

describe("Icon", () => {
  it("draws every icon with at least one shape", () => {
    for (const name of ICON_NAMES) {
      const { container } = render(<Icon name={name} />);
      expect(container.querySelector("svg")?.children.length, name).toBeGreaterThan(0);
    }
  });
  it("hides a decorative icon from screen readers and names a labelled one", () => {
    const { container } = render(
      <>
        <Icon name="play" />
        <Icon name="eye" label="Watching" />
      </>,
    );
    const [decorative, labelled] = Array.from(container.querySelectorAll("svg"));
    expect(decorative?.getAttribute("aria-hidden")).toBe("true");
    expect(labelled?.getAttribute("role")).toBe("img");
    expect(labelled?.getAttribute("aria-label")).toBe("Watching");
  });
});
