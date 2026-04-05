import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { SetupRunner, makeSetupRunnerFromEnv } from "./setup-runner.js";

test("SetupRunner runs automatic setup cycles on an interval and stops cleanly", async () => {
  let calls = 0;
  const runner = new SetupRunner({
    kernel: {
      async runAutomaticSetupCycle() {
        calls += 1;
        return {
          scannedPlans: 0,
          dispatchedCount: 0,
          failedCount: 0,
          entries: [],
        };
      },
    },
    intervalMs: 100,
  });

  runner.start();
  await delay(260);
  runner.stop();
  const callsAfterStop = calls;
  await delay(160);

  assert.equal(callsAfterStop >= 2, true);
  assert.equal(calls, callsAfterStop);
});

test("SetupRunner does not overlap automatic setup cycles", async () => {
  let concurrent = 0;
  let maxConcurrent = 0;
  let calls = 0;
  const runner = new SetupRunner({
    kernel: {
      async runAutomaticSetupCycle() {
        calls += 1;
        concurrent += 1;
        maxConcurrent = Math.max(maxConcurrent, concurrent);
        await delay(150);
        concurrent -= 1;
        return {
          scannedPlans: 1,
          dispatchedCount: 0,
          failedCount: 0,
          entries: [],
        };
      },
    },
    intervalMs: 100,
  });

  runner.start();
  await delay(460);
  runner.stop();

  assert.equal(calls >= 2, true);
  assert.equal(maxConcurrent, 1);
});

test("makeSetupRunnerFromEnv enables the runner by default and disables it with 0", () => {
  const previousInterval = process.env.CHIPOS_SETUP_RUNNER_INTERVAL_MS;
  const previousLimit = process.env.CHIPOS_SETUP_RUNNER_LIMIT;
  try {
    delete process.env.CHIPOS_SETUP_RUNNER_INTERVAL_MS;
    delete process.env.CHIPOS_SETUP_RUNNER_LIMIT;
    assert.notEqual(
      makeSetupRunnerFromEnv({
        async runAutomaticSetupCycle() {
          return {
            scannedPlans: 0,
            dispatchedCount: 0,
            failedCount: 0,
            entries: [],
          };
        },
      }),
      null
    );

    process.env.CHIPOS_SETUP_RUNNER_INTERVAL_MS = "0";
    assert.equal(
      makeSetupRunnerFromEnv({
        async runAutomaticSetupCycle() {
          return {
            scannedPlans: 0,
            dispatchedCount: 0,
            failedCount: 0,
            entries: [],
          };
        },
      }),
      null
    );
  } finally {
    if (previousInterval === undefined) delete process.env.CHIPOS_SETUP_RUNNER_INTERVAL_MS;
    else process.env.CHIPOS_SETUP_RUNNER_INTERVAL_MS = previousInterval;
    if (previousLimit === undefined) delete process.env.CHIPOS_SETUP_RUNNER_LIMIT;
    else process.env.CHIPOS_SETUP_RUNNER_LIMIT = previousLimit;
  }
});
