import type { PackCheck, TrustedKey, UpdateSource } from "@saarthi/core";
import { base64ToBytes, verifyEd25519 } from "./crypto";
import { parseManifest } from "./manifest";

/** Start of each failure reason, so screens can tell failures apart without parsing prose. */
export const REASON_CANNOT_READ = "cannot read manifest";
export const REASON_INVALID_MANIFEST = "invalid manifest";
export const REASON_UNKNOWN_KEY = "unknown signing key";
export const REASON_BAD_SIGNATURE_ENCODING = "signature is not valid base64";
export const REASON_BAD_SIGNATURE = "signature verification failed";

/** Verifies manifest structure and signature only; payload files are checked at install time. */
export async function verifyPack(source: UpdateSource, packRef: string, trustedKeys: TrustedKey[]): Promise<PackCheck> {
  const bad = (reason: string): PackCheck => ({ ok: false, source, packRef, reason });
  let manifestBytes: Uint8Array;
  let sigText: string;
  try {
    manifestBytes = await source.readFile(packRef, "manifest.json");
    sigText = new TextDecoder().decode(await source.readFile(packRef, "manifest.sig"));
  } catch (error) {
    return bad(`${REASON_CANNOT_READ}: ${error instanceof Error ? error.message : String(error)}`);
  }
  const parsed = parseManifest(manifestBytes);
  if (!parsed.ok) return bad(`${REASON_INVALID_MANIFEST}: ${parsed.reason}`);
  const key = trustedKeys.find((key) => key.keyId === parsed.manifest.keyId);
  if (!key) return bad(`${REASON_UNKNOWN_KEY}: ${parsed.manifest.keyId}`);
  let signature: Uint8Array;
  try {
    signature = base64ToBytes(sigText);
  } catch {
    return bad(REASON_BAD_SIGNATURE_ENCODING);
  }
  if (!(await verifyEd25519(key.publicKey, signature, manifestBytes))) return bad(REASON_BAD_SIGNATURE);
  return { ok: true, manifest: parsed.manifest, source, packRef };
}
