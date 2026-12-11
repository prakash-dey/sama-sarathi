import { describe, expect, it } from "vitest";
import { bytesToBase64, sha256Hex } from "@saarthi/updates";
import { parseDevPublicKey } from "./dev-trusted-keys";

describe("parseDevPublicKey", () => {
  it("derives the key id like pack.mjs (first 16 hex chars of SHA-256)", async () => {
    const raw = Uint8Array.from({ length: 32 }, (_, index) => index);
    const key = await parseDevPublicKey(`${bytesToBase64(raw)}\n`);
    expect(key?.keyId).toBe((await sha256Hex(raw)).slice(0, 16));
    expect(key?.publicKey).toEqual(raw);
  });

  it("rejects text that is not a 32-byte key", async () => {
    expect(await parseDevPublicKey("not base64!!")).toBeNull();
    expect(await parseDevPublicKey(bytesToBase64(new Uint8Array(5)))).toBeNull();
  });
});
