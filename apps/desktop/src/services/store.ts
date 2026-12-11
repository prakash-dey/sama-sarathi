import type { CentreSettings, LearnerProfile, LearnerStore, MemoryRecord, SettingsStore } from "@saarthi/core";
import { CENTRE_SETTINGS_KEY, LEARNER_CODE_ALPHABET, LEARNER_CODE_LENGTH, LEARNER_CODE_PREFIX } from "../config";
import { isCentreSettings } from "../facilitator/centre-settings";

const PREFIX = "saarthi:v1:";
const PROFILES_KEY = `${PREFIX}profiles`;
const ACTIVE_KEY = `${PREFIX}active`;
const memoryKey = (learnerId: string): string => `${PREFIX}memory:${learnerId}`;

function readJson<T>(storage: Storage, key: string, fallback: T): T {
  const raw = storage.getItem(key);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** LearnerStore over localStorage (browser dev build). Desktop build swaps in encrypted SQLite. */
export class LocalLearnerStore implements LearnerStore {
  constructor(private readonly storage: Storage = window.localStorage) {}

  async listProfiles(): Promise<LearnerProfile[]> {
    return readJson<LearnerProfile[]>(this.storage, PROFILES_KEY, []);
  }

  async saveProfile(profile: LearnerProfile): Promise<void> {
    const all = await this.listProfiles();
    const index = all.findIndex((stored) => stored.id === profile.id);
    if (index >= 0) all[index] = profile;
    else all.push(profile);
    this.storage.setItem(PROFILES_KEY, JSON.stringify(all));
  }

  async deleteProfile(learnerId: string): Promise<void> {
    const all = (await this.listProfiles()).filter((stored) => stored.id !== learnerId);
    this.storage.setItem(PROFILES_KEY, JSON.stringify(all));
    this.storage.removeItem(memoryKey(learnerId));
    if (getActiveLearnerId(this.storage) === learnerId) this.storage.removeItem(ACTIVE_KEY);
  }

  async appendMemory(record: MemoryRecord): Promise<void> {
    const list = await this.listMemory(record.learnerId);
    list.push(record);
    this.storage.setItem(memoryKey(record.learnerId), JSON.stringify(list));
  }

  async listMemory(learnerId: string): Promise<MemoryRecord[]> {
    return readJson<MemoryRecord[]>(this.storage, memoryKey(learnerId), []);
  }

  async deleteMemory(learnerId: string, recordId: string): Promise<void> {
    const list = (await this.listMemory(learnerId)).filter((record) => record.id !== recordId);
    this.storage.setItem(memoryKey(learnerId), JSON.stringify(list));
  }

  async deleteAllMemory(learnerId: string): Promise<void> {
    this.storage.removeItem(memoryKey(learnerId));
  }
}

/** SettingsStore over localStorage (browser dev build; the desktop build uses the encrypted store). */
export class LocalSettingsStore implements SettingsStore {
  constructor(private readonly storage: Storage = window.localStorage) {}

  async getCentreSettings(): Promise<CentreSettings | null> {
    const stored = readJson<unknown>(this.storage, `${PREFIX}${CENTRE_SETTINGS_KEY}`, null);
    return isCentreSettings(stored) ? stored : null;
  }

  async saveCentreSettings(settings: CentreSettings): Promise<void> {
    this.storage.setItem(`${PREFIX}${CENTRE_SETTINGS_KEY}`, JSON.stringify(settings));
  }
}

export function getActiveLearnerId(storage: Storage = window.localStorage): string | null {
  return storage.getItem(ACTIVE_KEY);
}

export function setActiveLearnerId(id: string | null, storage: Storage = window.localStorage): void {
  if (id === null) storage.removeItem(ACTIVE_KEY);
  else storage.setItem(ACTIVE_KEY, id);
}

/** SHA-256 hex of a PIN (with a fixed app salt). The PIN itself is never stored. */
export async function hashPin(pin: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error("PIN needs a secure context (crypto.subtle)");
  const bytes = new TextEncoder().encode(`saarthi:v1:pin:${pin}`);
  const digest = await subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function newId(prefix: string): string {
  const cryptoApi = globalThis.crypto;
  const rand = typeof cryptoApi?.randomUUID === "function" ? cryptoApi.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

/** Pseudonymous code for exports, e.g. "L-7K2Q". Random, so it says nothing about the learner. */
export function newLearnerCode(): string {
  const bytes = new Uint8Array(LEARNER_CODE_LENGTH);
  globalThis.crypto.getRandomValues(bytes);
  const letters = Array.from(bytes, (byte) => LEARNER_CODE_ALPHABET[byte % LEARNER_CODE_ALPHABET.length]).join("");
  return `${LEARNER_CODE_PREFIX}${letters}`;
}
