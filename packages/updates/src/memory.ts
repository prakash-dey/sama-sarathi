import type { InstalledVersions, PackManifest, PackStore, UpdateSource, UpdateSourceKind } from "@saarthi/core";

/** In-memory PackStore for tests and the browser dev build. */
export class MemoryPackStore implements PackStore {
  installed: InstalledVersions;
  /** Active content files (relPath -> bytes). */
  contentFiles = new Map<string, Uint8Array>();
  previousFiles: Map<string, Uint8Array> | undefined;
  staging: { manifest: PackManifest; files: Map<string, Uint8Array> } | null = null;
  scheduledApps: PackManifest[] = [];
  stagedApps = new Map<string, Map<string, Uint8Array>>();
  discardCount = 0;

  constructor(initial: Partial<InstalledVersions> = {}) {
    this.installed = { app: "0.1.0", content: "0.0.0", ...initial };
  }

  async versions(): Promise<InstalledVersions> {
    return { ...this.installed };
  }

  async beginStaging(manifest: PackManifest): Promise<void> {
    this.staging = { manifest, files: new Map() };
  }

  async writeStaged(relPath: string, bytes: Uint8Array): Promise<void> {
    if (!this.staging) throw new Error("no staging in progress");
    this.staging.files.set(relPath, bytes);
  }

  async commitContent(): Promise<void> {
    if (!this.staging) throw new Error("no staging in progress");
    this.previousFiles = this.contentFiles;
    this.contentFiles = this.staging.files;
    this.installed = { ...this.installed, previousContent: this.installed.content, content: this.staging.manifest.version };
    this.staging = null;
  }

  async discardStaging(): Promise<void> {
    this.staging = null;
    this.discardCount++;
  }

  async rollbackContent(): Promise<void> {
    if (!this.installed.previousContent || !this.previousFiles) throw new Error("nothing to roll back to");
    this.contentFiles = this.previousFiles;
    this.previousFiles = undefined;
    this.installed = { app: this.installed.app, content: this.installed.previousContent };
  }

  async scheduleAppInstall(manifest: PackManifest): Promise<void> {
    this.scheduledApps.push(manifest);
    this.stagedApps.set(manifest.version, this.staging?.files ?? new Map());
    this.staging = null;
  }
}

/** In-memory UpdateSource. relPath is "manifest.json", "manifest.sig" or "files/<path>". */
export class MemorySource implements UpdateSource {
  readonly packs = new Map<string, Map<string, Uint8Array>>();
  listCalls = 0;
  readCalls = 0;

  constructor(
    readonly kind: UpdateSourceKind = "usb",
    readonly label: string = "memory",
  ) {}

  async listPacks(): Promise<string[]> {
    this.listCalls++;
    return [...this.packs.keys()];
  }

  async readFile(packRef: string, relPath: string): Promise<Uint8Array> {
    this.readCalls++;
    const bytes = this.packs.get(packRef)?.get(relPath);
    if (!bytes) throw new Error(`not found: ${packRef}/${relPath}`);
    return bytes;
  }
}
