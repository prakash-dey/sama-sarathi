import { describe, expect, test } from "vitest";
import type { TaskDef } from "../types";
import { testMatcherLexicon } from "../test-fixtures";
import { matchTask, normalise } from "./matcher";

const makeTask = (id: string, en: string[], hi: string[], hinglish?: string[]): TaskDef => ({
  id,
  category: "files",
  title: { en: id, hi: id },
  aliases: hinglish ? { en, hi, hinglish } : { en, hi },
  done: { en: "", hi: "" },
  steps: [],
  supportedOs: ["windows11"],
});

const tasks: TaskDef[] = [
  makeTask("files.create-folder", ["create a folder", "make a folder", "new folder"], ["फ़ोल्डर बनाओ", "folder banao", "नया फ़ोल्डर बनाएं"]),
  makeTask("files.rename", ["rename a file", "change file name"], ["फ़ाइल का नाम बदलो", "file ka naam badlo"]),
  makeTask("internet.search", ["search the internet"], ["इंटरनेट पर खोजें"]),
];

describe("normalise", () => {
  test("lowercases, strips punctuation, collapses spaces, keeps Devanagari", () => {
    expect(normalise("  How do I -- make a Folder?!  ")).toBe("how do i make a folder");
    expect(normalise("फ़ोल्डर कैसे बनाएं?")).toBe("फोल्डर कैसे बनाएं");
  });
});

describe("matchTask", () => {
  test("English phrase", () => {
    const matches = matchTask("how do I make a folder", tasks, "en", testMatcherLexicon);
    expect(matches[0]).toEqual({ taskId: "files.create-folder", score: 0.9 });
  });
  test("Hinglish", () => {
    const matches = matchTask("folder kaise banaye", tasks, "hi", testMatcherLexicon);
    expect(matches[0]?.taskId).toBe("files.create-folder");
    expect(matches[0]?.score).toBeGreaterThanOrEqual(0.5);
  });
  test("a Hinglish learner prefers hinglish aliases, then hi, then en, on ties", () => {
    const phrase = "folder banao";
    const inEn = makeTask("a.en", [phrase], []);
    const inHi = makeTask("b.hi", [], [phrase]);
    const inHinglish = makeTask("c.hinglish", [], [], [phrase]);
    expect(matchTask(phrase, [inEn, inHi, inHinglish], "hinglish", testMatcherLexicon)[0]?.taskId).toBe("c.hinglish");
    expect(matchTask(phrase, [inEn, inHi], "hinglish", testMatcherLexicon)[0]?.taskId).toBe("b.hi");
    expect(matchTask(phrase, [inHi, inEn], "en", testMatcherLexicon)[0]?.taskId).toBe("a.en");
  });
  test("hinglish aliases match for every learner language", () => {
    const task = makeTask("d.task", ["x"], ["y"], ["folder banao"]);
    for (const lang of ["en", "hi", "hinglish"] as const) expect(matchTask("folder banao", [task], lang, testMatcherLexicon)[0]?.taskId).toBe("d.task");
  });
  test("Hindi with nukta variants", () => {
    const matches = matchTask("फ़ोल्डर कैसे बनाएं", tasks, "hi", testMatcherLexicon);
    expect(matches[0]?.taskId).toBe("files.create-folder");
    expect(matchTask("फोल्डर कैसे बनाएं", tasks, "hi", testMatcherLexicon)[0]?.taskId).toBe("files.create-folder");
  });
  test("exact match scores 1", () => {
    expect(matchTask("Rename a file!", tasks, "en", testMatcherLexicon)[0]).toEqual({ taskId: "files.rename", score: 1 });
  });
  test("rename via aliases, and \"change\" alone does not route to rename", () => {
    expect(matchTask("change volume", tasks, "en", testMatcherLexicon)).toEqual([]);
    expect(matchTask("file ka naam badlo", tasks, "hi", testMatcherLexicon)[0]?.taskId).toBe("files.rename");
  });
  test("unrelated text returns []", () => {
    expect(matchTask("what is the weather today", tasks, "en", testMatcherLexicon)).toEqual([]);
    expect(matchTask("", tasks, "en", testMatcherLexicon)).toEqual([]);
    expect(matchTask("folder", tasks, "en", testMatcherLexicon)).toEqual([]);
  });
  test("sorted desc and max 3", () => {
    const many = [1, 2, 3, 4].map((index) => makeTask(`x${index}`, ["make a folder"], []));
    const matches = matchTask("make a folder", many, "en", testMatcherLexicon);
    expect(matches).toHaveLength(3);
  });
});
