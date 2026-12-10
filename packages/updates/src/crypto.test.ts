import { describe, expect, it } from "vitest";
import { base64ToBytes, bytesToBase64, sha256Hex, verifyEd25519 } from "./crypto";
import { makeKey } from "./test-helpers";

describe("crypto", () => {
  it("sha256 of 'abc'", async () => {
    expect(await sha256Hex(new TextEncoder().encode("abc"))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
  it("base64 roundtrip for all lengths", () => {
    for (let n = 0; n < 20; n++) {
      const b = Uint8Array.from({ length: n }, (_, i) => (i * 37 + 5) & 255);
      const s = bytesToBase64(b);
      expect(s).toBe(Buffer.from(b).toString("base64"));
      expect(base64ToBytes(s)).toEqual(b);
    }
    expect(() => base64ToBytes("!!!!")).toThrow();
  });
  it("verifies good signature, rejects bad and malformed without throwing", async () => {
    const k = await makeKey("k");
    const data = new TextEncoder().encode("hello");
    const sig = new Uint8Array(await crypto.subtle.sign("Ed25519", k.privateKey, data));
    expect(await verifyEd25519(k.trusted.publicKey, sig, data)).toBe(true);
    expect(await verifyEd25519(k.trusted.publicKey, sig, new TextEncoder().encode("hellp"))).toBe(false);
    expect(await verifyEd25519(new Uint8Array(5), sig, data)).toBe(false);
    expect(await verifyEd25519(k.trusted.publicKey, new Uint8Array(3), data)).toBe(false);
    expect(await verifyEd25519(new Uint8Array(32), new Uint8Array(64), data)).toBe(false);
  });
});
