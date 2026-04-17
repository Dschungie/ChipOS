import test from "node:test";
import assert from "node:assert/strict";
import {
  applyBootstrapInstallStepUpdate,
  createBootstrapInstallSnapshot,
  type BootstrapInstallerInput,
} from "./bootstrap-installer.js";
import {
  createBootstrapInstallerCheckpointReport,
  createBootstrapInstallerPlanReportEnvelope,
} from "./bootstrap-installer-report.js";
import type { BootstrapInstallerCheckpoint } from "./bootstrap-installer-state.js";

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

test("createBootstrapInstallerCheckpointReport surfaces founder-readable continue state", () => {
  let snapshot = createBootstrapInstallSnapshot(validInstallerInput(), {
    createdAt: "2026-04-02T00:00:00.000Z",
  });
  const firstTwo = snapshot.steps.slice(0, 2);
  for (const step of firstTwo) {
    snapshot = applyBootstrapInstallStepUpdate(snapshot, {
      stepId: step.stepId,
      status: "completed",
      at: "2026-04-02T00:00:01.000Z",
    });
  }
  const checkpoint: BootstrapInstallerCheckpoint = {
    version: 1,
    transportName: "dry_run",
    snapshot,
    history: firstTwo.map((step) => ({
      stepId: step.stepId,
      kind: step.kind,
      status: "completed" as const,
      summary: `${step.title} completed.`,
      commandPreview: [],
      at: "2026-04-02T00:00:01.000Z",
    })),
    resumeGuidance: {
      mode: "continue",
      resumeRecommended: true,
      summary: "Bootstrap can continue from the next deterministic step.",
      founderAction: "Resume deterministic bootstrap from this checkpoint.",
    },
    updatedAt: "2026-04-02T00:00:01.000Z",
  };

  const report = createBootstrapInstallerCheckpointReport(checkpoint);

  assert.equal(report.resumeMode, "continue");
  assert.equal(report.resumeRecommended, true);
  assert.equal(report.completedStepCount, 2);
  assert.match(report.founderHeadline, /deterministic bootstrap/i);
  assert.equal(report.founderAccessMode, "browser_preview_then_live_sign_in");
  assert.equal(report.founderPreviewUrl, "http://203.0.113.10:4321");
  assert.match(report.founderAccessSummary, /will publish founder access/i);
  assert.equal(report.lastCompletedStep?.title, firstTwo[1]?.title);
  assert.equal(report.currentStep?.title, snapshot.steps[2]?.title);
  assert.match(report.guidanceSummary, /continue/i);
  assert.equal(report.recoveryTone, "progressing");
  assert.match(report.recoveryHeadline, /continue safely/i);
  assert.equal(report.recoveryChecklist[0], `Next deterministic step: ${snapshot.steps[2]?.title}.`);
  assert.equal(report.companyId, "company_203_0_113_10");
  assert.equal(report.workspaceId, "workspace_founder");
  assert.equal(report.ownerEmail, "founder@example.com");
});

test("createBootstrapInstallerCheckpointReport calls out the blocked step and next action", () => {
  let snapshot = createBootstrapInstallSnapshot(validInstallerInput(), {
    createdAt: "2026-04-02T00:00:00.000Z",
  });
  const firstStep = snapshot.steps[0]!;
  snapshot = applyBootstrapInstallStepUpdate(snapshot, {
    stepId: firstStep.stepId,
    status: "completed",
    at: "2026-04-02T00:00:01.000Z",
  });
  const failedStep = snapshot.steps[1]!;
  snapshot = applyBootstrapInstallStepUpdate(snapshot, {
    stepId: failedStep.stepId,
    status: "failed",
    at: "2026-04-02T00:00:02.000Z",
    errorSummary: "Ubuntu version is unsupported.",
  });

  const checkpoint: BootstrapInstallerCheckpoint = {
    version: 1,
    transportName: "ssh",
    snapshot,
    history: [
      {
        stepId: firstStep.stepId,
        kind: firstStep.kind,
        status: "completed",
        summary: `${firstStep.title} completed.`,
        commandPreview: [],
        at: "2026-04-02T00:00:01.000Z",
      },
      {
        stepId: failedStep.stepId,
        kind: failedStep.kind,
        status: "failed",
        summary: "Unsupported Ubuntu version.",
        commandPreview: [],
        failureCategory: "founder_blocking",
        at: "2026-04-02T00:00:02.000Z",
      },
    ],
    resumeGuidance: {
      mode: "resume_after_fix",
      resumeRecommended: true,
      failedStepId: failedStep.stepId,
      failedStepKind: failedStep.kind,
      failureCategory: "founder_blocking",
      summary: "Unsupported Ubuntu version.",
      founderAction: "Upgrade the target server to a supported Ubuntu release, then resume bootstrap.",
    },
    updatedAt: "2026-04-02T00:00:02.000Z",
  };

  const report = createBootstrapInstallerCheckpointReport(checkpoint);

  assert.equal(report.resumeMode, "resume_after_fix");
  assert.equal(report.blockedStep?.title, failedStep.title);
  assert.equal(report.blockedStep?.detail, failedStep.detail);
  assert.equal(report.failureCategory, "founder_blocking");
  assert.match(report.founderHeadline, /stopped at/i);
  assert.match(report.founderAction, /resume bootstrap/i);
  assert.equal(report.recoveryTone, "attention");
  assert.equal(report.blockerSummary, "Ubuntu version is unsupported.");
  assert.match(report.recoveryHeadline, /fix/i);
  assert.match(report.recoveryChecklist[0] || "", /Fix the blocker/i);
});

