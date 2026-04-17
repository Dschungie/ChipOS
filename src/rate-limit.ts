import fs from "node:fs";
import path from "node:path";
import { ensurePrivateDirectory, writePrivateFile } from "./file-permissions.js";

interface RateLimitEntry {
  failures: number;
  firstFailureAt: number;
  blockedUntil?: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  retryAfterMs?: number;
}

export interface AuthRateLimiterOptions {
  windowMs?: number;
  maxFailures?: number;
  store?: AuthRateLimitStore;
}

function nowMs(): number {
  return Date.now();
}

function resolveDataDir(rootDir = path.join(process.cwd(), "runtime-state")): string {
  return process.env.CHIPOS_DATA_DIR?.trim() || rootDir;
}

export interface AuthRateLimitStore {
  get(key: string): RateLimitEntry | null;
  set(key: string, entry: RateLimitEntry): void;
  delete(key: string): void;
}

export class MemoryAuthRateLimitStore implements AuthRateLimitStore {
  private readonly entries = new Map<string, RateLimitEntry>();

  get(key: string): RateLimitEntry | null {
    const entry = this.entries.get(key);
    return entry ? { ...entry } : null;
  }

  set(key: string, entry: RateLimitEntry): void {
    this.entries.set(key, { ...entry });
  }

  delete(key: string): void {
    this.entries.delete(key);
  }
}

export class FileAuthRateLimitStore implements AuthRateLimitStore {
  private readonly filePath: string;

  constructor(rootDir = path.join(process.cwd(), "runtime-state")) {
    const effectiveRootDir = resolveDataDir(rootDir);
    this.filePath = path.join(effectiveRootDir, "chipos-auth-rate-limit.json");
    ensurePrivateDirectory(effectiveRootDir);
  }

  private readSnapshot(): Record<string, RateLimitEntry> {
    if (!fs.existsSync(this.filePath)) return {};
    try {
      const raw = fs.readFileSync(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as Record<string, Partial<RateLimitEntry>>;
      return Object.fromEntries(
        Object.entries(parsed).flatMap(([key, value]) => {
          if (
            typeof value?.failures !== "number" ||
            typeof value?.firstFailureAt !== "number"
          ) {
            return [];
          }
          return [[
            key,
            {
              failures: value.failures,
              firstFailureAt: value.firstFailureAt,
              ...(typeof value.blockedUntil === "number" ? { blockedUntil: value.blockedUntil } : {}),
            },
          ]];
        })
      );
    } catch {
      return {};
    }
  }

  private writeSnapshot(snapshot: Record<string, RateLimitEntry>): void {
    const tempPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    writePrivateFile(tempPath, JSON.stringify(snapshot, null, 2));
    fs.renameSync(tempPath, this.filePath);
  }

  get(key: string): RateLimitEntry | null {
    const entry = this.readSnapshot()[key];
    return entry ? { ...entry } : null;
  }

  set(key: string, entry: RateLimitEntry): void {
    const snapshot = this.readSnapshot();
    snapshot[key] = { ...entry };
    this.writeSnapshot(snapshot);
  }

  delete(key: string): void {
    const snapshot = this.readSnapshot();
    if (!(key in snapshot)) return;
    delete snapshot[key];
    this.writeSnapshot(snapshot);
  }
}

function makeDefaultStore(): AuthRateLimitStore {
  const backend = String(process.env.CHIPOS_AUTH_LIMITER_BACKEND || "file")
    .trim()
    .toLowerCase();
  if (backend === "memory") {
    return new MemoryAuthRateLimitStore();
  }
  return new FileAuthRateLimitStore();
}

export class AuthRateLimiter {
  private readonly windowMs: number;
  private readonly maxFailures: number;
  private readonly store: AuthRateLimitStore;

  constructor(options: AuthRateLimiterOptions = {}) {
    this.windowMs = options.windowMs && options.windowMs > 1000 ? options.windowMs : 60_000;
    this.maxFailures = options.maxFailures && options.maxFailures > 0 ? options.maxFailures : 5;
    this.store = options.store || makeDefaultStore();
  }

  private loadActiveEntry(key: string): RateLimitEntry | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    const currentTime = nowMs();
    if (entry.blockedUntil && entry.blockedUntil <= currentTime) {
      this.store.delete(key);
      return null;
    }
    if (currentTime - entry.firstFailureAt > this.windowMs) {
      this.store.delete(key);
      return null;
    }
    return entry;
  }

  check(key: string): RateLimitDecision {
    const entry = this.loadActiveEntry(key);
    if (!entry) return { allowed: true };
    const currentTime = nowMs();
    if (entry.blockedUntil && entry.blockedUntil > currentTime) {
      return {
        allowed: false,
        retryAfterMs: entry.blockedUntil - currentTime,
      };
    }
    return { allowed: true };
  }

  registerFailure(key: string): RateLimitDecision {
    const currentTime = nowMs();
    const entry = this.loadActiveEntry(key);
    if (!entry) {
      this.store.set(key, {
        failures: 1,
        firstFailureAt: currentTime,
      });
      return { allowed: true };
    }

    const nextEntry: RateLimitEntry = {
      ...entry,
      failures: entry.failures + 1,
    };
    if (nextEntry.failures >= this.maxFailures) {
      nextEntry.blockedUntil = currentTime + this.windowMs;
      this.store.set(key, nextEntry);
      return {
        allowed: false,
        retryAfterMs: nextEntry.blockedUntil - currentTime,
      };
    }
    delete nextEntry.blockedUntil;
    this.store.set(key, nextEntry);
    return { allowed: true };
  }

  clear(key: string): void {
    this.store.delete(key);
  }
}
