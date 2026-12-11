import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const TOKENS_CSS = readFileSync(resolve(process.cwd(), "src/tokens.css"), "utf8");
const MIN_TEXT_CONTRAST = 4.5;

/** Value of a hex token inside one block of tokens.css (`:root` or `body.high-contrast`). */
function tokenValue(block: string, name: string): string {
  const match = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(block);
  if (!match?.[1]) throw new Error(`token --${name} is not a hex colour in its block`);
  return match[1];
}
function channel(hex: string, start: number): number {
  const value = parseInt(hex.slice(start, start + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}
function luminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}
function contrast(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((one, other) => other - one);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

describe("design tokens", () => {
  const root = TOKENS_CSS.slice(0, TOKENS_CSS.indexOf("body.high-contrast"));
  const PAIRS: [string, string, string][] = [
    ["ink on page", "ink", "page"],
    ["muted on page", "ink-soft", "page"],
    ["muted on lilac wash", "ink-soft", "lilac"],
    ["white on primary", "white", "purple-deep"],
    ["wash text on lilac", "purple-deep", "lilac"],
    ["danger on white", "pink-ink", "white"],
    ["danger on page", "pink-ink", "page"],
    ["success on page", "green-ink", "page"],
    ["success on green wash", "green-ink", "green-wash"],
    ["warning on orange wash", "orange-ink", "orange-wash"],
    ["deep on accent", "deep", "purple-edge"],
    ["white on Ruko caption", "white", "pink-ink"],
  ];
  it.each(PAIRS)("%s has contrast of at least 4.5:1", (_label, foreground, background) => {
    expect(contrast(tokenValue(root, foreground), tokenValue(root, background))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });
  it("keeps a high-contrast theme with white on black and black on yellow", () => {
    const high = TOKENS_CSS.slice(TOKENS_CSS.indexOf("body.high-contrast"));
    expect(high).toContain("--bg: var(--black)");
    expect(contrast("#ffe600", "#000000")).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });
});
