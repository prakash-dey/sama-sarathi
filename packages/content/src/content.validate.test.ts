// Content gate: loads every JSON file in ../scenarios and ../tasks and fails with the FULL
// problem list per file. Run via `pnpm validate:content`.
// (A plain `node --experimental-strip-types` CLI cannot work: it cannot resolve @saarthi/core's
// extensionless .ts imports, and we must not add a TS runner dependency.)
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { loadGuideLexicon, loadMatcherLexicon, loadScenario, loadTask } from "./validate.ts";

const root = fileURLToPath(new URL("..", import.meta.url));

function files(directory: string): string[] {
  return readdirSync(join(root, directory)).filter((file) => file.endsWith(".json")).sort();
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

describe("lexicon", () => {
  const read = (file: string): unknown => JSON.parse(readFileSync(join(root, "lexicon", file), "utf8"));
  test("lexicon/guide.json", () => {
    loadGuideLexicon(read("guide.json"));
  });
  test("lexicon/matcher.json", () => {
    loadMatcherLexicon(read("matcher.json"));
  });
});
