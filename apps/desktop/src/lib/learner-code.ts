import { LEARNER_CODE_ALPHABET, LEARNER_CODE_LENGTH, LEARNER_CODE_MAX_ATTEMPTS, LEARNER_CODE_PREFIX } from "../config";

/** Random integer in [0, limit). The tiny modulo bias is irrelevant for a 32-letter alphabet. */
function secureRandomInt(limit: number): number {
  const buffer = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buffer);
  return (buffer[0] ?? 0) % limit;
}

function randomCode(randomInt: (limit: number) => number): string {
  let suffix = "";
  for (let position = 0; position < LEARNER_CODE_LENGTH; position++) {
    suffix += LEARNER_CODE_ALPHABET.charAt(randomInt(LEARNER_CODE_ALPHABET.length));
  }
  return `${LEARNER_CODE_PREFIX}${suffix}`;
}

/** A pseudonymous learner code that is not in `takenCodes`. `randomInt` is injectable for tests. */
export function generateLearnerCode(takenCodes: ReadonlySet<string>, randomInt: (limit: number) => number = secureRandomInt): string {
  for (let attempt = 0; attempt < LEARNER_CODE_MAX_ATTEMPTS; attempt++) {
    const code = randomCode(randomInt);
    if (!takenCodes.has(code)) return code;
  }
  throw new Error("No free learner code");
}
