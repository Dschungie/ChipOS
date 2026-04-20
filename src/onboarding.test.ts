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
      installReadiness: {
        status: "fallback_usable",
        title: "Fallback usable",
        summary:
          "ChipOS is usable from the founder workspace, but background setup is still finishing before the install is fully ready.",
        ownerClaimed: true,
        handoffReady: true,
        canChat: true,
        fullyReady: false,
        missing: ["Install the local strong model.", "Resume the paused background setup plan."],
        primaryEngine: {
          installerFlavor: "codex",
          kind: "codex",
          authMode: "account_login",
          connectionStatus: "connected",
          verificationStatus: "connected",
          summary: "Primary engine verified",
          detail:
            "ChipOS has verified the primary engine successfully. Once the remaining background setup finishes, this install can become fully ready.",
          ownerAction:
            "Keep the background setup moving until ChipOS transitions from fallback usable to fully ready.",
          enginePathPrompt: "Choose how ChipOS should think and run.",
          enginePathChoices: [],
        },
        transition: {
          targetStatus: "fully_ready",
          summary: "ChipOS is usable now, but the remaining background setup is still blocking fully ready.",
          detail: "The primary engine is verified. The remaining work is to finish the background setup cleanly.",
          blockers: ["Install the local strong model.", "Resume the paused background setup plan."],
          nextAction: {
            kind: "review_setup",
            title: "Review setup",
            detail: "Inspect the background setup plan and local model readiness.",
          },
        },
        milestones: {
          fallbackUsable: {
            state: "completed",
            title: "Fallback usable",
            detail: "The founder workspace is already usable while ChipOS continues the rest of the install.",
            nextAction: {
              kind: "continue_chat",
              title: "Continue chat",
              detail: "Keep working from the founder workspace while setup continues in the background.",
            },
          },
          engineConnected: {
            state: "completed",
            title: "Engine connected",
            detail: "The primary engine is verified and can carry the non-fallback path.",
          },
          localRuntimeComplete: {
            state: "blocked",
            title: "Local runtime complete",
            detail: "ChipOS can already use real local lanes, but the local install is not complete until both local fast and local strong are ready.",
            nextAction: {
              kind: "finish_local_setup",
              title: "Finish local setup",
              detail: "Review the local runtime and model path so prefer local can actually take over in this workspace.",
            },
          },
          fullyReady: {
            state: "blocked",
            title: "Fully ready",
            detail: "ChipOS is usable now, but the remaining background setup is still blocking fully ready.",
            nextAction: {
              kind: "review_setup",
              title: "Review setup",
              detail: "Inspect the background setup plan and local model readiness.",
            },
          },
        },
      },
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
  assert.match(message, /usable from the founder workspace/i);
  assert.match(message, /Setup movement is paused at Install strong local model\./);
});
