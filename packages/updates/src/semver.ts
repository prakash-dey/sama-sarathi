export interface Semver { major: number; minor: number; patch: number }

const SEMVER_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

/** Strict "MAJOR.MINOR.PATCH" only (no prefix, prerelease, build, leading zeros). */
export function parseSemver(text: string): Semver | null {
  const match = SEMVER_PATTERN.exec(text);
  if (!match) return null;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (![major, minor, patch].every(Number.isSafeInteger)) return null;
  return { major, minor, patch };
}

export function compareSemver(left: string, right: string): -1 | 0 | 1 {
  const parsedLeft = parseSemver(left);
  const parsedRight = parseSemver(right);
  if (!parsedLeft) throw new Error(`invalid semver: ${left}`);
  if (!parsedRight) throw new Error(`invalid semver: ${right}`);
  for (const part of ["major", "minor", "patch"] as const) {
    if (parsedLeft[part] !== parsedRight[part]) return parsedLeft[part] < parsedRight[part] ? -1 : 1;
  }
  return 0;
}
