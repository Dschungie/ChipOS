import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { AuditReplayWorker, makeAuditReplayWorkerFromEnv } from "./audit-replay-worker.js";

test("AuditReplayWorker runs replay on an interval and stops cleanly", async () => {
  let calls = 0;
  const worker = new AuditReplayWorker({
    kernel: {
      async replayAuditMirrorDeadLetters() {
        calls += 1;
        return {
          attempted: 0,
          delivered: 0,
          remaining: 0,
        };
      },
    },
    intervalMs: 100,
  });

  worker.start();
  await delay(260);
  worker.stop();
  const callsAfterStop = calls;
  await delay(160);

  assert.equal(callsAfterStop >= 1, true);
  assert.equal(calls, callsAfterStop);
});

test("AuditReplayWorker does not overlap replay runs", async () => {
  let concurrent = 0;
  let maxConcurrent = 0;
  let calls = 0;
  const worker = new AuditReplayWorker({
    kernel: {
      async replayAuditMirrorDeadLetters() {
        calls += 1;
        concurrent += 1;
        maxConcurrent = Math.max(maxConcurrent, concurrent);
        await delay(150);
        concurrent -= 1;
        return {
          attempted: 1,
          delivered: 0,
          remaining: 1,
        };
      },
    },
    intervalMs: 100,
  });

  worker.start();
  await delay(460);
  worker.stop();

  assert.equal(calls >= 2, true);
  assert.equal(maxConcurrent, 1);
});

test("makeAuditReplayWorkerFromEnv requires a mirror URL and replay interval", () => {
  const previousUrl = process.env.CHIPOS_AUDIT_MIRROR_URL;
  const previousInterval = process.env.CHIPOS_AUDIT_MIRROR_REPLAY_INTERVAL_MS;
  try {
    delete process.env.CHIPOS_AUDIT_MIRROR_URL;
    delete process.env.CHIPOS_AUDIT_MIRROR_REPLAY_INTERVAL_MS;
    assert.equal(
      makeAuditReplayWorkerFromEnv({
        async replayAuditMirrorDeadLetters() {
          return { attempted: 0, delivered: 0, remaining: 0 };
        },
      }),
      null
    );

    process.env.CHIPOS_AUDIT_MIRROR_URL = "http://127.0.0.1:9999/mirror";
    process.env.CHIPOS_AUDIT_MIRROR_REPLAY_INTERVAL_MS = "200";
    assert.notEqual(
      makeAuditReplayWorkerFromEnv({
        async replayAuditMirrorDeadLetters() {
          return { attempted: 0, delivered: 0, remaining: 0 };
        },
      }),
      null
    );
  } finally {
    if (previousUrl === undefined) delete process.env.CHIPOS_AUDIT_MIRROR_URL;
    else process.env.CHIPOS_AUDIT_MIRROR_URL = previousUrl;
    if (previousInterval === undefined) delete process.env.CHIPOS_AUDIT_MIRROR_REPLAY_INTERVAL_MS;
    else process.env.CHIPOS_AUDIT_MIRROR_REPLAY_INTERVAL_MS = previousInterval;
  }
});
