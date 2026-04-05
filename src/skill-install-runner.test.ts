import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { SkillInstallRunner, makeSkillInstallRunnerFromEnv } from "./skill-install-runner.js";

test("SkillInstallRunner runs automatic skill install cycles on an interval and stops cleanly", async () => {
  let calls = 0;
  const runner = new SkillInstallRunner({
    kernel: {
      runAutomaticSkillInstallCycle() {
        calls += 1;
        return {
          scannedInstallations: 0,
          completedCount: 0,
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

test("SkillInstallRunner does not overlap automatic skill install cycles", async () => {
  let concurrent = 0;
  let maxConcurrent = 0;
  let calls = 0;
  const runner = new SkillInstallRunner({
    kernel: {
      runAutomaticSkillInstallCycle() {
        calls += 1;
        concurrent += 1;
        maxConcurrent = Math.max(maxConcurrent, concurrent);
        const started = Date.now();
        while (Date.now() - started < 150) {
          // Busy wait in test to keep this synchronous contract simple.
        }
        concurrent -= 1;
        return {
          scannedInstallations: 1,
          completedCount: 1,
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

test("makeSkillInstallRunnerFromEnv enables the runner by default and disables it with 0", () => {
  const previousInterval = process.env.CHIPOS_SKILL_RUNNER_INTERVAL_MS;
  const previousLimit = process.env.CHIPOS_SKILL_RUNNER_LIMIT;
  try {
    delete process.env.CHIPOS_SKILL_RUNNER_INTERVAL_MS;
    delete process.env.CHIPOS_SKILL_RUNNER_LIMIT;
    assert.notEqual(
      makeSkillInstallRunnerFromEnv({
        runAutomaticSkillInstallCycle() {
          return {
            scannedInstallations: 0,
            completedCount: 0,
            failedCount: 0,
            entries: [],
          };
        },
      }),
      null
    );

    process.env.CHIPOS_SKILL_RUNNER_INTERVAL_MS = "0";
    assert.equal(
      makeSkillInstallRunnerFromEnv({
        runAutomaticSkillInstallCycle() {
          return {
            scannedInstallations: 0,
            completedCount: 0,
            failedCount: 0,
            entries: [],
          };
        },
      }),
      null
    );
  } finally {
    if (previousInterval === undefined) delete process.env.CHIPOS_SKILL_RUNNER_INTERVAL_MS;
    else process.env.CHIPOS_SKILL_RUNNER_INTERVAL_MS = previousInterval;
    if (previousLimit === undefined) delete process.env.CHIPOS_SKILL_RUNNER_LIMIT;
    else process.env.CHIPOS_SKILL_RUNNER_LIMIT = previousLimit;
  }
});
