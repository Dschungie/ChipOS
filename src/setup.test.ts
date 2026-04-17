import test from "node:test";
import assert from "node:assert/strict";
import { buildDefaultSetupStepTemplates, buildSetupExecutionPlan, detectSetupEnvironment } from "./setup.js";
import type { EngineConnection, SetupStep } from "./contracts.js";

test("setup templates describe local fast and local strong execution explicitly", () => {
  const templates = buildDefaultSetupStepTemplates("en");
  const localRuntime = templates.find((entry) => entry.kind === "install_local_runtime");
  const localFast = templates.find((entry) => entry.kind === "install_local_small_model");
  const localStrong = templates.find((entry) => entry.kind === "install_local_strong_model");

  assert.match(localRuntime?.detail || "", /local fast and local strong execution/i);
  assert.match(localFast?.detail || "", /local fast model/i);
  assert.match(localStrong?.detail || "", /local strong model/i);
});

test("setup execution prompts use local fast and local strong wording", () => {
  const baseStep: SetupStep = {
    setupStepId: "step_local_small",
    setupPlanId: "plan_1",
    companyId: "c1",
    workspaceId: "w1",
    kind: "install_local_small_model",
    stage: "self_expansion",
    title: "Install small local model",
    detail: "Install the local fast model for cheap routing, extraction, and prompt cleanup.",
    status: "pending",
    order: 1,
    weight: 10,
    estimatedMinutes: 4,
    retryCount: 0,
    createdAt: "2026-04-08T00:00:00.000Z",
    updatedAt: "2026-04-08T00:00:00.000Z",
  };

  const localFastPlan = buildSetupExecutionPlan({
    language: "en",
    step: baseStep,
    project: null,
  });
  const localStrongPlan = buildSetupExecutionPlan({
    language: "en",
    step: {
      ...baseStep,
      setupStepId: "step_local_strong",
      kind: "install_local_strong_model",
      title: "Install strong local model",
      detail: "Install the local strong model for richer private reasoning and stronger fallback work.",
    },
    project: null,
  });

  assert.match(localFastPlan.prompt, /local fast model/i);
  assert.match(localStrongPlan.prompt, /local strong model/i);
});

test("setup environment distinguishes configured local paths from connected local paths", () => {
  const configuredOnly = detectSetupEnvironment({
    env: {
      CHIPOS_LOCAL_VENDOR: "ollama",
      CHIPOS_LOCAL_SMALL_MODEL: "qwen3:8b",
      CHIPOS_LOCAL_STRONG_MODEL: "qwen3:32b",
    },
    engines: [],
    officialSkillPackages: [],
  });

  assert.equal(configuredOnly.localRuntimeStatus, "configured");
  assert.equal(configuredOnly.localSmallModelStatus, "configured");
  assert.equal(configuredOnly.localStrongModelStatus, "configured");
  assert.equal(configuredOnly.localRuntimeAvailable, true);
  assert.equal(configuredOnly.localSmallModelReady, true);
  assert.equal(configuredOnly.localStrongModelReady, true);

  const connectedEngines: EngineConnection[] = [
    {
      engineId: "engine_fast",
      companyId: "c1",
      installerFlavor: "codex",
      kind: "local_small",
      authMode: "account_login",
      status: "connected",
      createdAt: "2026-04-08T00:00:00.000Z",
      updatedAt: "2026-04-08T00:01:00.000Z",
    },
    {
      engineId: "engine_strong",
      companyId: "c1",
      installerFlavor: "codex",
      kind: "local_strong",
      authMode: "account_login",
      status: "degraded",
      createdAt: "2026-04-08T00:00:00.000Z",
      updatedAt: "2026-04-08T00:02:00.000Z",
    },
  ];
  const connected = detectSetupEnvironment({
    env: {
      CHIPOS_LOCAL_VENDOR: "ollama",
      CHIPOS_LOCAL_SMALL_MODEL: "qwen3:8b",
      CHIPOS_LOCAL_STRONG_MODEL: "qwen3:32b",
    },
    engines: connectedEngines,
    officialSkillPackages: [],
  });

  assert.equal(connected.localRuntimeStatus, "connected");
  assert.equal(connected.localSmallModelStatus, "connected");
  assert.equal(connected.localStrongModelStatus, "degraded");
  assert.equal(connected.localSmallModelReady, true);
  assert.equal(connected.localStrongModelReady, false);
});
