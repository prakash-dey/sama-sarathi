/** Web Crypto helpers (no Buffer, no node: imports) so this works in Node and in the desktop WebView. */

// Copy into a fresh ArrayBuffer-backed view so it satisfies BufferSource under strict lib typings.
function toBuf(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(bytes.length));
  out.set(bytes);
  return out;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", toBuf(bytes));
  let hex = "";
  for (const byte of new Uint8Array(digest)) hex += byte.toString(16).padStart(2, "0");
  return hex;
}

/** Returns false (never throws) on malformed key, signature or any crypto error. */
export async function verifyEd25519(
  publicKey: Uint8Array,
  signature: Uint8Array,
  data: Uint8Array,
): Promise<boolean> {
  try {
    if (publicKey.length !== 32 || signature.length !== 64) return false;
    const key = await globalThis.crypto.subtle.importKey("raw", toBuf(publicKey), { name: "Ed25519" }, false, ["verify"]);
    return await globalThis.crypto.subtle.verify("Ed25519", key, toBuf(signature), toBuf(data));
  } catch {
    return false;
  }
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0;
    const second = bytes[index + 1] ?? 0;
    const third = bytes[index + 2] ?? 0;
    const triple = (first << 16) | (second << 8) | third;
    out += B64[(triple >> 18) & 63] ?? "";
    out += B64[(triple >> 12) & 63] ?? "";
    out += index + 1 < bytes.length ? (B64[(triple >> 6) & 63] ?? "") : "=";
    out += index + 2 < bytes.length ? (B64[triple & 63] ?? "") : "=";
  }
  return out;
}

/** Strict-ish base64 decode; surrounding whitespace is ignored. Throws on invalid input. */
export function base64ToBytes(text: string): Uint8Array {
  const cleaned = text.trim();
  if (cleaned.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned)) throw new Error("invalid base64");
  const padding = cleaned.endsWith("==") ? 2 : cleaned.endsWith("=") ? 1 : 0;
  const out = new Uint8Array((cleaned.length / 4) * 3 - padding);
  let outIndex = 0;
  for (let index = 0; index < cleaned.length; index += 4) {
    let triple = 0;
    for (let offset = 0; offset < 4; offset++) {
      const char = cleaned[index + offset] ?? "=";
      triple = (triple << 6) | (char === "=" ? 0 : B64.indexOf(char));
    }
    if (outIndex < out.length) out[outIndex++] = (triple >> 16) & 255;
    if (outIndex < out.length) out[outIndex++] = (triple >> 8) & 255;
    if (outIndex < out.length) out[outIndex++] = triple & 255;
  }
  return out;
}
