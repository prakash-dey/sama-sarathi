import type { TrustedKey } from "@saarthi/core";
import { base64ToBytes, sha256Hex } from "@saarthi/updates";
import { invoke } from "@tauri-apps/api/core";
import { COMMANDS } from "./bridge-names";

/** Same rule as `scripts/pack.mjs`: the key id is the first 16 hex characters of SHA-256(raw public key). */
const KEY_ID_LENGTH = 16;
const ED25519_PUBLIC_KEY_LENGTH = 32;

/** Turns the base64 text of a `.pub` file into a trusted key, or null if it is not a valid Ed25519 public key. */
export async function parseDevPublicKey(base64Text: string): Promise<TrustedKey | null> {
  try {
    const publicKey = base64ToBytes(base64Text.trim());
    if (publicKey.length !== ED25519_PUBLIC_KEY_LENGTH) return null;
    return { keyId: (await sha256Hex(publicKey)).slice(0, KEY_ID_LENGTH), publicKey };
  } catch {
    return null;
  }
}

/** The shell answers only in debug builds (see dev_keys.rs), so a release build never trusts a dev key. */
export async function readDevTrustedKeys(): Promise<TrustedKey[]> {
  const text = await invoke<string | null>(COMMANDS.devTrustedKey);
  if (text === null) return [];
  const key = await parseDevPublicKey(text);
  return key ? [key] : [];
}
