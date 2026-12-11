import type { CheckSpec, SystemEvent } from "@saarthi/core";
import { parseManifest } from "@saarthi/updates";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { MockAdapter } from "./mock-adapter";

/**
 * The Rust crate `saarthi-contracts` owns these JSON fixtures; its tests parse them with serde.
 * Here the TypeScript side proves it accepts exactly the same values.
 */
const FIXTURE_DIRECTORY = join(dirname(fileURLToPath(import.meta.url)), "../../../crates/saarthi-contracts/fixtures");

function readFixture<Value>(fileName: string): Value[] {
  return JSON.parse(readFileSync(join(FIXTURE_DIRECTORY, fileName), "utf8")) as Value[];
}

/** Every CheckSpec kind. `satisfies` + the assertion below fail compilation when the union changes. */
const CHECK_KINDS = [
  "appActive",
  "folderShowing",
  "uiVisible",
  "created",
  "exists",
  "selected",
  "renamed",
  "deleted",
  "setting",
  "askLearner",
] as const satisfies CheckSpec["kind"][];

type MissingCheckKinds = Exclude<CheckSpec["kind"], (typeof CHECK_KINDS)[number]>;
const everyCheckKindIsListed: MissingCheckKinds extends never ? true : never = true;

const SYSTEM_EVENT_TYPES = ["fs", "appActive", "learnerInput"] as const satisfies SystemEvent["type"][];
type MissingEventTypes = Exclude<SystemEvent["type"], (typeof SYSTEM_EVENT_TYPES)[number]>;
const everyEventTypeIsListed: MissingEventTypes extends never ? true : never = true;

describe("shared contract fixtures (Rust <-> TypeScript)", () => {
  it("lists every check kind and event type", () => {
    expect(everyCheckKindIsListed && everyEventTypeIsListed).toBe(true);
  });

  it("check specs: each kind is known and MockAdapter evaluates it without throwing", async () => {
    const specs = readFixture<CheckSpec>("check-specs.json");
    expect(specs.length).toBeGreaterThan(0);
    const adapter = new MockAdapter({ os: "windows11" });
    for (const spec of specs) {
      expect(CHECK_KINDS as readonly string[], spec.kind).toContain(spec.kind);
      const result = await adapter.evaluate(spec, { vars: {}, stepStartedAt: 0, lang: "en" });
      expect(["pass", "fail", "unknown"]).toContain(result.status);
    }
  });

  it("system events: every type is a SystemEvent type", () => {
    const events = readFixture<SystemEvent>("system-events.json");
    expect(events.length).toBeGreaterThan(0);
    for (const event of events) expect(SYSTEM_EVENT_TYPES as readonly string[]).toContain(event.type);
  });

  it("pack manifests: each passes @saarthi/updates parseManifest", () => {
    const manifests = readFixture<unknown>("pack-manifests.json");
    expect(manifests.length).toBeGreaterThan(0);
    for (const manifest of manifests) {
      const result = parseManifest(new TextEncoder().encode(JSON.stringify(manifest)));
      expect(result, JSON.stringify(result)).toMatchObject({ ok: true });
    }
  });
});
