import { describe, expect, it } from "vitest";
import { fill, t } from "./i18n";

describe("t", () => {
  it("picks the requested language", () => {
    expect(t({ en: "Hello", hi: "नमस्ते" }, "hi")).toBe("नमस्ते");
    expect(t({ en: "Hello", hi: "नमस्ते" }, "en")).toBe("Hello");
  });
  it("falls back to en when hi is empty", () => {
    expect(t({ en: "Hello", hi: "" }, "hi")).toBe("Hello");
    expect(t({ en: "Hello", hi: "  " }, "hi")).toBe("Hello");
  });
});

describe("fill", () => {
  it("replaces known placeholders", () => {
    expect(fill("Folder ${name} in ${where}", { name: "Photos", where: "Documents" })).toBe(
      "Folder Photos in Documents",
    );
  });
  it("leaves unknown placeholders intact", () => {
    expect(fill("Hi ${a} ${b}", { a: "x" })).toBe("Hi x ${b}");
  });
  it("replaces repeated placeholders and handles no placeholders", () => {
    expect(fill("${a}${a}", { a: "1" })).toBe("11");
    expect(fill("plain", {})).toBe("plain");
  });
  it("does not treat inherited object keys as vars", () => {
    expect(fill("${toString}", {})).toBe("${toString}");
  });
});
