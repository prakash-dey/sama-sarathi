import { describe, expect, it } from "vitest";
import { LEARNER_CODE_ALPHABET, LEARNER_CODE_LENGTH, LEARNER_CODE_PREFIX } from "../config";
import { generateLearnerCode } from "./learner-code";

describe("generateLearnerCode", () => {
  it("builds L- plus four letters from the unambiguous alphabet", () => {
    const code = generateLearnerCode(new Set());
    expect(code.startsWith(LEARNER_CODE_PREFIX)).toBe(true);
    const suffix = code.slice(LEARNER_CODE_PREFIX.length);
    expect(suffix).toHaveLength(LEARNER_CODE_LENGTH);
    for (const letter of suffix) expect(LEARNER_CODE_ALPHABET).toContain(letter);
    expect(code).not.toMatch(/[01OI]/);
  });

  it("never returns a code that is already taken", () => {
    const sequence = [0, 0, 0, 0, 1, 1, 1, 1];
    let position = 0;
    const randomInt = () => sequence[position++] ?? 2;
    const first = LEARNER_CODE_ALPHABET.charAt(0).repeat(LEARNER_CODE_LENGTH);
    const code = generateLearnerCode(new Set([`${LEARNER_CODE_PREFIX}${first}`]), randomInt);
    expect(code).toBe(`${LEARNER_CODE_PREFIX}${LEARNER_CODE_ALPHABET.charAt(1).repeat(LEARNER_CODE_LENGTH)}`);
  });
});
