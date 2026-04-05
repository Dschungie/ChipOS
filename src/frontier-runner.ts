import type { AutomaticFrontierCycleResult } from "./kernel.js";

export interface FrontierRunnerKernel {
  runAutomaticFrontierCycle(limit?: number): Promise<AutomaticFrontierCycleResult>;
}

export interface FrontierRunnerLogger {
  warn(message: string, error?: unknown): void;
}

export interface FrontierRunnerOptions {
  kernel: FrontierRunnerKernel;
  intervalMs?: number;
  limit?: number;
  logger?: FrontierRunnerLogger;
}

export class FrontierRunner {
  private readonly kernel: FrontierRunnerKernel;
  private readonly intervalMs: number;
  private readonly limit: number;
  private readonly logger: FrontierRunnerLogger;
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(options: FrontierRunnerOptions) {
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

  async runOnce(): Promise<AutomaticFrontierCycleResult | null> {
    if (this.running) return null;
    this.running = true;
    try {
      return await this.kernel.runAutomaticFrontierCycle(this.limit);
    } catch (error) {
      this.logger.warn("ChipOS frontier runner failed", error);
      return null;
    } finally {
      this.running = false;
    }
  }
}

export function makeFrontierRunnerFromEnv(
  kernel: FrontierRunnerKernel,
  logger?: FrontierRunnerLogger
): FrontierRunner | null {
  const rawInterval = String(process.env.CHIPOS_FRONTIER_RUNNER_INTERVAL_MS || "").trim();
  if (rawInterval === "0") return null;
  const intervalMs = rawInterval ? Number(rawInterval) : 1_500;
  if (!Number.isFinite(intervalMs) || intervalMs < 100) return null;
  return new FrontierRunner({
    kernel,
    intervalMs,
    limit: Number(process.env.CHIPOS_FRONTIER_RUNNER_LIMIT || 1),
    logger,
  });
}
