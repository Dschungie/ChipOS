import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AuditEvent } from "./contracts.js";
import {
  FileAuditDeadLetterStore,
  WebhookAuditMirror,
  replayAuditDeadLetters,
} from "./audit-mirror.js";

function sampleEvent(): AuditEvent {
  return {
    eventId: "audit_test_1",
    createdAt: new Date().toISOString(),
    category: "runtime",
    action: "task_completed",
    outcome: "success",
    companyId: "c1",
    targetType: "task",
    targetId: "task_1",
    eventHash: "hash_1",
    previousEventHash: "hash_0",
  };
}

test("WebhookAuditMirror publishes events to an external HTTP sink", async () => {
  let receivedAuthorization = "";
  let receivedEvent: AuditEvent | null = null;

  const server = http.createServer(async (req, res) => {
    receivedAuthorization = String(req.headers.authorization || "");
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.from(chunk));
    }
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as { event: AuditEvent };
    receivedEvent = body.event;
    res.writeHead(202, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const address = server.address();
  assert.ok(address && typeof address === "object");

  try {
    const mirror = new WebhookAuditMirror({
      url: `http://127.0.0.1:${address.port}/mirror`,
      token: "mirror-token",
      timeoutMs: 5_000,
    });
    const event = sampleEvent();
    const result = await mirror.publish(event);
    assert.equal(result.delivered, true);
    assert.equal(receivedAuthorization, "Bearer mirror-token");
    assert.deepEqual(receivedEvent, event);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("WebhookAuditMirror writes failed deliveries into a dead-letter file", async () => {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), "chipos-audit-deadletter-"));
  try {
    const deadLetterStore = new FileAuditDeadLetterStore(tempDir);
    const mirror = new WebhookAuditMirror({
      url: "http://127.0.0.1:9/unreachable",
      timeoutMs: 250,
      deadLetterStore,
      fetchImpl: async () => {
        throw new Error("connect failed");
      },
    });

    const event = sampleEvent();
    const result = await mirror.publish(event);
    assert.equal(result.delivered, false);

    const records = deadLetterStore.load();
    assert.equal(records.length, 1);
    assert.equal(records[0]?.sink, "http://127.0.0.1:9/unreachable");
    assert.equal(records[0]?.error.includes("connect failed"), true);
    assert.deepEqual(records[0]?.event, event);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test("replayAuditDeadLetters delivers recoverable records and clears them from storage", async () => {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), "chipos-audit-replay-"));
  let receivedEvent: AuditEvent | null = null;
  const server = http.createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.from(chunk));
    }
    receivedEvent = (JSON.parse(Buffer.concat(chunks).toString("utf8")) as { event: AuditEvent }).event;
    res.writeHead(202, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const address = server.address();
  assert.ok(address && typeof address === "object");

  try {
    const deadLetterStore = new FileAuditDeadLetterStore(tempDir);
    const event = sampleEvent();
    deadLetterStore.append({
      recordId: "adl_1",
      sink: `http://127.0.0.1:${address.port}/mirror`,
      failedAt: new Date().toISOString(),
      error: "initial failure",
      retryCount: 0,
      event,
    });

    const mirror = new WebhookAuditMirror({
      url: `http://127.0.0.1:${address.port}/mirror`,
      timeoutMs: 5_000,
      deadLetterStore,
    });
    const replay = await replayAuditDeadLetters({
      mirror,
      deadLetterStore,
      limit: 10,
    });

    assert.deepEqual(replay, {
      attempted: 1,
      delivered: 1,
      remaining: 0,
    });
    assert.deepEqual(receivedEvent, event);
    assert.equal(deadLetterStore.load().length, 0);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    rmSync(tempDir, { recursive: true, force: true });
  }
});
