import type { TrustedKey } from "@saarthi/core";

/**
 * Ed25519 public keys this app trusts to sign update packs.
 *
 * EMPTY ON PURPOSE until the production key exists: with no trusted keys the app refuses every
 * pack. To add the production key, generate the pair with `node scripts/pack.mjs` (see its usage),
 * keep the private key off the repository, and add the public half here:
 *
 *   { keyId: "saarthi-2026", publicKey: Uint8Array.from([...32 bytes...]) }
 */
export const TRUSTED_KEYS: TrustedKey[] = [];
