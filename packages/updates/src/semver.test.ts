import { describe, expect, test } from "vitest";
import { compareSemver, parseSemver } from "./semver";

describe("semver", () => {
  test("parses strict versions", () => {
    expect(parseSemver("1.2.3")).toEqual({ major: 1, minor: 2, patch: 3 });
    expect(parseSemver("0.0.0")).toEqual({ major: 0, minor: 0, patch: 0 });
  });
  test.each(["1.2", "v1.2.3", "1.2.3-beta", "1.2.3+b", "01.2.3", "1.2.3.4", "", "a.b.c", "1.2.-3", " 1.2.3"])("rejects %j", (text) => {
    expect(parseSemver(text)).toBeNull();
  });
  test("compares numerically, not lexically", () => {
    expect(compareSemver("1.10.0", "1.9.0")).toBe(1);
    expect(compareSemver("1.0.0", "1.0.0")).toBe(0);
    expect(compareSemver("0.9.9", "1.0.0")).toBe(-1);
    expect(compareSemver("1.0.1", "1.0.0")).toBe(1);
  });
  test("throws on invalid", () => {
    expect(() => compareSemver("1.0", "1.0.0")).toThrow();
    expect(() => compareSemver("1.0.0", "x")).toThrow();
  });
});
