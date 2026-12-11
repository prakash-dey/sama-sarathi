import type { PackManifest, TrustedKey } from "@saarthi/core";
import { MemorySource, bytesToBase64, sha256Hex } from "@saarthi/updates";

const encoder = new TextEncoder();

/** Test helper: builds a content pack signed by a fresh key and returns that key as trusted. */
export async function signedContentPack(source: MemorySource, packRef: string, version: string, fileText = '{"a":1}', packId = "saarthi-content"): Promise<TrustedKey> {
  const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const publicKey = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const keyId = (await sha256Hex(publicKey)).slice(0, 16);
  const fileBytes = encoder.encode(fileText);
  const manifest: PackManifest = {
    format: 1, kind: "content", id: packId, version, minAppVersion: "0.1.0", keyId, createdAt: "2026-01-01T00:00:00Z",
    files: [{ path: "scenarios/a.json", sha256: await sha256Hex(fileBytes), size: fileBytes.length }],
  };
  const manifestBytes = encoder.encode(JSON.stringify(manifest));
  const signature = new Uint8Array(await crypto.subtle.sign("Ed25519", pair.privateKey, manifestBytes));
  source.packs.set(packRef, new Map([["manifest.json", manifestBytes], ["manifest.sig", encoder.encode(bytesToBase64(signature))], ["files/scenarios/a.json", fileBytes]]));
  return { keyId, publicKey };
}
