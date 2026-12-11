// Content gate: loads every JSON file in ../scenarios and ../tasks and fails with the FULL
// problem list per file. Run via `pnpm validate:content`.
// (A plain `node --experimental-strip-types` CLI cannot work: it cannot resolve @saarthi/core's
// extensionless .ts imports, and we must not add a TS runner dependency.)
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { Collector } from "./collector.ts";
import { checkScreen } from "./screens.ts";
import { loadGuideLexicon, loadHinglishSpeechLexicon, loadMatcherLexicon, loadQuiz, loadScenario, loadTask } from "./validate.ts";

const root = fileURLToPath(new URL("..", import.meta.url));

/** Data files in a content directory that are not themselves a scenario or task. */
const SUPPORT_FILES = ["practice-support.json"];

function files(directory: string): string[] {
  return readdirSync(join(root, directory)).filter((file) => file.endsWith(".json") && !SUPPORT_FILES.includes(file)).sort();
}

function run(directory: string, load: (json: unknown) => unknown): void {
  describe(directory, () => {
    for (const file of files(directory)) {
      test(`${directory}/${file}`, () => {
        const json: unknown = JSON.parse(readFileSync(join(root, directory, file), "utf8"));
        load(json); // throws ContentError listing all problems
        const id = typeof json === "object" && json !== null ? (json as { id?: unknown }).id : undefined;
        expect(id, "id must equal the file name").toBe(file.slice(0, -".json".length));
      });
    }
  });
}

run("scenarios", loadScenario);
run("tasks", loadTask);

describe("quiz", () => {
  test("quiz/pre-post.json", () => {
    loadQuiz(JSON.parse(readFileSync(join(root, "quiz", "pre-post.json"), "utf8")));
  });
});

describe("lexicon", () => {
  const read = (file: string): unknown => JSON.parse(readFileSync(join(root, "lexicon", file), "utf8"));
  test("lexicon/guide.json", () => {
    loadGuideLexicon(read("guide.json"));
  });
  test("lexicon/matcher.json", () => {
    loadMatcherLexicon(read("matcher.json"));
  });
});

describe("hinglish speech lexicon", () => {
  const lexicon = loadHinglishSpeechLexicon(JSON.parse(readFileSync(join(root, "lexicon", "hinglish-speech.json"), "utf8")));

  /** Every hinglish string in shipped content, found by walking all scenario, task, quiz and guide JSON. */
  function shippedHinglishTexts(): string[] {
    const texts: string[] = [];
    const visit = (value: unknown): void => {
      if (Array.isArray(value)) value.forEach(visit);
      else if (typeof value === "object" && value !== null) {
        const record = value as Record<string, unknown>;
        if (typeof record["hinglish"] === "string") texts.push(record["hinglish"]);
        Object.values(record).forEach(visit);
      }
    };
    for (const directory of ["scenarios", "tasks", "quiz"]) {
      for (const file of readdirSync(join(root, directory))) visit(JSON.parse(readFileSync(join(root, directory, file), "utf8")));
    }
    visit(JSON.parse(readFileSync(join(root, "lexicon", "guide.json"), "utf8")));
    return texts;
  }

  test("covers every word of every shipped hinglish text", () => {
    const known = new Set([...Object.keys(lexicon.words), ...lexicon.keepAsEnglish.map((word) => word.toLowerCase())]);
    const unknown = new Set<string>();
    for (const text of shippedHinglishTexts()) {
      const words = text.replace(/\$\{[^}]+\}/g, " ").match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
      for (const word of words) if (!/\p{N}/u.test(word) && !known.has(word.toLowerCase())) unknown.add(word.toLowerCase());
    }
    expect([...unknown].sort()).toEqual([]);
  });
  test("has no Devanagari in hinglish text", () => {
    for (const text of shippedHinglishTexts()) expect(text).not.toMatch(/[\u0900-\u097F]/);
  });
  test("every word maps to Devanagari", () => {
    for (const [latin, devanagari] of Object.entries(lexicon.words)) expect(devanagari, latin).toMatch(/^[\u0900-\u097F]+$/);
  });
});

