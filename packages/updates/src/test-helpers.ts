import type { PackManifest, PackStore, TrustedKey } from "@saarthi/core";
import type { UpdateTarget } from "./manager";
import { bytesToBase64, sha256Hex } from "./crypto";
import { MemorySource } from "./memory";

const encoder = new TextEncoder();

export interface TestKey { keyId: string; privateKey: CryptoKey; trusted: TrustedKey }

export async function makeKey(keyId: string): Promise<TestKey> {
  const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const publicKey = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  return { keyId, privateKey: pair.privateKey, trusted: { keyId, publicKey } };
}

export interface BuildOpts {
  key: TestKey;
  kind?: "content" | "app";
  version: string;
  minAppVersion?: string;
  files?: Record<string, string>;
  packRef?: string;
  /** Mutate the manifest object before signing. */
  tweak?: (manifest: Record<string, unknown>) => void;
}

/** Builds a signed pack into `source`; returns its ref. */
export async function addPack(source: MemorySource, options: BuildOpts): Promise<string> {
  const kind = options.kind ?? "content";
  const files = options.files ?? (kind === "app" ? { "setup.exe": "installer-bytes" } : { "a.json": '{"a":1}', "dir/b.json": '{"b":2}' });
  const entries = await Promise.all(
    Object.entries(files).map(async ([path, text]) => ({ path, sha256: await sha256Hex(encoder.encode(text)), size: encoder.encode(text).length })),
  );
  const manifest: Record<string, unknown> = {
    format: 1, kind, id: kind === "app" ? "saarthi-app" : "saarthi-content", version: options.version,
    minAppVersion: options.minAppVersion ?? "0.1.0", keyId: options.key.keyId, createdAt: "2026-01-01T00:00:00Z", files: entries,
  };
  if (kind === "app") manifest.installer = Object.keys(files)[0];
  options.tweak?.(manifest);
  const bytes = encoder.encode(JSON.stringify(manifest));
  const signature = new Uint8Array(await crypto.subtle.sign("Ed25519", options.key.privateKey, bytes));
  const packRef = options.packRef ?? `${manifest.id as string}-${options.version}`;
  const packFiles = new Map<string, Uint8Array>([["manifest.json", bytes], ["manifest.sig", encoder.encode(bytesToBase64(signature))]]);
  for (const [path, content] of Object.entries(files)) packFiles.set(`files/${path}`, encoder.encode(content));
  source.packs.set(packRef, packFiles);
  return packRef;
}

export type { PackManifest };

export const CONTENT_PACK_ID = "saarthi-content";
export const APP_PACK_ID = "saarthi-app";

/** The usual targets: lessons and app into one store. */
export function standardTargets(store: PackStore, appPackId: string = APP_PACK_ID): UpdateTarget[] {
  return [
    { packId: CONTENT_PACK_ID, kind: "content", store },
    { packId: appPackId, kind: "app", store },
  ];
}
