import test from "node:test";
import assert from "node:assert/strict";
import { Runtime } from "./runtime.js";
import type { ModelProvider, ProviderResolver } from "./providers.js";
import type { ProviderRequest, TaskPlan, TaskRequest } from "./contracts.js";

function request(): TaskRequest {
  return {
    company: { companyId: "c1", name: "ChipOS Labs", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w1", companyId: "c1", name: "Ops" },
    actor: { actorId: "a1", workspaceId: "w1", name: "Founder", role: "owner", isOwner: true },
    input: { text: "Summarize this workflow.", dataClassification: "internal" },
  };
}

function plan(): TaskPlan {
  return {
    app: {
      appId: "general",
      name: "General",
      domain: "operations",
      purpose: "General operations",
      defaultLane: "inline_reflex",
      workflowTypes: ["general"],
      glyphSignature: [],
      requiredPermissions: [],
      optionalPermissions: [],
      summary: "General app",
    },
    skill: {
      skillId: "general.answer",
      appId: "general",
      name: "General Answer",
      purpose: "Answer general work",
      domain: "operations",
      lanePreference: "inline_reflex",
      triggerTerms: [],
      requiredInputs: ["text"],
      optionalInputs: [],
      requiredPermissions: [],
      glyphSignature: [],
      summary: "General answer",
    },
    lane: "inline_reflex",
    risk: "low",
    movement: "answer",
    approvalRequired: false,
    dataClassification: "internal",
    companyPolicy: {
      companyId: "c1",
      primaryJurisdiction: "US",
      deploymentMode: "cloud_shared",
      defaultDataRegion: "us",
      executionBias: "prefer_local",
      allowedProviderClasses: ["cloud"],
      requireLocalForRestrictedData: false,
      allowCrossBorderTransfer: true,
      allowCloudTraining: false,
      approvedCloudVendors: ["approved-cloud"],
      retentionDays: 365,
      notes: "Test policy",
    },
    policyDecision: {
      providerClass: "cloud",
      providerRegion: "us",
      enforcedBy: "default_cloud_policy",
      requiresHumanReview: false,
      reasonCode: "cloud_execution_allowed",
    },
    retrieval: {
      preferredLane: "inline_reflex",
      domains: ["workspace"],
      anchors: { companyId: "c1", workspaceId: "w1", actorId: "a1" },
      mustHaveDomains: ["workspace"],
      maxNodes: 4,
      maxNeighborHops: 1,
      latencyBudgetMs: 100,
      glyphPacket: [],
    },
    reasonCode: "cloud_execution_allowed",
  };
}

test("Runtime retries a provider and succeeds on a later attempt", async () => {
  let attempts = 0;
  const outcomes: Array<{
    providerId: string;
    companyId: string;
    lane: string;
    success: boolean;
    latencyMs: number;
  }> = [];
  const provider: ModelProvider = {
    id: "retry-provider",
    vendor: "approved-cloud",
    providerClass: "cloud",
    region: "us",
    supportedLanes: ["inline_reflex", "local_fast", "local_strong", "codex"],
    capabilities: ["general", "reasoning"],
    priority: 0,
    supports: () => true,
    async execute() {
      attempts += 1;
      if (attempts < 2) {
        throw new Error("temporary failure");
      }
      return {
        provider: "retry-provider",
        model: "test-model",
        summary: "Recovered result",
        output: "Recovered output",
      };
    },
  };
  const resolver: ProviderResolver = {
    resolveCandidates: () => [provider],
    recordExecution: (outcome) => {
      outcomes.push(outcome);
    },
  };
  const runtime = new Runtime(resolver, {
    CHIPOS_PROVIDER_MAX_ATTEMPTS: "2",
    CHIPOS_PROVIDER_BACKOFF_MS: "0",
  });

  const result = await runtime.execute("task_retry", request(), plan());
  assert.equal(result.success, true);
  assert.equal(result.output, "Recovered output");
  assert.equal(attempts, 2);
  assert.deepEqual(outcomes.map((entry) => entry.success), [false, true]);
  assert.equal(outcomes.every((entry) => entry.providerId === "retry-provider"), true);
  assert.equal(outcomes.every((entry) => entry.companyId === "c1"), true);
  assert.equal(outcomes.every((entry) => entry.lane === "inline_reflex"), true);
});

test("Runtime falls through provider candidates and returns a controlled failure when all fail", async () => {
  const outcomes: Array<{
    providerId: string;
    companyId: string;
    lane: string;
    success: boolean;
    latencyMs: number;
  }> = [];
  const resolver: ProviderResolver = {
    resolveCandidates: () => [
      {
        id: "primary-provider",
        vendor: "approved-cloud",
        providerClass: "cloud",
        region: "us",
        supportedLanes: ["inline_reflex", "local_fast", "local_strong", "codex"],
        capabilities: ["general"],
        priority: 0,
        supports: () => true,
        async execute() {
          throw new Error("primary down");
        },
      },
      {
        id: "secondary-provider",
        vendor: "approved-cloud",
        providerClass: "cloud",
        region: "us",
        supportedLanes: ["inline_reflex", "local_fast", "local_strong", "codex"],
        capabilities: ["general"],
        priority: 0,
        supports: () => true,
        async execute() {
          throw new Error("secondary down");
        },
      },
    ],
    recordExecution: (outcome) => {
      outcomes.push(outcome);
    },
  };
  const runtime = new Runtime(resolver, {
    CHIPOS_PROVIDER_MAX_ATTEMPTS: "1",
    CHIPOS_PROVIDER_BACKOFF_MS: "0",
  });

  const result = await runtime.execute("task_fail", request(), plan());
  assert.equal(result.success, false);
  assert.match(result.output, /primary-provider attempt 1: primary down/);
  assert.match(result.output, /secondary-provider attempt 1: secondary down/);
  assert.deepEqual(
    outcomes.map((entry) => `${entry.providerId}:${entry.success}`),
    ["primary-provider:false", "secondary-provider:false"]
  );
});

test("Runtime prefers explicit override candidates before registry resolution", async () => {
  let registryCalls = 0;
  const resolver: ProviderResolver = {
    resolveCandidates: () => {
      registryCalls += 1;
      return [
        {
          id: "registry-provider",
          vendor: "approved-cloud",
          providerClass: "cloud",
          region: "us",
          supportedLanes: ["inline_reflex", "local_fast", "local_strong", "codex"],
          capabilities: ["general"],
          priority: 0,
          supports: () => true,
          async execute() {
            return {
              provider: "registry-provider",
              model: "registry-model",
              summary: "registry",
              output: "registry-output",
            };
          },
        },
      ];
    },
    recordExecution: () => {
      // noop
    },
  };
  const runtime = new Runtime(resolver, {
    CHIPOS_PROVIDER_MAX_ATTEMPTS: "1",
    CHIPOS_PROVIDER_BACKOFF_MS: "0",
  });

  const result = await runtime.execute("task_override", request(), plan(), {
    candidateOverride: [
      {
        id: "managed-engine-provider",
        vendor: "openai",
        providerClass: "cloud",
        region: "global",
        supportedLanes: ["inline_reflex", "local_fast", "local_strong", "codex"],
        capabilities: ["general", "coding"],
        priority: 100,
        supports: () => true,
        async execute() {
          return {
            provider: "managed-engine-provider",
            model: "managed-model",
            summary: "managed",
            output: "managed-output",
          };
        },
      },
    ],
  });

  assert.equal(result.success, true);
  assert.equal(result.provider, "managed-engine-provider");
  assert.equal(result.output, "managed-output");
  assert.equal(registryCalls, 0);
});

test("Runtime passes recalled memory notes into the provider request", async () => {
  let seenRequest: ProviderRequest | null = null;
  const resolver: ProviderResolver = {
    resolveCandidates: () => [
      {
        id: "recall-provider",
        vendor: "approved-cloud",
        providerClass: "cloud",
        region: "us",
        supportedLanes: ["inline_reflex", "local_fast", "local_strong", "codex"],
        capabilities: ["general"],
        priority: 0,
        supports: () => true,
        async execute(input) {
          seenRequest = input;
          return {
            provider: "recall-provider",
            model: "recall-model",
            summary: "recalled",
            output: "recalled-output",
          };
        },
      },
    ],
    recordExecution: () => {
      // noop
    },
  };
  const runtime = new Runtime(resolver, {
    CHIPOS_PROVIDER_MAX_ATTEMPTS: "1",
    CHIPOS_PROVIDER_BACKOFF_MS: "0",
  });
  const taskPlan = plan();

  const result = await runtime.execute("task_recall", request(), taskPlan, {
    retrieval: {
      plan: taskPlan.retrieval,
      nodes: [],
      experiences: [],
      playbooks: [],
      recallNotes: ["Promoted playbook for browser.browser_open_site: Use the known browser path first."],
    },
  });

  assert.equal(result.success, true);
  if (!seenRequest) {
    assert.fail("Expected the provider request to be captured.");
  }
  const observedRequest = seenRequest as ProviderRequest;
  assert.deepEqual(observedRequest.recallNotes, [
    "Promoted playbook for browser.browser_open_site: Use the known browser path first.",
  ]);
});

test("Runtime forwards worker session context to the provider request", async () => {
  const observedRequests: ProviderRequest[] = [];
  const resolver: ProviderResolver = {
    resolveCandidates: () => [
      {
        id: "session-aware-provider",
        vendor: "approved-cloud",
        providerClass: "cloud",
        region: "us",
        supportedLanes: ["inline_reflex", "local_fast", "local_strong", "codex"],
        capabilities: ["general"],
        priority: 0,
        supports: () => true,
        async execute(request) {
          observedRequests.push(request);
          return {
            provider: "session-aware-provider",
            model: "session-model",
            summary: "session-aware",
            output: "session-output",
            backendSessionId: "remote_thread_1",
          };
        },
      },
    ],
    recordExecution: () => {
      // noop
    },
  };
  const runtime = new Runtime(resolver, {
    CHIPOS_PROVIDER_MAX_ATTEMPTS: "1",
    CHIPOS_PROVIDER_BACKOFF_MS: "0",
  });

  const result = await runtime.execute("task_session", request(), plan(), {
    workerSession: {
      workerSessionId: "worker_1",
      backendSessionId: "codex_session_1",
      companyId: "c1",
      workspaceId: "w1",
      channelId: "channel_1",
      projectId: "project_1",
      backend: "codex",
      engineId: "engine_1",
      previousWorkerSessionId: "worker_0",
      status: "active",
      rolloverCount: 1,
      handoffSummary: "Carry over the onboarding context.",
      createdAt: "2026-04-01T00:00:00.000Z",
      updatedAt: "2026-04-01T00:00:00.000Z",
    },
  });

  assert.equal(result.success, true);
  assert.equal(result.backendSessionId, "remote_thread_1");
  const observedRequest = observedRequests[0];
  assert.ok(observedRequest);
  assert.equal(observedRequest.workerSessionId, "worker_1");
  assert.equal(observedRequest.backendSessionId, "codex_session_1");
  assert.equal(observedRequest.previousWorkerSessionId, "worker_0");
  assert.equal(observedRequest.handoffSummary, "Carry over the onboarding context.");
});