describe("on-screen labels stay in English in Hinglish text", () => {
  const exceptions: string[] = (JSON.parse(readFileSync(join(root, "lexicon", "hinglish-label-exceptions.json"), "utf8")) as { words: string[] }).words;
  // A capitalised word that does not start the text or a sentence: a label, app, folder or example name.
  const LABEL_WORD = /(?<![.!?]\s)(?<!^)\b([A-Z][a-zA-Z]+)\b/g;

  function localizedTexts(): { where: string; english: string; hinglish: string }[] {
    const found: { where: string; english: string; hinglish: string }[] = [];
    const visit = (value: unknown, where: string): void => {
      if (Array.isArray(value)) value.forEach((item, index) => visit(item, `${where}[${index}]`));
      else if (typeof value === "object" && value !== null) {
        const record = value as Record<string, unknown>;
        if (typeof record["en"] === "string" && typeof record["hinglish"] === "string") found.push({ where, english: record["en"], hinglish: record["hinglish"] });
        for (const [key, child] of Object.entries(record)) visit(child, `${where}.${key}`);
      }
    };
    for (const directory of ["scenarios", "tasks", "quiz", "lexicon"]) {
      for (const file of readdirSync(join(root, directory))) {
        if (file === "practice-support.json" || file === "matcher.json" || file.startsWith("hinglish")) continue;
        visit(JSON.parse(readFileSync(join(root, directory, file), "utf8")), `${directory}/${file}`);
      }
    }
    return found;
  }

  test("every capitalised label word of the English text appears verbatim (same case) in the Hinglish text", () => {
    const problems: string[] = [];
    for (const { where, english, hinglish } of localizedTexts()) {
      for (const word of new Set([...english.matchAll(LABEL_WORD)].map((match) => match[1] ?? ""))) {
        if (exceptions.includes(word)) continue;
        if (!new RegExp(`\\b${word}\\b`).test(hinglish)) problems.push(`${where}: "${word}" missing in: ${hinglish}`);
      }
    }
    expect(problems).toEqual([]);
  });
});

describe("rukoTarget on screens", () => {
  const MAIL = { from: "A", fromAddress: "a@b.example", subject: "S", body: "B", link: { text: "Go", href: "http://x.example" } };
  const problemsFor = (app: string, screen: Record<string, unknown>) => {
    const collector = new Collector();
    checkScreen(collector, screen, app, "screen");
    return collector.problems;
  };
  test("accepts targets the screen really has", () => {
    expect(problemsFor("mail", { ...MAIL, rukoTarget: "link" })).toEqual([]);
    expect(problemsFor("mail", { ...MAIL, rukoTarget: "sender" })).toEqual([]);
    expect(problemsFor("file-manager", { location: "E:", items: [{ name: "a.exe", kind: "app" }], rukoTarget: "item:a.exe" })).toEqual([]);
  });
  test("rejects unknown parts, missing things and bad indexes", () => {
    expect(problemsFor("mail", { ...MAIL, rukoTarget: "pinPad" }).join()).toContain("not a valid target");
    expect(problemsFor("mail", { ...MAIL, rukoTarget: "attachment" }).join()).toContain("needs an attachment");
    expect(problemsFor("chat", { contact: "X", messages: [{ from: "contact", text: "hi" }], rukoTarget: "message:3" }).join()).toContain("valid message number");
    expect(problemsFor("file-manager", { location: "E:", items: [{ name: "a", kind: "file" }], rukoTarget: "item:b" }).join()).toContain("item with that exact name");
  });
});

describe("currency is formatted once", () => {
  const UPI = { payee: "Shop", payeeId: "s@upi", requestType: "pay" };
  const problemsFor = (amount: string) => {
    const collector = new Collector();
    checkScreen(collector, { ...UPI, amount }, "upi", "screen");
    return collector.problems.join("\n");
  };

  test("a UPI amount is bare digits; the app adds the rupee sign", () => {
    expect(problemsFor("4,500")).toBe("");
    expect(problemsFor("10.50")).toBe("");
    for (const doubled of ["Rs 4,500", "₹4,500", "Rs.10"]) expect(problemsFor(doubled), doubled).toContain("screen.amount");
  });

  test("no learner text doubles a currency marker, in any language", () => {
    const doubled = /(₹\s*(Rs\.?|रु)|(Rs\.?|रु)\s*₹)/i;
    const offenders: string[] = [];
    const visit = (value: unknown, where: string): void => {
      if (typeof value === "string") {
        if (doubled.test(value)) offenders.push(`${where}: ${value}`);
      } else if (Array.isArray(value)) value.forEach((item, index) => visit(item, `${where}[${index}]`));
      else if (typeof value === "object" && value !== null) for (const [key, inner] of Object.entries(value)) visit(inner, `${where}.${key}`);
    };
    for (const directory of ["scenarios", "tasks", "quiz"]) {
      for (const file of files(directory)) visit(JSON.parse(readFileSync(join(root, directory, file), "utf8")), `${directory}/${file}`);
    }
    expect(offenders).toEqual([]);
  });
});
