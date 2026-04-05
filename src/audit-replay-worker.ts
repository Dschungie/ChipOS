import type { AuditDeadLetterReplayResult } from "./audit-mirror.js";

export interface AuditReplayWorkerKernel {
  replayAuditMirrorDeadLetters(limit?: number): Promise<AuditDeadLetterReplayResult>;
}

export interface AuditReplayWorkerLogger {
  warn(message: string, error?: unknown): void;
}

export interface AuditReplayWorkerOptions {
  kernel: AuditReplayWorkerKernel;
  intervalMs?: number;
  limit?: number;
  logger?: AuditReplayWorkerLogger;
}

export class AuditReplayWorker {
  private readonly kernel: AuditReplayWorkerKernel;
  private readonly intervalMs: number;
  private readonly limit: number;
  private readonly logger: AuditReplayWorkerLogger;
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(options: AuditReplayWorkerOptions) {
    this.kernel = options.kernel;
    this.intervalMs = options.intervalMs && options.intervalMs >= 100 ? options.intervalMs : 30_000;
    this.limit = options.limit && options.limit > 0 ? options.limit : 50;
    this.logger = options.logger || console;
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.runOnce();
    }, this.intervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
  }

  async runOnce(): Promise<AuditDeadLetterReplayResult | null> {
    if (this.running) return null;
    this.running = true;
    try {
      return await this.kernel.replayAuditMirrorDeadLetters(this.limit);
    } catch (error) {
      this.logger.warn("ChipOS audit replay worker failed", error);
      return null;
    } finally {
      this.running = false;
    }
  }
}

export function makeAuditReplayWorkerFromEnv(
  kernel: AuditReplayWorkerKernel,
  logger?: AuditReplayWorkerLogger
): AuditReplayWorker | null {
  const mirrorUrl = String(process.env.CHIPOS_AUDIT_MIRROR_URL || "").trim();
  const intervalMs = Number(process.env.CHIPOS_AUDIT_MIRROR_REPLAY_INTERVAL_MS || 0);
  if (!mirrorUrl) return null;
  if (!Number.isFinite(intervalMs) || intervalMs < 100) return null;
  return new AuditReplayWorker({
    kernel,
    intervalMs,
    limit: Number(process.env.CHIPOS_AUDIT_MIRROR_REPLAY_LIMIT || 50),
    logger,
  });
}
