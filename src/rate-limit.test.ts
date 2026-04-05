import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { AuthRateLimiter, FileAuthRateLimitStore, MemoryAuthRateLimitStore } from "./rate-limit.js";

test("AuthRateLimiter blocks after repeated failures within the window", () => {
  const limiter = new AuthRateLimiter({
    maxFailures: 2,
    windowMs: 10_000,
    store: new MemoryAuthRateLimitStore(),
  });
  assert.equal(limiter.registerFailure("ip:key").allowed, true);
  const blocked = limiter.registerFailure("ip:key");
  assert.equal(blocked.allowed, false);
  assert.equal(Boolean(blocked.retryAfterMs && blocked.retryAfterMs > 0), true);
});

test("AuthRateLimiter clears successful keys independently", () => {
  const limiter = new AuthRateLimiter({
    maxFailures: 2,
    windowMs: 10_000,
    store: new MemoryAuthRateLimitStore(),
  });
  limiter.registerFailure("ip:bad");
  limiter.registerFailure("ip:bad");
  limiter.clear("ip:good");
  assert.equal(limiter.check("ip:good").allowed, true);
  assert.equal(limiter.check("ip:bad").allowed, false);
});

test("FileAuthRateLimitStore persists limiter state across instances", () => {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), "chipos-rate-limit-"));
  try {
    const first = new AuthRateLimiter({
      maxFailures: 2,
      windowMs: 10_000,
      store: new FileAuthRateLimitStore(tempDir),
    });
    assert.equal(first.registerFailure("ip:key").allowed, true);

    const second = new AuthRateLimiter({
      maxFailures: 2,
      windowMs: 10_000,
      store: new FileAuthRateLimitStore(tempDir),
    });
    const blocked = second.registerFailure("ip:key");
    assert.equal(blocked.allowed, false);
    assert.equal(Boolean(blocked.retryAfterMs && blocked.retryAfterMs > 0), true);

    second.clear("ip:key");

    const third = new AuthRateLimiter({
      maxFailures: 2,
      windowMs: 10_000,
      store: new FileAuthRateLimitStore(tempDir),
    });
    assert.equal(third.check("ip:key").allowed, true);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});
