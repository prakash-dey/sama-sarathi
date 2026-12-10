import type { PackManifest, TrustedKey } from "@saarthi/core";
import { bytesToBase64, sha256Hex } from "./crypto";
import { MemorySource } from "./memory";

const enc = new TextEncoder();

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
  tweak?: (m: Record<string, unknown>) => void;
}

/** Builds a signed pack into `source`; returns its ref. */
export async function addPack(source: MemorySource, o: BuildOpts): Promise<string> {
  const kind = o.kind ?? "content";
  const files = o.files ?? (kind === "app" ? { "setup.exe": "installer-bytes" } : { "a.json": '{"a":1}', "dir/b.json": '{"b":2}' });
  const entries = await Promise.all(
    Object.entries(files).map(async ([path, text]) => ({ path, sha256: await sha256Hex(enc.encode(text)), size: enc.encode(text).length })),
  );
  const manifest: Record<string, unknown> = {
    format: 1, kind, id: kind === "app" ? "saarthi-app" : "saarthi-content", version: o.version,
    minAppVersion: o.minAppVersion ?? "0.1.0", keyId: o.key.keyId, createdAt: "2026-01-01T00:00:00Z", files: entries,
  };
  if (kind === "app") manifest.installer = Object.keys(files)[0];
  o.tweak?.(manifest);
  const bytes = enc.encode(JSON.stringify(manifest));
  const sig = new Uint8Array(await crypto.subtle.sign("Ed25519", o.key.privateKey, bytes));
  const ref = o.packRef ?? `${manifest.id as string}-${o.version}`;
  const m = new Map<string, Uint8Array>([["manifest.json", bytes], ["manifest.sig", enc.encode(bytesToBase64(sig))]]);
  for (const [p, t] of Object.entries(files)) m.set(`files/${p}`, enc.encode(t));
  source.packs.set(ref, m);
  return ref;
}

export type { PackManifest };