test("createBootstrapInstallerPlanReportEnvelope exposes a GUI-ready plan payload", () => {
  const snapshot = createBootstrapInstallSnapshot(validInstallerInput(), {
    createdAt: "2026-04-02T00:00:00.000Z",
  });

  const payload = createBootstrapInstallerPlanReportEnvelope(snapshot);

  assert.equal(payload.mode, "plan");
  assert.equal(payload.snapshot.currentPercent, 0);
  assert.equal(payload.report.resumeMode, "continue");
  assert.equal(payload.report.resumeRecommended, true);
  assert.match(payload.report.guidanceSummary, /ready to run/i);
  assert.equal(payload.report.currentStep?.title, snapshot.steps[0]?.title);
  assert.equal(payload.report.remainingSteps[0]?.title, snapshot.steps[0]?.title);
  assert.equal(payload.report.browserHandoffUrl, "http://203.0.113.10:4321");
  assert.equal(payload.report.founderAccessMode, "browser_preview_then_live_sign_in");
  assert.equal(payload.report.founderPreviewUrl, "http://203.0.113.10:4321");
  assert.match(payload.report.founderAccessSummary, /will publish founder access/i);
  assert.equal(payload.report.companyId, "company_203_0_113_10");
  assert.equal(payload.report.workspaceId, "workspace_founder");
  assert.equal(payload.report.ownerEmail, "founder@example.com");
  assert.equal(payload.report.recoveryTone, "progressing");
});

test("createBootstrapInstallerCheckpointReport surfaces founder preview details at handoff", () => {
  let snapshot = createBootstrapInstallSnapshot(validInstallerInput(), {
    createdAt: "2026-04-02T00:00:00.000Z",
  });
  for (const step of snapshot.steps) {
    snapshot = applyBootstrapInstallStepUpdate(snapshot, {
      stepId: step.stepId,
      status: "completed",
      at: "2026-04-02T00:00:03.000Z",
    });
  }

  const checkpoint: BootstrapInstallerCheckpoint = {
    version: 1,
    transportName: "dry_run",
    snapshot,
    history: snapshot.steps.map((step) => ({
      stepId: step.stepId,
      kind: step.kind,
      status: "completed" as const,
      summary: `${step.title} completed.`,
      commandPreview: [],
      at: "2026-04-02T00:00:03.000Z",
    })),
    resumeGuidance: {
      mode: "handoff_ready",
      resumeRecommended: false,
      summary:
        "Deterministic bootstrap reached the 75% founder handoff and ChipOS is ready for live founder sign-in plus governed in-app expansion.",
      founderAction:
        "Open the founder preview in the browser, sign in as the owner, and let ChipOS continue its remaining governed expansion inside the live app.",
    },
    updatedAt: "2026-04-02T00:00:03.000Z",
  };

  const report = createBootstrapInstallerCheckpointReport(checkpoint);

  assert.equal(report.resumeMode, "handoff_ready");
  assert.equal(report.recoveryTone, "ready");
  assert.equal(report.founderPreviewUrl, "http://203.0.113.10:4321");
  assert.match(report.founderAccessSummary, /Founder preview is live/i);
  assert.match(report.recoveryChecklist[0] || "", /founder preview URL/i);
  assert.match(report.recoveryChecklist[1] || "", /complete the live founder handoff/i);
});
