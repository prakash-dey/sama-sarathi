import { buildAnonymisedExport, buildNamesFile, type CentreSettings, type ExportVersions, type LearnerProfile, type MemoryRecord } from "@saarthi/core";
import { EXPORT_FILE_EXTENSION, EXPORT_NAMES_SUFFIX, EXPORT_NAME_PART_MAX } from "../config";
import type { ExportDestination, ExportSink } from "../native/ports";

const DATE_LENGTH = 10;
const FALLBACK_CENTRE_PART = "centre";

/** `<centre>-<date>.json`, with the centre name reduced to letters, digits and dashes (never a path). */
export function exportFileName(centreName: string, now: Date, suffix = ""): string {
  const centrePart =
    centreName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, EXPORT_NAME_PART_MAX)
      .replace(/-+$/, "") || FALLBACK_CENTRE_PART;
  return `${centrePart}-${now.toISOString().slice(0, DATE_LENGTH)}${suffix}${EXPORT_FILE_EXTENSION}`;
}

export interface ExportRequest {
  sink: ExportSink;
  centre: Pick<CentreSettings, "centreName">;
  profiles: LearnerProfile[];
  memoryByLearner: Record<string, MemoryRecord[]>;
  versions: ExportVersions;
  now: Date;
  /** Writes a second, separate file with names, for learners whose guardian consent is recorded. */
  includeNames: boolean;
}

export type ExportOutcome = { status: "saved"; destination: ExportDestination; fileNames: string[] } | { status: "no-usb" };

/** Progress export first; the names file (if asked for) goes next to it, never inside it. */
export async function runExport(request: ExportRequest): Promise<ExportOutcome> {
  const progress = buildAnonymisedExport(request.centre, request.profiles, request.memoryByLearner, request.versions, request.now);
  const progressName = exportFileName(request.centre.centreName, request.now);
  const destination = await request.sink.save(progressName, JSON.stringify(progress, null, 2));
  if (destination === null) return { status: "no-usb" };
  const fileNames = [progressName];
  if (request.includeNames) {
    const namesName = exportFileName(request.centre.centreName, request.now, EXPORT_NAMES_SUFFIX);
    const names = buildNamesFile(request.centre, request.profiles, request.now);
    const namesDestination = await request.sink.save(namesName, JSON.stringify(names, null, 2));
    if (namesDestination === null) return { status: "no-usb" };
    fileNames.push(namesName);
  }
  return { status: "saved", destination, fileNames };
}
