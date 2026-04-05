import type { AutomaticSetupCycleResult } from "./kernel.js";

export interface SetupRunnerKernel {
  runAutomaticSetupCycle(limit?: number): Promise<AutomaticSetupCycleResult>;
}

export interface SetupRunnerLogger {
  warn(message: string, error?: unknown): void;
}

export interface SetupRunnerOptions {
  kernel: SetupRunnerKernel;
  intervalMs?: number;
  limit?: number;
  logger?: SetupRunnerLogger;
}

export class SetupRunner {
  private readonly kernel: SetupRunnerKernel;
  private readonly intervalMs: number;
  private readonly limit: number;
  private readonly logger: SetupRunnerLogger;
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(options: SetupRunnerOptions) {
    this.kernel = options.kernel;
    this.intervalMs = options.intervalMs && options.intervalMs >= 100 ? options.intervalMs : 1_500;
    this.limit = options.limit && options.limit > 0 ? options.limit : 1;
    this.logger = options.logger || console;
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.runOnce();
    }, this.intervalMs);
    this.timer.unref?.();
    void this.runOnce();
  }

  stop(): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
  }

  async runOnce(): Promise<AutomaticSetupCycleResult | null> {
    if (this.running) return null;
    this.running = true;
    try {
      return await this.kernel.runAutomaticSetupCycle(this.limit);
    } catch (error) {
      this.logger.warn("ChipOS setup runner failed", error);
      return null;
    } finally {
      this.running = false;
    }
  }
}

export function makeSetupRunnerFromEnv(
  kernel: SetupRunnerKernel,
  logger?: SetupRunnerLogger
): SetupRunner | null {
  const rawInterval = String(process.env.CHIPOS_SETUP_RUNNER_INTERVAL_MS || "").trim();
  if (rawInterval === "0") return null;
  const intervalMs = rawInterval ? Number(rawInterval) : 1_500;
  if (!Number.isFinite(intervalMs) || intervalMs < 100) return null;
  return new SetupRunner({
    kernel,
    intervalMs,
    limit: Number(process.env.CHIPOS_SETUP_RUNNER_LIMIT || 1),
    logger,
  });
}
