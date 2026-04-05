import test from "node:test";
import assert from "node:assert/strict";
import {
  applyBootstrapInstallStepUpdate,
  createBootstrapInstallSnapshot,
  summarizeBootstrapInstallSnapshot,
  validateBootstrapInstallerInput,
  type BootstrapInstallerInput,
} from "./bootstrap-installer.js";

function validInstallerInput(
  overrides?: Partial<BootstrapInstallerInput>
): BootstrapInstallerInput {
  return {
    serverHost: "203.0.113.10",
    rootPassword: "super-secret-root",
    ownerEmail: "founder@example.com",
    ownerPassword: "long-owner-password",
    preferredLanguage: "en",
    installerFlavor: "codex",
    engineAuthMode: "account_login",
    engineAccountLabel: "founder@example.com",
    ...overrides,
  };
}

test("validateBootstrapInstallerInput requires an API key for api_key mode", () => {
  const issues = validateBootstrapInstallerInput(
    validInstallerInput({
      engineAuthMode: "api_key",
      engineApiKey: "",
      engineAccountLabel: "",
    })
  );

  assert.equal(
    issues.some((issue) => issue.code === "engine_api_key_required"),
    true
  );
});

test("createBootstrapInstallSnapshot builds the deterministic bootstrap plan with a 75% handoff", () => {
  const snapshot = createBootstrapInstallSnapshot(validInstallerInput(), {
    createdAt: "2026-04-02T00:00:00.000Z",
  });

  assert.equal(snapshot.steps.length, 17);
  assert.equal(snapshot.bootstrapCompletionPercent, 75);
  assert.equal(snapshot.backgroundExpansionReservedPercent, 25);
  assert.equal(snapshot.currentPercent, 0);
  assert.equal(snapshot.status, "planned");
  assert.equal(snapshot.steps[0]?.kind, "validate_server_reachability");
  assert.equal(snapshot.steps[0]?.progressStart, 0);
  assert.equal(snapshot.steps[0]?.progressEnd, 4);
  assert.equal(snapshot.steps[16]?.kind, "verify_basic_task_execution");
  assert.equal(snapshot.steps[16]?.progressEnd, 75);
  assert.equal(snapshot.readyForHandoff, false);
});

test("applyBootstrapInstallStepUpdate exposes browser readiness before full bootstrap handoff", () => {
  let snapshot = createBootstrapInstallSnapshot(validInstallerInput(), {
    createdAt: "2026-04-02T00:00:00.000Z",
  });

  for (const step of snapshot.steps.slice(0, 14)) {
    snapshot = applyBootstrapInstallStepUpdate(snapshot, {
      stepId: step.stepId,
      status: "completed",
      at: "2026-04-02T00:00:01.000Z",
    });
  }

  assert.equal(snapshot.founderCanOpenBrowser, true);
  assert.equal(snapshot.ownerLoginReady, true);
  assert.equal(snapshot.primaryEngineVerified, false);
  assert.equal(snapshot.readyForHandoff, false);
  assert.equal(snapshot.currentPercent, 60);
});

test("applyBootstrapInstallStepUpdate completes deterministic bootstrap after basic task verification", () => {
  let snapshot = createBootstrapInstallSnapshot(validInstallerInput({
    engineAuthMode: "api_key",
    engineApiKey: "sk-bootstrap-test",
  }), {
    createdAt: "2026-04-02T00:00:00.000Z",
  });

  for (const step of snapshot.steps) {
    snapshot = applyBootstrapInstallStepUpdate(snapshot, {
      stepId: step.stepId,
      status: "completed",
      at: "2026-04-02T00:00:01.000Z",
    });
  }

  const summary = summarizeBootstrapInstallSnapshot(snapshot);
  assert.equal(snapshot.status, "completed");
  assert.equal(snapshot.primaryEngineVerified, true);
  assert.equal(snapshot.basicTaskVerified, true);
  assert.equal(snapshot.readyForHandoff, true);
  assert.equal(snapshot.currentPercent, 75);
  assert.match(summary.progressLine, /75% of bootstrap complete/i);
  assert.match(summary.founderMessage, /bootstrap is complete/i);
});

test("applyBootstrapInstallStepUpdate enforces deterministic ordering", () => {
  const snapshot = createBootstrapInstallSnapshot(validInstallerInput(), {
    createdAt: "2026-04-02T00:00:00.000Z",
  });

  assert.throws(
    () =>
      applyBootstrapInstallStepUpdate(snapshot, {
        stepId: snapshot.steps[4]!.stepId,
        status: "completed",
      }),
    /deterministic/i
  );
});
