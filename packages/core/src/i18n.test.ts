import { describe, expect, test } from "vitest";
import { fill, localize } from "./i18n";

describe("localize", () => {
  test("picks the requested language", () => {
    expect(localize({ en: "Hello", hi: "नमस्ते" }, "hi")).toBe("नमस्ते");
    expect(localize({ en: "Hello", hi: "नमस्ते" }, "en")).toBe("Hello");
  });
  test("falls back to en when hi is empty", () => {
    expect(localize({ en: "Hello", hi: "" }, "hi")).toBe("Hello");
    expect(localize({ en: "Hello", hi: "  " }, "hi")).toBe("Hello");
  });
});

describe("fill", () => {
  test("replaces known placeholders", () => {
    expect(fill("Folder ${name} in ${where}", { name: "Photos", where: "Documents" })).toBe(
      "Folder Photos in Documents",
    );
  });
  test("leaves unknown placeholders intact", () => {
    expect(fill("Hi ${a} ${b}", { a: "x" })).toBe("Hi x ${b}");
  });
  test("replaces repeated placeholders and handles no placeholders", () => {
    expect(fill("${a}${a}", { a: "1" })).toBe("11");
    expect(fill("plain", {})).toBe("plain");
  });
  test("does not treat inherited object keys as vars", () => {
    expect(fill("${toString}", {})).toBe("${toString}");
  });
});
