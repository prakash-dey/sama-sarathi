import { CENTRE_NAME_MAX_LENGTH, FACILITATOR_PASSWORD_MIN_LENGTH } from "../config";
import type { FacilitatorKey } from "./facilitator-strings";

export interface SetupForm {
  centreName: string;
  password: string;
  repeatPassword: string;
}

/** The string key of the first problem with the set-up form, or null when it can be saved. */
export function setupFormProblem(form: SetupForm): FacilitatorKey | null {
  const centreName = form.centreName.trim();
  if (centreName === "" || centreName.length > CENTRE_NAME_MAX_LENGTH) return "centreNameMissing";
  return passwordProblem(form.password, form.repeatPassword);
}

export function passwordProblem(password: string, repeatPassword: string): FacilitatorKey | null {
  if (password.length < FACILITATOR_PASSWORD_MIN_LENGTH) return "passwordTooShort";
  if (password !== repeatPassword) return "passwordsDiffer";
  return null;
}
