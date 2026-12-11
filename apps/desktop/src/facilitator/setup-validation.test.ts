import { describe, expect, it } from "vitest";
import { CENTRE_NAME_MAX_LENGTH, FACILITATOR_PASSWORD_MIN_LENGTH } from "../config";
import { passwordProblem, setupFormProblem } from "./setup-validation";

const GOOD = { centreName: "Pune Centre", password: "x".repeat(FACILITATOR_PASSWORD_MIN_LENGTH), repeatPassword: "x".repeat(FACILITATOR_PASSWORD_MIN_LENGTH) };

describe("setup validation", () => {
  it("accepts a complete form", () => {
    expect(setupFormProblem(GOOD)).toBeNull();
  });

  it("asks for a centre name of reasonable length", () => {
    expect(setupFormProblem({ ...GOOD, centreName: "   " })).toBe("centreNameMissing");
    expect(setupFormProblem({ ...GOOD, centreName: "n".repeat(CENTRE_NAME_MAX_LENGTH + 1) })).toBe("centreNameMissing");
  });

  it("checks password length and that both entries match", () => {
    expect(passwordProblem("short", "short")).toBe("passwordTooShort");
    expect(passwordProblem(GOOD.password, `${GOOD.password}!`)).toBe("passwordsDiffer");
    expect(passwordProblem(GOOD.password, GOOD.password)).toBeNull();
  });
});
