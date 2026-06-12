import test from "node:test";
import assert from "node:assert/strict";
import { AuthStore } from "./auth.js";

test("AuthStore requires an explicit dev bootstrap key when development bootstrap is enabled", () => {
  const previousAllowDevBootstrap = process.env.CHIPOS_ALLOW_DEV_BOOTSTRAP;
  const previousDevKey = process.env.CHIPOS_DEV_API_KEY;
  const previousBootstrapKey = process.env.CHIPOS_BOOTSTRAP_API_KEY;
  delete process.env.CHIPOS_BOOTSTRAP_API_KEY;
  delete process.env.CHIPOS_DEV_API_KEY;
  process.env.CHIPOS_ALLOW_DEV_BOOTSTRAP = "1";
  try {
    const store = new AuthStore();
    assert.throws(() => store.ensureBootstrapCredential(), /CHIPOS_DEV_API_KEY must be set/i);
  } finally {
    if (previousAllowDevBootstrap === undefined) delete process.env.CHIPOS_ALLOW_DEV_BOOTSTRAP;
    else process.env.CHIPOS_ALLOW_DEV_BOOTSTRAP = previousAllowDevBootstrap;
    if (previousDevKey === undefined) delete process.env.CHIPOS_DEV_API_KEY;
    else process.env.CHIPOS_DEV_API_KEY = previousDevKey;
    if (previousBootstrapKey === undefined) delete process.env.CHIPOS_BOOTSTRAP_API_KEY;
    else process.env.CHIPOS_BOOTSTRAP_API_KEY = previousBootstrapKey;
  }
});
