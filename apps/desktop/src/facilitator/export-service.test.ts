import type { LearnerProfile } from "@saarthi/core";
import { describe, expect, it } from "vitest";
import type { ExportSink } from "../native/ports";
import { exportFileName, runExport } from "./export-service";

const NOW = new Date("2026-12-11T09:30:00Z");

function recordingSink(drive: boolean): { sink: ExportSink; saved: { fileName: string; json: string }[] } {
  const saved: { fileName: string; json: string }[] = [];
  const sink: ExportSink = {
    async save(fileName, json) {
      if (!drive) return null;
      saved.push({ fileName, json });
      return { kind: "usb", driveIndex: 0 };
    },
  };
  return { sink, saved };
}

function learner(overrides: Partial<LearnerProfile>): LearnerProfile {
  return {
    id: "a",
    name: "Asha",
    avatar: "cat",
    prefs: { lang: "hi", voiceRate: 1, textScale: 1, audio: true, highContrast: false },
    createdAt: "2026-03-15T00:00:00Z",
    code: "L-AAAA",
    allowFacilitatorDetail: false,
    ...overrides,
  };
}

describe("exportFileName", () => {
  it("builds <centre>-<date>.json with no separators or odd characters", () => {
    expect(exportFileName("Pune Centre #1", NOW)).toBe("pune-centre-1-2026-12-11.json");
    expect(exportFileName("../../etc/passwd", NOW)).toBe("etc-passwd-2026-12-11.json");
    expect(exportFileName("पुणे", NOW)).toBe("centre-2026-12-11.json");
    expect(exportFileName("Pune", NOW, "-names")).toBe("pune-2026-12-11-names.json");
  });
});

describe("runExport", () => {
  const consented = learner({ consent: { guardianConsentRecorded: true, recordedAt: "2026-03-16" } });
  const other = learner({ id: "b", name: "Bela", code: "L-BBBB" });
  const base = { centre: { centreName: "Pune" }, profiles: [consented, other], memoryByLearner: {}, versions: { app: "0.1.0", content: "1.0.0" }, now: NOW };

  it("writes only the progress file by default, without names", async () => {
    const { sink, saved } = recordingSink(true);
    const outcome = await runExport({ ...base, sink, includeNames: false });
    expect(outcome).toEqual({ status: "saved", destination: { kind: "usb", driveIndex: 0 }, fileNames: ["pune-2026-12-11.json"] });
    expect(saved).toHaveLength(1);
    expect(saved[0]?.json).not.toContain("Asha");
  });

  it("adds a separate names file with consented learners only when asked", async () => {
    const { sink, saved } = recordingSink(true);
    await runExport({ ...base, sink, includeNames: true });
    expect(saved.map((file) => file.fileName)).toEqual(["pune-2026-12-11.json", "pune-2026-12-11-names.json"]);
    expect(saved[0]?.json).not.toContain("Asha");
    expect(saved[1]?.json).toContain("Asha");
    expect(saved[1]?.json).not.toContain("Bela");
  });

  it("reports a missing USB drive", async () => {
    const { sink } = recordingSink(false);
    expect(await runExport({ ...base, sink, includeNames: false })).toEqual({ status: "no-usb" });
  });
});
