import { describe, expect, it } from "vitest";
import { constantTimeEqual, hashPassword, PBKDF2_ITERATIONS, PBKDF2_MIN_ITERATIONS, verifyPassword } from "./password";

describe("facilitator password", () => {
  it("uses at least 210000 iterations", () => {
    expect(PBKDF2_ITERATIONS).toBeGreaterThanOrEqual(210_000);
    expect(PBKDF2_MIN_ITERATIONS).toBeGreaterThanOrEqual(210_000);
  });

  it("hashes in the documented format with a fresh salt each time", async () => {
    const first = await hashPassword("correct horse");
    const second = await hashPassword("correct horse");
    expect(first).toMatch(/^pbkdf2\$210000\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    expect(first).not.toBe(second);
    expect(first).not.toContain("correct horse");
  });

  it("accepts the right password and rejects a wrong one", async () => {
    const stored = await hashPassword("correct horse");
    expect(await verifyPassword("correct horse", stored)).toBe(true);
    expect(await verifyPassword("correct horse ", stored)).toBe(false);
    expect(await verifyPassword("", stored)).toBe(false);
  });

  it("rejects malformed or weakened stored values instead of throwing", async () => {
    const stored = await hashPassword("pw-123456");
    const weakened = stored.replace("$210000$", "$1$");
    for (const bad of ["", "plain", "pbkdf2$x$y$z", weakened, stored.replace("pbkdf2", "md5"), `${stored}$extra`, "pbkdf2$210000$!!!$???"]) {
      expect(await verifyPassword("pw-123456", bad), bad).toBe(false);
    }
  });

  it("refuses to create a weak hash", async () => {
    await expect(hashPassword("x", 1000)).rejects.toThrow();
  });

  it("constantTimeEqual compares content and length", () => {
    expect(constantTimeEqual(Uint8Array.of(1, 2, 3), Uint8Array.of(1, 2, 3))).toBe(true);
    expect(constantTimeEqual(Uint8Array.of(1, 2, 3), Uint8Array.of(1, 2, 4))).toBe(false);
    expect(constantTimeEqual(Uint8Array.of(1, 2), Uint8Array.of(1, 2, 0))).toBe(false);
  });
});
