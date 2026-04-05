import test from "node:test";
import assert from "node:assert/strict";
import type { ProviderRequest } from "./contracts.js";
import {
  buildManagedAccountLoginProvider,
  verifyAccountLoginEngineConnection,
} from "./engine-gateway.js";

function baseRequest(overrides: Partial<ProviderRequest> = {}): ProviderRequest {
  return {
    taskId: "task_gateway",
    prompt: "Explain the active project status.",
    company: { companyId: "c1", name: "ChipOS Labs" },
    workspace: { workspaceId: "w1", companyId: "c1", name: "General" },
    actor: { actorId: "a1", workspaceId: "w1", name: "Founder", role: "owner", isOwner: true },
    lane: "codex",
    dataClassification: "internal",
    policyDecision: {
      providerClass: "cloud",
      providerRegion: "global",
      enforcedBy: "test",
      requiresHumanReview: false,
      reasonCode: "test",
    },
    approvedCloudVendors: ["openai"],
    ...overrides,
  };
}

test("verifyAccountLoginEngineConnection uses the configured gateway runner", async () => {
  const verification = await verifyAccountLoginEngineConnection({
    installerFlavor: "codex",
    companyId: "c1",
    accountLabel: "founder@openai",
    env: {
      CHIPOS_CODEX_ACCOUNT_GATEWAY_COMMAND: "codex-gateway",
    },
    gatewayRunner: async (input) => {
      assert.equal(input.action, "verify");
      assert.equal(input.command, "codex-gateway");
      assert.equal(input.accountLabel, "founder@openai");
      return {
        connected: true,
        accountLabel: "founder@openai",
        model: "codex-gateway-model",
        output: "ACCOUNT_OK",
      };
    },
  });

  assert.equal(verification.installerFlavor, "codex");
  assert.equal(verification.vendor, "openai");
  assert.equal(verification.model, "codex-gateway-model");
  assert.equal(verification.accountLabel, "founder@openai");
  assert.equal(verification.output, "ACCOUNT_OK");
});

test("buildManagedAccountLoginProvider executes requests through the installed gateway", async () => {
  const provider = buildManagedAccountLoginProvider({
    engineId: "engine_gateway_1",
    installerFlavor: "codex",
    accountLabel: "founder@openai",
    env: {
      CHIPOS_CODEX_ACCOUNT_GATEWAY_COMMAND: "codex-gateway",
    },
    gatewayRunner: async (input) => {
      assert.equal(input.action, "execute");
      assert.equal(input.command, "codex-gateway");
      assert.equal(input.backendSessionId, "codex_session_1");
      assert.equal(input.previousWorkerSessionId, "worker_0");
      assert.equal(input.handoffSummary, "Carry over the onboarding context.");
      assert.equal(input.request?.taskId, "task_gateway");
      assert.equal(input.request?.workerSessionId, "worker_1");
      assert.equal(input.request?.backendSessionId, "codex_session_1");
      assert.equal(input.request?.previousWorkerSessionId, "worker_0");
      assert.equal(input.request?.handoffSummary, "Carry over the onboarding context.");
      return {
        model: "codex-gateway-model",
        summary: "Gateway executed the founder request.",
        output: "GATEWAY_EXECUTED",
        backendSessionId: "remote_thread_42",
      };
    },
  });

  const result = await provider.execute(
    baseRequest({
      workerSessionId: "worker_1",
      backendSessionId: "codex_session_1",
      previousWorkerSessionId: "worker_0",
      handoffSummary: "Carry over the onboarding context.",
    })
  );

  assert.equal(provider.id, "managed-account-engine_gateway_1");
  assert.equal(result.provider, "managed-account-engine_gateway_1");
  assert.equal(result.model, "codex-gateway-model");
  assert.equal(result.summary, "Gateway executed the founder request.");
  assert.equal(result.output, "GATEWAY_EXECUTED");
  assert.equal(result.backendSessionId, "remote_thread_42");
});
