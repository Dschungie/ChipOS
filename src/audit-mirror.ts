import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { AuditEvent } from "./contracts.js";
import { appendPrivateFile, ensurePrivateDirectory, writePrivateFile } from "./file-permissions.js";

function resolveDataDir(rootDir = path.join(process.cwd(), "runtime-state")): string {
  return process.env.CHIPOS_DATA_DIR?.trim() || rootDir;
}

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(16).toString("hex")}`;
}

export interface AuditMirror {
  publish(event: AuditEvent, options?: AuditMirrorPublishOptions): Promise<AuditMirrorPublishResult>;
}

export interface AuditMirrorFailureRecord {
  recordId: string;
  sink: string;
  failedAt: string;
  error: string;
  retryCount: number;
  lastRetriedAt?: string;
  event: AuditEvent;
}

export interface AuditDeadLetterStore {
  append(record: AuditMirrorFailureRecord): void;
  load(): AuditMirrorFailureRecord[];
  replace(records: AuditMirrorFailureRecord[]): void;
}

export interface AuditMirrorPublishOptions {
  captureFailure?: boolean;
}

export interface AuditMirrorPublishResult {
  delivered: boolean;
  error?: string;
}

export interface AuditDeadLetterReplayResult {
  attempted: number;
  delivered: number;
  remaining: number;
}

export class NoopAuditMirror implements AuditMirror {
  async publish(_event: AuditEvent): Promise<AuditMirrorPublishResult> {
    return { delivered: true };
  }
}

export class FileAuditDeadLetterStore implements AuditDeadLetterStore {
  private readonly filePath: string;

  constructor(rootDir = path.join(process.cwd(), "runtime-state")) {
    const effectiveRootDir = resolveDataDir(rootDir);
    this.filePath = path.join(effectiveRootDir, "chipos-audit-deadletter.jsonl");
    ensurePrivateDirectory(effectiveRootDir);
  }

  append(record: AuditMirrorFailureRecord): void {
    appendPrivateFile(this.filePath, `${JSON.stringify(record)}\n`);
  }

  load(): AuditMirrorFailureRecord[] {
    if (!fs.existsSync(this.filePath)) return [];
    try {
      const raw = fs.readFileSync(this.filePath, "utf8");
      return raw
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => JSON.parse(line) as AuditMirrorFailureRecord);
    } catch {
      return [];
    }
  }

  replace(records: AuditMirrorFailureRecord[]): void {
    const payload = records.map((record) => JSON.stringify(record)).join("\n");
    writePrivateFile(this.filePath, payload ? `${payload}\n` : "");
  }
}

export interface WebhookAuditMirrorOptions {
  url: string;
  token?: string;
  timeoutMs?: number;
  deadLetterStore?: AuditDeadLetterStore;
  fetchImpl?: typeof fetch;
}

export class WebhookAuditMirror implements AuditMirror {
  private readonly url: string;
  private readonly token: string;
  private readonly timeoutMs: number;
  private readonly deadLetterStore?: AuditDeadLetterStore;
  private readonly fetchImpl: typeof fetch;

  constructor(options: WebhookAuditMirrorOptions) {
    this.url = options.url;
    this.token = options.token || "";
    this.timeoutMs = options.timeoutMs && options.timeoutMs > 250 ? options.timeoutMs : 3_000;
    this.deadLetterStore = options.deadLetterStore;
    this.fetchImpl = options.fetchImpl || fetch;
  }

  async publish(
    event: AuditEvent,
    options: AuditMirrorPublishOptions = {}
  ): Promise<AuditMirrorPublishResult> {
    const captureFailure = options.captureFailure !== false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(this.url, {
        method: "POST",
        headers: {
          "content-type": "application/json; charset=utf-8",
          ...(this.token ? { authorization: `Bearer ${this.token}` } : {}),
        },
        body: JSON.stringify({ event }),
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`Audit mirror responded with HTTP ${response.status}`);
      }
      return { delivered: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (captureFailure) {
        this.deadLetterStore?.append({
          recordId: makeId("adl"),
          sink: this.url,
          failedAt: nowIso(),
          error: message,
          retryCount: 0,
          event,
        });
      }
      return {
        delivered: false,
        error: message,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

export async function replayAuditDeadLetters(input: {
  mirror: AuditMirror;
  deadLetterStore: AuditDeadLetterStore;
  limit?: number;
}): Promise<AuditDeadLetterReplayResult> {
  const records = input.deadLetterStore.load();
  const limit = Math.min(Math.max(input.limit || 50, 1), 1000);
  let attempted = 0;
  let delivered = 0;
  const retained: AuditMirrorFailureRecord[] = [];

  for (const record of records) {
    if (attempted >= limit) {
      retained.push(record);
      continue;
    }

    attempted += 1;
    const result = await input.mirror.publish(record.event, { captureFailure: false });
    if (result.delivered) {
      delivered += 1;
      continue;
    }

    retained.push({
      ...record,
      retryCount: record.retryCount + 1,
      lastRetriedAt: nowIso(),
      error: result.error || record.error,
    });
  }

  input.deadLetterStore.replace(retained);
  return {
    attempted,
    delivered,
    remaining: retained.length,
  };
}

export function makeAuditMirror(
  rootDir = path.join(process.cwd(), "runtime-state"),
  deadLetterStore?: AuditDeadLetterStore
): AuditMirror {
  const url = String(process.env.CHIPOS_AUDIT_MIRROR_URL || "").trim();
  if (!url) return new NoopAuditMirror();
  return new WebhookAuditMirror({
    url,
    token: String(process.env.CHIPOS_AUDIT_MIRROR_TOKEN || "").trim() || undefined,
    timeoutMs: Number(process.env.CHIPOS_AUDIT_MIRROR_TIMEOUT_MS || 3_000),
    deadLetterStore: deadLetterStore || new FileAuditDeadLetterStore(rootDir),
  });
}
