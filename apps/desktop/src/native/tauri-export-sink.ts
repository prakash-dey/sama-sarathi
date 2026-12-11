import { invoke } from "@tauri-apps/api/core";
import { COMMANDS } from "./bridge-names";
import type { ExportDestination, ExportSink } from "./ports";

/** Writes exports to the first USB drive through the shell. */
export class TauriExportSink implements ExportSink {
  async save(fileName: string, json: string): Promise<ExportDestination | null> {
    const driveIndex = await invoke<number | null>(COMMANDS.exportWriteUsb, { fileName, json });
    return driveIndex === null ? null : { kind: "usb", driveIndex };
  }
}
