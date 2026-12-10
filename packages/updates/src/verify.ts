import type { PackCheck, TrustedKey, UpdateSource } from "@saarthi/core";
import { base64ToBytes, verifyEd25519 } from "./crypto";
import { parseManifest } from "./manifest";

/** Verifies manifest structure and signature only; payload files are checked at install time. */
export async function verifyPack(source: UpdateSource, packRef: string, trustedKeys: TrustedKey[]): Promise<PackCheck> {
  const bad = (reason: string): PackCheck => ({ ok: false, source, packRef, reason });
  let manifestBytes: Uint8Array;
  let sigText: string;
  try {
    manifestBytes = await source.readFile(packRef, "manifest.json");
    sigText = new TextDecoder().decode(await source.readFile(packRef, "manifest.sig"));
  } catch (error) {
    return bad(`cannot read manifest: ${error instanceof Error ? error.message : String(error)}`);
  }
  const parsed = parseManifest(manifestBytes);
  if (!parsed.ok) return bad(`invalid manifest: ${parsed.reason}`);
  const key = trustedKeys.find((key) => key.keyId === parsed.manifest.keyId);
  if (!key) return bad(`unknown signing key: ${parsed.manifest.keyId}`);
  let signature: Uint8Array;
  try {
    signature = base64ToBytes(sigText);
  } catch {
    return bad("signature is not valid base64");
  }
  if (!(await verifyEd25519(key.publicKey, signature, manifestBytes))) return bad("signature verification failed");
  return { ok: true, manifest: parsed.manifest, source, packRef };
}
