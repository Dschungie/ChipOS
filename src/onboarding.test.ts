import test from "node:test";
import assert from "node:assert/strict";
import {
  buildChatSessionPrompts,
  buildChatSessionWarnings,
  buildOnboardingMessage,
} from "./onboarding.js";

test("buildOnboardingMessage uses setup health checks to describe configured local models", () => {
  const message = buildOnboardingMessage({
    language: "en",
    operatingMode: "primary_engine",
    primaryEngine: {
      engineId: "engine_primary",
      companyId: "c1",
      installerFlavor: "codex",
      kind: "codex",
      authMode: "account_login",
      status: "connected",
      createdAt: "2026-04-08T00:00:00.000Z",
      updatedAt: "2026-04-08T00:00:00.000Z",
    },
    engines: [],
    executionBias: "prefer_local",
    healthChecks: {
      gitAvailable: true,
      localRuntimeAvailable: true,
      localSmallModelReady: true,
      localStrongModelReady: true,
      localRuntimeStatus: "configured",
      localSmallModelStatus: "configured",
      localStrongModelStatus: "configured",
      nodeVersion: "v25.8.1",
      platform: "darwin",
      arch: "arm64",
    },
    projectCount: 1,
    channelCount: 1,
    discoveredCount: 0,
    recovery: null,
    setup: null,
  });

  assert.match(message, /Local fast is configured; local strong is configured\./);
});

test("buildChatSessionWarnings distinguishes configured local paths from degraded ones", () => {
  const configuredWarnings = buildChatSessionWarnings({
    language: "en",
    operatingMode: "primary_engine",
    primaryEngine: null,
    engines: [],
    executionBias: "prefer_local",
    recovery: null,
    channel: null,
    project: null,
    setup: null,
    healthChecks: {
      gitAvailable: true,
      localRuntimeAvailable: true,
      localSmallModelReady: true,
      localStrongModelReady: true,
      localRuntimeStatus: "configured",
      localSmallModelStatus: "configured",
      localStrongModelStatus: "configured",
      nodeVersion: "v25.8.1",
      platform: "darwin",
      arch: "arm64",
    },
  });
  const degradedWarnings = buildChatSessionWarnings({
    language: "en",
    operatingMode: "primary_engine",
    primaryEngine: null,
    engines: [],
    executionBias: "prefer_local",
    recovery: null,
    channel: null,
    project: null,
    setup: null,
    healthChecks: {
      gitAvailable: true,
      localRuntimeAvailable: false,
      localSmallModelReady: false,
      localStrongModelReady: false,
      localRuntimeStatus: "degraded",
      localSmallModelStatus: "degraded",
      localStrongModelStatus: "missing",
      nodeVersion: "v25.8.1",
      platform: "darwin",
      arch: "arm64",
    },
  });

  assert.equal(
    configuredWarnings.some((entry) => /only configured so far and not connected yet/i.test(entry)),
    true
  );
  assert.equal(
    degradedWarnings.some((entry) => /degraded or disconnected/i.test(entry)),
    true
  );
});

test("buildChatSessionPrompts suggests recovery for degraded local execution", () => {
  const prompts = buildChatSessionPrompts({
    language: "en",
    channel: null,
    project: null,
    discoveredProjects: [],
    operatingMode: "primary_engine",
    engines: [],
    executionBias: "prefer_local",
    recovery: null,
    setup: null,
    healthChecks: {
      gitAvailable: true,
      localRuntimeAvailable: false,
      localSmallModelReady: false,
      localStrongModelReady: false,
      localRuntimeStatus: "disconnected",
      localSmallModelStatus: "disconnected",
      localStrongModelStatus: "missing",
      nodeVersion: "v25.8.1",
      platform: "darwin",
      arch: "arm64",
    },
  });

  assert.equal(
    prompts.some((entry) => /which local runtime or model degraded and how to recover it safely/i.test(entry)),
    true
  );
});

test("buildOnboardingMessage includes protected base and company layer setup narrative", () => {
  const message = buildOnboardingMessage({
    language: "en",
    operatingMode: "primary_engine",
    primaryEngine: {
      engineId: "engine_primary",
      companyId: "c1",
      installerFlavor: "codex",
      kind: "codex",
      authMode: "account_login",
      status: "connected",
      createdAt: "2026-04-08T00:00:00.000Z",
      updatedAt: "2026-04-08T00:00:00.000Z",
    },
    engines: [],
    executionBias: "prefer_local",
    healthChecks: null,
    projectCount: 1,
    channelCount: 1,
    discoveredCount: 0,
    recovery: null,
    setup: {
      setupPlanId: "setup_1",
      status: "paused",
      percentComplete: 55,
      estimatedMinutesRemaining: 12,
      currentStepId: "step_1",
      currentStepTitle: "Install strong local model",
      currentStage: "self_expansion",
      founderCanChat: true,
      stageSummary: {
        bootstrapCoreTotal: 6,
        bootstrapCoreCompleted: 4,
        selfExpansionTotal: 4,
        selfExpansionCompleted: 2,
        currentStage: "self_expansion",
      },
      glyphState: {
        protectedBase: {
          state: "active",
          summary: "ChipOS has secured 4 of 6 protected base steps.",
        },
        companyLayer: {
          state: "expanding",
          summary: "ChipOS is actively expanding the company layer.",
        },
        consent: {
          glyph: "consent",
          state: "not_required",
          summary: "No explicit human consent checkpoint is currently blocking setup.",
        },
        movement: {
          glyph: "⏸",
          state: "paused",
          summary: "Setup movement is paused and waiting for a founder resume decision.",
        },
        residue: {
          glyph: "🜃",
          state: "captured",
          summary: "ChipOS has already left setup residue.",
        },
        return: {
          glyph: "♾️",
          state: "not_ready",
          summary: "Setup residue has not fully returned into memory yet.",
        },
        becoming: {
          glyph: "≈",
          stage: "approximation",
          summary: "ChipOS has shaped the next setup move and is waiting for a founder resume decision.",
        },
        milestone: {
          title: "Install strong local model",
          summary: "ChipOS is currently oriented around Install strong local model.",
        },
        laws: {
          noMovementWithoutConsent: true,
          noBecomingWithoutReturn: false,
        },
      },
    },
  });

  assert.match(message, /Protected base is active\./);
  assert.match(message, /Company layer is expanding\./);
  assert.match(message, /Setup movement is paused at Install strong local model\./);
});
