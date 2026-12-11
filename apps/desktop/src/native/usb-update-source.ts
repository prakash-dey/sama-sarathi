import type { UpdateSource, UpdateSourceKind } from "@saarthi/core";
import { invoke } from "@tauri-apps/api/core";
import { COMMANDS } from "./bridge-names";

/** Packs on any removable drive; the shell hides drive paths behind opaque refs. */
export class UsbUpdateSource implements UpdateSource {
  readonly kind: UpdateSourceKind = "usb";

  constructor(readonly label: string) {}

  listPacks(): Promise<string[]> {
    return invoke<string[]>(COMMANDS.usbListPacks);
  }

  async readFile(packRef: string, relPath: string): Promise<Uint8Array> {
    const bytes = await invoke<ArrayBuffer>(COMMANDS.usbReadFile, { packRef, relativePath: relPath });
    return new Uint8Array(bytes);
  }
}
