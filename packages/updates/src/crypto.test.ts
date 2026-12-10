import { describe, expect, test } from "vitest";
import { base64ToBytes, bytesToBase64, sha256Hex, verifyEd25519 } from "./crypto";
import { makeKey } from "./test-helpers";

describe("crypto", () => {
  test("sha256 of 'abc'", async () => {
    expect(await sha256Hex(new TextEncoder().encode("abc"))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
  test("base64 roundtrip for all lengths", () => {
    for (let length = 0; length < 20; length++) {
      const bytes = Uint8Array.from({ length }, (_, index) => (index * 37 + 5) & 255);
      const encoded = bytesToBase64(bytes);
      expect(encoded).toBe(Buffer.from(bytes).toString("base64"));
      expect(base64ToBytes(encoded)).toEqual(bytes);
    }
    expect(() => base64ToBytes("!!!!")).toThrow();
  });
  test("verifies good signature, rejects bad and malformed without throwing", async () => {
    const key = await makeKey("k");
    const data = new TextEncoder().encode("hello");
    const signature = new Uint8Array(await crypto.subtle.sign("Ed25519", key.privateKey, data));
    expect(await verifyEd25519(key.trusted.publicKey, signature, data)).toBe(true);
    expect(await verifyEd25519(key.trusted.publicKey, signature, new TextEncoder().encode("hellp"))).toBe(false);
    expect(await verifyEd25519(new Uint8Array(5), signature, data)).toBe(false);
    expect(await verifyEd25519(key.trusted.publicKey, new Uint8Array(3), data)).toBe(false);
    expect(await verifyEd25519(new Uint8Array(32), new Uint8Array(64), data)).toBe(false);
  });
});
