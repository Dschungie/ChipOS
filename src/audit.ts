import crypto from "node:crypto";
import type { AuditEvent } from "./contracts.js";

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function canonicalDetails(details: Record<string, unknown> | undefined): string {
  if (!details) return "";
  const sorted = Object.keys(details)
    .sort()
    .reduce<Record<string, unknown>>((accumulator, key) => {
      accumulator[key] = details[key];
      return accumulator;
    }, {});
  return JSON.stringify(sorted);
}

function computeEventHash(event: Omit<AuditEvent, "eventHash">): string {
  const payload = [
    event.eventId,
    event.companyId || "",
    event.category,
    event.action,
    event.outcome,
    event.actorCredentialId || "",
    event.actorRole || "",
    event.targetType || "",
    event.targetId || "",
    canonicalDetails(event.details),
    event.previousEventHash || "",
    event.createdAt,
  ].join("|");
  return crypto.createHash("sha256").update(payload).digest("hex");
}

export interface AuditChainVerification {
  ok: boolean;
  checked: number;
  brokenEventId?: string;
  expectedHash?: string;
  actualHash?: string;
}

export class AuditStore {
  private events: AuditEvent[] = [];

  loadSnapshot(snapshot: AuditEvent[] | undefined): void {
    this.events = [...(snapshot || [])].sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  }

  exportSnapshot(): AuditEvent[] {
    return [...this.events];
  }

  append(event: Omit<AuditEvent, "eventId" | "createdAt" | "eventHash" | "previousEventHash">): AuditEvent {
    const previous = this.events[this.events.length - 1];
    const createdBase: Omit<AuditEvent, "eventHash"> = {
      ...event,
      eventId: makeId("audit"),
      createdAt: nowIso(),
      previousEventHash: previous?.eventHash,
    };
    const created: AuditEvent = {
      ...createdBase,
      eventHash: computeEventHash(createdBase),
    };
    this.events.push(created);
    return created;
  }

  list(options: { companyId?: string; limit?: number } = {}): AuditEvent[] {
    const filtered = options.companyId
      ? this.events.filter((event) => event.companyId === options.companyId)
      : this.events;
    const limit = options.limit ?? 100;
    return [...filtered]
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .slice(0, limit);
  }

  verifyChain(): AuditChainVerification {
    let previousHash: string | undefined;
    for (const event of this.events) {
      const expectedHash = computeEventHash({
        ...event,
        previousEventHash: previousHash,
      });
      if (event.previousEventHash !== previousHash || event.eventHash !== expectedHash) {
        return {
          ok: false,
          checked: this.events.length,
          brokenEventId: event.eventId,
          expectedHash,
          actualHash: event.eventHash,
        };
      }
      previousHash = event.eventHash;
    }
    return {
      ok: true,
      checked: this.events.length,
    };
  }
}
