import type { CheckContext, CheckResult, CheckSpec, Lang, ScreenRect, SystemAdapter, SystemEvent, UiTarget } from "@saarthi/core";

/**
 * Wraps an adapter so the learner can pause "watching" (PRD privacy): while paused,
 * nothing is evaluated, located or forwarded to the task driver.
 */
export class PausableAdapter implements SystemAdapter {
  paused = false;
  constructor(private readonly inner: SystemAdapter) {}

  get os(): SystemAdapter["os"] {
    return this.inner.os;
  }

  async evaluate(check: CheckSpec, ctx: CheckContext): Promise<CheckResult> {
    if (this.paused) return { status: "unknown", observed: "paused" };
    return this.inner.evaluate(check, ctx);
  }

  async locate(target: UiTarget, lang: Lang): Promise<ScreenRect | null> {
    if (this.paused) return null;
    return this.inner.locate(target, lang);
  }

  subscribe(listener: (e: SystemEvent) => void): () => void {
    return this.inner.subscribe((event) => {
      if (!this.paused) listener(event);
    });
  }
}
