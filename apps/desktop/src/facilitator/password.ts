import { base64ToBytes, bytesToBase64 } from "@saarthi/updates";

/** OWASP's 2023 minimum for PBKDF2-HMAC-SHA256 is 600k; centre PCs are slow, so the floor is 210k and stored per hash. */
export const PBKDF2_ITERATIONS = 210_000;
/** Stored hashes with fewer iterations are refused, so a tampered record cannot make checking trivial. */
export const PBKDF2_MIN_ITERATIONS = 210_000;
/** Upper bound so a corrupt record cannot freeze the app. */
export const PBKDF2_MAX_ITERATIONS = 10_000_000;
const SALT_BYTES = 16;
const HASH_BITS = 256;
const HASH_FORMAT_NAME = "pbkdf2";
const FORMAT_SEPARATOR = "$";
const FORMAT_PARTS = 4;

function subtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error("The facilitator password needs a secure context (crypto.subtle)");
  return subtle;
}

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<Uint8Array> {
  const subtle = subtleCrypto();
  const key = await subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, HASH_BITS);
  return new Uint8Array(bits);
}

/** Compares in time that depends only on the length, not on where the first difference is. */
export function constantTimeEqual(first: Uint8Array, second: Uint8Array): boolean {
  let difference = first.length ^ second.length;
  const length = Math.max(first.length, second.length);
  for (let index = 0; index < length; index++) difference |= (first[index] ?? 0) ^ (second[index] ?? 0);
  return difference === 0;
}

/** "pbkdf2$<iterations>$<saltBase64>$<hashBase64>" with a fresh random salt. */
export async function hashPassword(password: string, iterations: number = PBKDF2_ITERATIONS): Promise<string> {
  if (iterations < PBKDF2_MIN_ITERATIONS) throw new Error("too few PBKDF2 iterations");
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await derive(password, salt, iterations);
  return [HASH_FORMAT_NAME, String(iterations), bytesToBase64(salt), bytesToBase64(hash)].join(FORMAT_SEPARATOR);
}

/** False for a wrong password and for any stored value that is not a well-formed, strong-enough hash. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split(FORMAT_SEPARATOR);
  const [name, iterationText, saltText, hashText] = parts;
  if (parts.length !== FORMAT_PARTS || name !== HASH_FORMAT_NAME || iterationText === undefined || saltText === undefined || hashText === undefined) return false;
  const iterations = Number(iterationText);
  if (!Number.isInteger(iterations) || iterations < PBKDF2_MIN_ITERATIONS || iterations > PBKDF2_MAX_ITERATIONS) return false;
  try {
    const derived = await derive(password, new Uint8Array(base64ToBytes(saltText)), iterations);
    return constantTimeEqual(derived, base64ToBytes(hashText));
  } catch {
    return false;
  }
}
