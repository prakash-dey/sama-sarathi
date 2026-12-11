import { describe, expect, it, vi } from "vitest";
import { CONTENT_PACK_PATHS } from "../config";
import { BUNDLED_CONTENT } from "../content-bundle";
import { buildContentBundle, loadContentBundle } from "./content-source";
import type { ActiveContentFiles, ContentFeed } from "./ports";

const [firstScenario] = BUNDLED_CONTENT.scenarios;
const [firstTask] = BUNDLED_CONTENT.tasks;
if (!firstScenario || !firstTask) throw new Error("bundled content is expected to have scenarios and tasks");

function packFiles(overrides: Record<string, string> = {}): ActiveContentFiles {
  return {
    version: "1.2.0",
    files: {
      [`${CONTENT_PACK_PATHS.scenarios}${firstScenario?.id}.json`]: JSON.stringify({ ...firstScenario, durationMin: 5 }),
      [`${CONTENT_PACK_PATHS.tasks}${firstTask?.id}.json`]: JSON.stringify(firstTask),
      ...overrides,
    },
  };
}

const feedOf = (active: ActiveContentFiles | null | Error): ContentFeed => ({
  readActive: async () => {
    if (active instanceof Error) throw active;
    return active;
  },
});

describe("buildContentBundle", () => {
  it("uses the pack's scenarios and tasks and falls back for what the pack does not carry", () => {
    const bundle = buildContentBundle(packFiles(), BUNDLED_CONTENT);
    expect(bundle.version).toBe("1.2.0");
    expect(bundle.scenarios.map((scenario) => scenario.id)).toEqual([firstScenario?.id]);
    expect(bundle.scenarios[0]?.durationMin).toBe(5);
    expect(bundle.tasks).toHaveLength(1);
    expect(bundle.guideLexicon).toBe(BUNDLED_CONTENT.guideLexicon);
    expect(bundle.matcherLexicon).toBe(BUNDLED_CONTENT.matcherLexicon);
    expect(bundle.hinglishSpeechLexicon).toBe(BUNDLED_CONTENT.hinglishSpeechLexicon);
  });

  it("reads the Hinglish speech lexicon from the pack when present", () => {
    const lexicon = { words: { ruko: "रुको" }, keepAsEnglish: ["OTP"] };
    const bundle = buildContentBundle(packFiles({ [CONTENT_PACK_PATHS.hinglishSpeechLexicon]: JSON.stringify(lexicon) }), BUNDLED_CONTENT);
    expect(bundle.hinglishSpeechLexicon).toEqual(lexicon);
  });

  it("reads lexicons from the pack when present", () => {
    const guide = { ...BUNDLED_CONTENT.guideLexicon, offTrackCreated: { en: "Pack text ${name}", hi: "पैक ${name}", hinglish: "Pack ka text ${name}" } };
    const bundle = buildContentBundle(packFiles({ [CONTENT_PACK_PATHS.guideLexicon]: JSON.stringify(guide) }), BUNDLED_CONTENT);
    expect(bundle.guideLexicon.offTrackCreated.en).toBe("Pack text ${name}");
  });

  it("throws on an invalid scenario, invalid JSON or an invalid lexicon", () => {
    const broken = { ...firstScenario, start: "no-such-node" };
    expect(() => buildContentBundle(packFiles({ [`${CONTENT_PACK_PATHS.scenarios}${firstScenario?.id}.json`]: JSON.stringify(broken) }), BUNDLED_CONTENT)).toThrow();
    expect(() => buildContentBundle(packFiles({ [`${CONTENT_PACK_PATHS.tasks}x.json`]: "{not json" }), BUNDLED_CONTENT)).toThrow();
    expect(() => buildContentBundle(packFiles({ [CONTENT_PACK_PATHS.matcherLexicon]: "{}" }), BUNDLED_CONTENT)).toThrow();
  });
});

describe("loadContentBundle", () => {
  it("returns the built-in content when no pack is installed", async () => {
    expect(await loadContentBundle(feedOf(null))).toEqual({ bundle: BUNDLED_CONTENT, packRejected: false });
  });

  it("returns the pack's content when it is valid", async () => {
    const loaded = await loadContentBundle(feedOf(packFiles()));
    expect(loaded.packRejected).toBe(false);
    expect(loaded.bundle.version).toBe("1.2.0");
  });

  it("falls back to the built-in content and flags the pack on any validation or read error", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const invalid = packFiles({ [`${CONTENT_PACK_PATHS.tasks}bad.json`]: JSON.stringify({ id: "bad" }) });
    expect(await loadContentBundle(feedOf(invalid))).toEqual({ bundle: BUNDLED_CONTENT, packRejected: true });
    expect(await loadContentBundle(feedOf(new Error("content pack is too large")))).toEqual({ bundle: BUNDLED_CONTENT, packRejected: true });
    warn.mockRestore();
  });
});
