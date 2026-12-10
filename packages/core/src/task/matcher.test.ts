import { describe, expect, it } from "vitest";
import type { TaskDef } from "../types";
import { matchTask, normalise } from "./matcher";

const t = (id: string, en: string[], hi: string[]): TaskDef => ({
  id,
  category: "files",
  title: { en: id, hi: id },
  aliases: { en, hi },
  done: { en: "", hi: "" },
  steps: [],
  supportedOs: ["windows11"],
});

const tasks: TaskDef[] = [
  t("files.create-folder", ["create a folder", "make a folder", "new folder"], ["फ़ोल्डर बनाओ", "folder banao", "नया फ़ोल्डर बनाएं"]),
  t("files.rename", ["rename a file", "change file name"], ["फ़ाइल का नाम बदलो", "file ka naam badlo"]),
  t("internet.search", ["search the internet"], ["इंटरनेट पर खोजें"]),
];

describe("normalise", () => {
  it("lowercases, strips punctuation, collapses spaces, keeps Devanagari", () => {
    expect(normalise("  How do I -- make a Folder?!  ")).toBe("how do i make a folder");
    expect(normalise("फ़ोल्डर कैसे बनाएं?")).toBe("फोल्डर कैसे बनाएं");
  });
});

describe("matchTask", () => {
  it("English phrase", () => {
    const r = matchTask("how do I make a folder", tasks, "en");
    expect(r[0]).toEqual({ taskId: "files.create-folder", score: 0.9 });
  });
  it("Hinglish", () => {
    const r = matchTask("folder kaise banaye", tasks, "hi");
    expect(r[0]?.taskId).toBe("files.create-folder");
    expect(r[0]?.score).toBeGreaterThanOrEqual(0.5);
  });
  it("Hindi with nukta variants", () => {
    const r = matchTask("फ़ोल्डर कैसे बनाएं", tasks, "hi");
    expect(r[0]?.taskId).toBe("files.create-folder");
    expect(matchTask("फोल्डर कैसे बनाएं", tasks, "hi")[0]?.taskId).toBe("files.create-folder");
  });
  it("exact match scores 1", () => {
    expect(matchTask("Rename a file!", tasks, "en")[0]).toEqual({ taskId: "files.rename", score: 1 });
  });
  it("rename via aliases, and \"change\" alone does not route to rename", () => {
    expect(matchTask("change volume", tasks, "en")).toEqual([]);
    expect(matchTask("file ka naam badlo", tasks, "hi")[0]?.taskId).toBe("files.rename");
  });
  it("unrelated text returns []", () => {
    expect(matchTask("what is the weather today", tasks, "en")).toEqual([]);
    expect(matchTask("", tasks, "en")).toEqual([]);
    expect(matchTask("folder", tasks, "en")).toEqual([]);
  });
  it("sorted desc and max 3", () => {
    const many = [1, 2, 3, 4].map((i) => t(`x${i}`, ["make a folder"], []));
    const r = matchTask("make a folder", many, "en");
    expect(r).toHaveLength(3);
  });
});
