import type { AutomaticSkillInstallCycleResult } from "./kernel.js";

export interface SkillInstallRunnerKernel {
  runAutomaticSkillInstallCycle(limit?: number): AutomaticSkillInstallCycleResult;
}

export interface SkillInstallRunnerLogger {
  warn(message: string, error?: unknown): void;
}

export interface SkillInstallRunnerOptions {
  kernel: SkillInstallRunnerKernel;
  intervalMs?: number;
  limit?: number;
  logger?: SkillInstallRunnerLogger;
}

export class SkillInstallRunner {
  private readonly kernel: SkillInstallRunnerKernel;
  private readonly intervalMs: number;
  private readonly limit: number;
  private readonly logger: SkillInstallRunnerLogger;
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(options: SkillInstallRunnerOptions) {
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

  runOnce(): AutomaticSkillInstallCycleResult | null {
    if (this.running) return null;
    this.running = true;
    try {
      return this.kernel.runAutomaticSkillInstallCycle(this.limit);
    } catch (error) {
      this.logger.warn("ChipOS skill install runner failed", error);
      return null;
    } finally {
      this.running = false;
    }
  }
}

export function makeSkillInstallRunnerFromEnv(
  kernel: SkillInstallRunnerKernel,
  logger?: SkillInstallRunnerLogger
): SkillInstallRunner | null {
  const rawInterval = String(process.env.CHIPOS_SKILL_RUNNER_INTERVAL_MS || "").trim();
  if (rawInterval === "0") return null;
  const intervalMs = rawInterval ? Number(rawInterval) : 1_500;
  if (!Number.isFinite(intervalMs) || intervalMs < 100) return null;
  return new SkillInstallRunner({
    kernel,
    intervalMs,
    limit: Number(process.env.CHIPOS_SKILL_RUNNER_LIMIT || 1),
    logger,
  });
}
