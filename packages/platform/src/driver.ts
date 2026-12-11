import {
  startTask,
  stepTask,
  type CheckSpec,
  type CheckContext,
  type CheckResult,
  type GuideLexicon,
  type Lang,
  type SystemAdapter,
  type SystemEvent,
  type TaskDef,
  type TaskEffect,
  type TaskEvent,
  type TaskRunState,
} from "@saarthi/core";

export interface DriverHooks {
  /** UI speaks / points / shows off-track / completion. runCheck effects are never forwarded. */
  onEffect(effect: TaskEffect): void;
  /** Called with true when a check of the screen starts and false when its answer is back (the UI can show "thinking"). */
  onCheckingChange?(checking: boolean): void;
}

export interface DriverOptions {
  /** Language data the reducer needs to describe what happened (from @saarthi/content). */
  lexicon: GuideLexicon;
  now?: () => number;
  lang?: Lang;
  /** Resume a saved task at this step (clamped by the engine). */
  startStepIndex?: number;
}

interface CheckRequest {
  check: CheckSpec;
  checkContext: CheckContext;
}

/**
 * Glues the pure task reducer to a SystemAdapter.
 *
 * Check policy: at most one evaluate() in flight. A runCheck that arrives meanwhile, or an
 * adapter event that arrives meanwhile, marks the run "dirty". A non-pass result only triggers
 * another evaluate if dirty (the reducer re-emits runCheck after a failed result; without this
 * rule that would spin). Polling is driven by tick().
 */
export class TaskDriver {
  private current: TaskRunState;
  private unsubscribe: (() => void) | null = null;
  private stopped = false;
  private inFlight = false;
  private dirty = false;
  private suppressRun = false;
  private lastRequest: CheckRequest | null = null;
  private readonly now: () => number;
  private readonly lang: Lang;
  private readonly lexicon: GuideLexicon;
  private readonly startStepIndex: number;

  constructor(
    private readonly task: TaskDef,
    private readonly adapter: SystemAdapter,
    private readonly hooks: DriverHooks,
    options: DriverOptions,
  ) {
    this.now = options.now ?? (() => Date.now());
    this.lang = options.lang ?? "en";
    this.lexicon = options.lexicon;
    this.startStepIndex = options.startStepIndex ?? 0;
    // Placeholder until start(); replaced immediately there.
    this.current = {
      taskId: task.id,
      os: adapter.os,
      stepIndex: 0,
      vars: {},
      stepStartedAt: 0,
      lastActivityAt: 0,
      failuresThisStep: 0,
      hintsUsed: 0,
      status: "running",
    };
  }

  /** True while a check of the screen is waiting for its answer. */
  get isChecking(): boolean {
    return this.inFlight;
  }

  get state(): TaskRunState {
    return this.current;
  }

  start(): void {
    if (this.unsubscribe || this.stopped) return;
    const started = startTask(this.task, this.adapter.os, this.now(), this.startStepIndex);
    this.current = started.state;
    this.unsubscribe = this.adapter.subscribe((event) => this.onSystemEvent(event));
    this.handleEffects(started.effects);
    this.stopIfTerminal();
  }

  send(event: TaskEvent): void {
    this.dispatch(event);
  }

  tick(): void {
    this.dispatch({ type: "tick", now: this.now() });
  }

  stop(): void {
    this.stopped = true;
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
  }

  // --- internals -----------------------------------------------------------

  private get active(): boolean {
    return !this.stopped && this.current.status !== "completed" && this.current.status !== "cancelled";
  }

  private dispatch(event: TaskEvent): void {
    if (!this.active) return;
    const stepped = stepTask(this.task, this.current, event, this.lexicon);
    this.current = stepped.state;
    this.handleEffects(stepped.effects);
    this.stopIfTerminal();
  }

  private stopIfTerminal(): void {
    if (!this.active) this.stop();
  }

  private handleEffects(effects: TaskEffect[]): void {
    for (const effect of effects) {
      if (effect.type === "runCheck") this.requestCheck({ check: effect.check, checkContext: { ...effect.ctx, lang: this.lang } });
      else this.hooks.onEffect(effect);
    }
  }

  private onSystemEvent(event: SystemEvent): void {
    if (!this.active) return;
    this.dispatch({ type: "system", event });
    if (event.type === "learnerInput" || !this.active) return;
    // Something changed on the desktop: re-check (coalesced if one is already running).
    this.dirty = true;
    if (!this.inFlight && this.lastRequest) this.requestCheck(this.lastRequest);
  }

  private requestCheck(request: CheckRequest): void {
    this.lastRequest = request;
    if (this.inFlight) {
      this.dirty = true;
      return;
    }
    if (this.suppressRun) return;
    this.inFlight = true;
    this.dirty = false;
    this.hooks.onCheckingChange?.(true);
    const stepIndex = this.current.stepIndex;
    this.adapter.evaluate(request.check, request.checkContext).then(
      (result) => this.onResult(stepIndex, result),
      () => this.onResult(stepIndex, { status: "unknown", observed: "adapter error" }),
    );
  }

  private onResult(stepIndexAtDispatch: number, result: CheckResult): void {
    this.inFlight = false;
    this.hooks.onCheckingChange?.(false);
    if (!this.active) return;
    if (stepIndexAtDispatch !== this.current.stepIndex) {
      // Stale: the step moved on while we were asking. Re-check the current step if something is pending.
      if (this.dirty && this.lastRequest) this.requestCheck(this.lastRequest);
      return;
    }
    // After a non-pass, the reducer asks for a re-run; only honour it if something changed meanwhile.
    this.suppressRun = result.status !== "pass" && !this.dirty;
    try {
      this.dispatch({ type: "checkResult", result, at: this.now() });
    } finally {
      this.suppressRun = false;
    }
  }
}
