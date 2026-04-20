import test from "node:test";
import assert from "node:assert/strict";
import { ProviderRegistry, verifyPrimaryEngineCredential } from "./providers.js";
import type { ProviderRequest } from "./contracts.js";

function baseRequest(overrides: Partial<ProviderRequest> = {}): ProviderRequest {
  return {
    taskId: "task_1",
    prompt: "Summarize this workflow update.",
    company: { companyId: "c1", name: "ChipOS Labs" },
    workspace: { workspaceId: "w1", companyId: "c1", name: "Ops" },
    actor: { actorId: "a1", workspaceId: "w1", name: "Founder", role: "owner", isOwner: true },
    lane: "local_fast",
    dataClassification: "internal",
    policyDecision: {
      providerClass: "cloud",
      providerRegion: "us",
      enforcedBy: "default_cloud_policy",
      requiresHumanReview: false,
      reasonCode: "cloud_execution_allowed",
    },
    approvedCloudVendors: ["approved-cloud"],
    ...overrides,
  };
}

test("ProviderRegistry uses configured HTTP providers when available", async () => {
  let capturedUrl = "";
  let capturedAuth = "";
  const registry = new ProviderRegistry({
    env: {
      CHIPOS_ALLOW_MOCK_PROVIDERS: "0",
      CHIPOS_CLOUD_BASE_URL: "https://example.test/v1",
      CHIPOS_CLOUD_MODEL: "gpt-4.1-mini",
      CHIPOS_CLOUD_API_KEY: "secret",
      CHIPOS_CLOUD_VENDOR: "approved-cloud",
      CHIPOS_CLOUD_ID: "cloud-http",
    },
    fetchImpl: (async (input, init) => {
      capturedUrl = String(input);
      capturedAuth = String((init?.headers as Record<string, string>)?.authorization || "");
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: "Configured provider reply" } }],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }) as typeof fetch,
  });

  const provider = registry.resolve(baseRequest());
  const result = await provider.execute(baseRequest());

  assert.equal(provider.id, "cloud-http");
  assert.equal(result.output, "Configured provider reply");
  assert.equal(capturedUrl, "https://example.test/v1/chat/completions");
  assert.equal(capturedAuth, "Bearer secret");
});

test("ProviderRegistry supports the native OpenAI Responses API driver", async () => {
  let capturedUrl = "";
  let capturedAuth = "";
  let capturedBody: Record<string, unknown> | null = null;
  const registry = new ProviderRegistry({
    env: {
      CHIPOS_ALLOW_MOCK_PROVIDERS: "0",
      CHIPOS_CLOUD_VENDOR: "openai",
      CHIPOS_CLOUD_MODEL: "gpt-5.4-mini",
      CHIPOS_CLOUD_API_KEY: "openai-secret",
      CHIPOS_CLOUD_ID: "openai-native",
    },
    fetchImpl: (async (input, init) => {
      capturedUrl = String(input);
      capturedAuth = String((init?.headers as Record<string, string>)?.authorization || "");
      capturedBody = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          output_text: "OpenAI native reply",
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }) as typeof fetch,
  });

  const provider = registry.resolve(
    baseRequest({
      approvedCloudVendors: ["openai"],
    })
  );
  const result = await provider.execute(
    baseRequest({
      approvedCloudVendors: ["openai"],
    })
  );

  assert.equal(provider.id, "openai-native");
  assert.equal(result.output, "OpenAI native reply");
  assert.equal(capturedUrl, "https://api.openai.com/v1/responses");
  assert.equal(capturedAuth, "Bearer openai-secret");
  assert.ok(capturedBody);
  assert.equal((capturedBody as Record<string, unknown>).model, "gpt-5.4-mini");
  assert.equal(typeof (capturedBody as Record<string, unknown>).instructions, "string");
  assert.equal((capturedBody as Record<string, unknown>).input, "Summarize this workflow update.");
});

test("ProviderRegistry supports the native Anthropic Messages API driver", async () => {
  let capturedUrl = "";
  let capturedApiKey = "";
  let capturedVersion = "";
  let capturedBody: Record<string, unknown> | null = null;
  const registry = new ProviderRegistry({
    env: {
      CHIPOS_ALLOW_MOCK_PROVIDERS: "0",
      CHIPOS_CLOUD_VENDOR: "anthropic",
      CHIPOS_CLOUD_MODEL: "claude-sonnet-4-5",
      CHIPOS_CLOUD_API_KEY: "anthropic-secret",
      CHIPOS_CLOUD_ID: "anthropic-native",
      CHIPOS_CLOUD_MAX_TOKENS: "2048",
    },
    fetchImpl: (async (input, init) => {
      capturedUrl = String(input);
      const headers = init?.headers as Record<string, string>;
      capturedApiKey = String(headers?.["x-api-key"] || "");
      capturedVersion = String(headers?.["anthropic-version"] || "");
      capturedBody = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          content: [{ type: "text", text: "Anthropic native reply" }],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }) as typeof fetch,
  });

  const provider = registry.resolve(
    baseRequest({
      approvedCloudVendors: ["anthropic"],
    })
  );
  const result = await provider.execute(
    baseRequest({
      approvedCloudVendors: ["anthropic"],
    })
  );

  assert.equal(provider.id, "anthropic-native");
  assert.equal(result.output, "Anthropic native reply");
  assert.equal(capturedUrl, "https://api.anthropic.com/v1/messages");
  assert.equal(capturedApiKey, "anthropic-secret");
  assert.equal(capturedVersion, "2023-06-01");
  assert.ok(capturedBody);
  assert.equal((capturedBody as Record<string, unknown>).model, "claude-sonnet-4-5");
  assert.equal((capturedBody as Record<string, unknown>).max_tokens, 2048);
  assert.equal(typeof (capturedBody as Record<string, unknown>).system, "string");
  assert.deepEqual((capturedBody as Record<string, unknown>).messages, [
    {
      role: "user",
      content: "Summarize this workflow update.",
    },
  ]);
});

test("verifyPrimaryEngineCredential probes the OpenAI-native engine path", async () => {
  let capturedUrl = "";
  let capturedAuth = "";
  const verified = await verifyPrimaryEngineCredential({
    installerFlavor: "codex",
    apiKey: "openai-secret",
    fetchImpl: (async (input, init) => {
      capturedUrl = String(input);
      capturedAuth = String((init?.headers as Record<string, string>)?.authorization || "");
      return new Response(
        JSON.stringify({
          output_text: "ENGINE_OK",
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }) as typeof fetch,
  });

  assert.equal(verified.installerFlavor, "codex");
  assert.equal(verified.vendor, "openai");
  assert.equal(verified.model, "gpt-5.4-mini");
  assert.equal(verified.output, "ENGINE_OK");
  assert.equal(capturedUrl, "https://api.openai.com/v1/responses");
  assert.equal(capturedAuth, "Bearer openai-secret");
});

test("ProviderRegistry supports the native Ollama chat driver for local execution", async () => {
  let capturedUrl = "";
  let capturedBody: Record<string, unknown> | null = null;
  const registry = new ProviderRegistry({
    env: {
      CHIPOS_ALLOW_MOCK_PROVIDERS: "0",
      CHIPOS_LOCAL_VENDOR: "ollama",
      CHIPOS_LOCAL_MODEL: "qwen3:8b",
      CHIPOS_LOCAL_ID: "ollama-local",
      CHIPOS_LOCAL_REGION: "device",
    },
    fetchImpl: (async (input, init) => {
      capturedUrl = String(input);
      capturedBody = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          message: {
            content: "Ollama local reply",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }) as typeof fetch,
  });

  const request = baseRequest({
    lane: "local_model",
    policyDecision: {
      providerClass: "local",
      providerRegion: "device",
      enforcedBy: "local_required",
      requiresHumanReview: false,
      reasonCode: "local_execution_required",
    },
    approvedCloudVendors: [],
  });

  const provider = registry.resolve(request);
  const result = await provider.execute(request);

  assert.equal(provider.id, "ollama-local");
  assert.equal(result.output, "Ollama local reply");
  assert.equal(capturedUrl, "http://127.0.0.1:11434/api/chat");
  assert.ok(capturedBody);
  assert.equal((capturedBody as Record<string, unknown>).model, "qwen3:8b");
  assert.equal((capturedBody as Record<string, unknown>).stream, false);
  assert.deepEqual((capturedBody as Record<string, unknown>).messages, [
    {
      role: "system",
      content: `You are ChipOS, the governed company intelligence layer.
Company: ChipOS Labs
Workspace: Ops
Actor: Founder (owner)
Execution lane: local_model
Data classification: internal
Policy reason: local_execution_required
Respond with a concise operational answer suitable for an enterprise workflow.`,
    },
    {
      role: "user",
      content: "Summarize this workflow update.",
    },
  ]);
});

test("ProviderRegistry can derive real local fast and strong providers from builtin local runtime env", () => {
  const registry = new ProviderRegistry({
    env: {
      CHIPOS_ALLOW_MOCK_PROVIDERS: "0",
      CHIPOS_LOCAL_PROVIDER_READY: "1",
      CHIPOS_LOCAL_VENDOR: "ollama",
      CHIPOS_LOCAL_SMALL_MODEL: "qwen3:8b",
      CHIPOS_LOCAL_STRONG_MODEL: "qwen3:30b",
      CHIPOS_LOCAL_REGION: "device",
    },
  });

  const fast = registry.resolve(
    baseRequest({
      lane: "local_fast",
      policyDecision: {
        providerClass: "local",
        providerRegion: "device",
        enforcedBy: "installed_local_model_preferred",
        requiresHumanReview: false,
        reasonCode: "installed_local_model_preferred",
      },
      approvedCloudVendors: [],
    })
  );
  const strong = registry.resolve(
    baseRequest({
      lane: "local_model",
      policyDecision: {
        providerClass: "local",
        providerRegion: "device",
        enforcedBy: "installed_local_model_preferred",
        requiresHumanReview: false,
        reasonCode: "installed_local_model_preferred",
      },
      approvedCloudVendors: [],
    })
  );

  assert.equal(fast.id, "ollama-local-fast");
  assert.equal(strong.id, "ollama-local-strong");
});

test("ProviderRegistry lets the default local provider serve workflow_tool lanes", () => {
  const registry = new ProviderRegistry({
    env: {
      CHIPOS_ALLOW_MOCK_PROVIDERS: "0",
      CHIPOS_LOCAL_VENDOR: "ollama",
      CHIPOS_LOCAL_MODEL: "qwen3:8b",
      CHIPOS_LOCAL_ID: "ollama-local",
      CHIPOS_LOCAL_REGION: "device",
    },
  });

  const request = baseRequest({
    lane: "workflow_tool",
    policyDecision: {
      providerClass: "local",
      providerRegion: "device",
      enforcedBy: "installed_local_model_preferred",
      requiresHumanReview: false,
      reasonCode: "installed_local_model_preferred",
    },
    approvedCloudVendors: [],
  });

  const provider = registry.resolve(request);
  assert.equal(provider.id, "ollama-local");
});

test("ProviderRegistry can load multiple providers and prefer coding-capable cloud providers for codex lane", () => {
  const registry = new ProviderRegistry({
    env: {
      CHIPOS_ALLOW_MOCK_PROVIDERS: "0",
      CHIPOS_PROVIDERS_JSON: JSON.stringify([
        {
          id: "anthropic-general",
          vendor: "anthropic",
          driver: "anthropic_messages",
          providerClass: "cloud",
          model: "claude-sonnet-4-5",
          apiKey: "anthropic-secret",
          supportedLanes: ["inline_reflex", "local_fast", "local_strong"],
          capabilities: ["general", "reasoning"],
          priority: 1,
        },
        {
          id: "openai-coder",
          vendor: "openai",
          driver: "openai_responses",
          providerClass: "cloud",
          model: "gpt-5.4-mini",
          apiKey: "openai-secret",
          supportedLanes: ["inline_reflex", "local_fast", "local_strong", "codex"],
          capabilities: ["general", "reasoning", "coding"],
          priority: 2,
        },
      ]),
    },
  });

  const request = baseRequest({
    lane: "codex",
    approvedCloudVendors: ["openai", "anthropic"],
  });

  const candidates = registry.resolveCandidates(request);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0]?.id, "openai-coder");
  assert.equal(registry.resolve(request).id, "openai-coder");
});

test("ProviderRegistry can load multiple local providers and prefer privacy-native local model lanes", () => {
  const registry = new ProviderRegistry({
    env: {
      CHIPOS_ALLOW_MOCK_PROVIDERS: "0",
      CHIPOS_PROVIDERS_JSON: JSON.stringify([
        {
          id: "generic-local",
          vendor: "local-runtime",
          driver: "openai_compatible",
          providerClass: "local",
          baseUrl: "http://127.0.0.1:9998/v1",
          model: "generic-local-model",
          supportedLanes: ["local_fast"],
          capabilities: ["general"],
          priority: 0,
        },
        {
          id: "ollama-private",
          vendor: "ollama",
          driver: "ollama_chat",
          providerClass: "local",
          model: "qwen3:8b",
          supportedLanes: ["local_fast", "local_model"],
          capabilities: ["general", "local_private", "low_latency"],
          priority: 1,
        },
      ]),
    },
  });

  const request = baseRequest({
    lane: "local_model",
    policyDecision: {
      providerClass: "local",
      providerRegion: "device",
      enforcedBy: "local_required",
      requiresHumanReview: false,
      reasonCode: "local_execution_required",
    },
    approvedCloudVendors: [],
  });

  const candidates = registry.resolveCandidates(request);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0]?.id, "ollama-private");
});

test("ProviderRegistry uses tenant- and lane-specific telemetry to improve future ranking", () => {
  const registry = new ProviderRegistry({
    env: {
      CHIPOS_ALLOW_MOCK_PROVIDERS: "0",
      CHIPOS_PROVIDERS_JSON: JSON.stringify([
        {
          id: "cloud-fast",
          vendor: "openai",
          driver: "openai_responses",
          providerClass: "cloud",
          model: "gpt-5.4-mini",
          apiKey: "openai-secret",
          supportedLanes: ["inline_reflex", "local_fast", "codex"],
          capabilities: ["general", "low_latency", "coding"],
          priority: 0,
        },
        {
          id: "cloud-reliable",
          vendor: "anthropic",
          driver: "anthropic_messages",
          providerClass: "cloud",
          model: "claude-sonnet-4-5",
          apiKey: "anthropic-secret",
          supportedLanes: ["inline_reflex", "local_fast"],
          capabilities: ["general", "reasoning"],
          priority: 0,
        },
      ]),
    },
  });

  const request = baseRequest({
    lane: "inline_reflex",
    approvedCloudVendors: ["openai", "anthropic"],
  });

  const before = registry.resolveCandidates(request);
  assert.equal(before.length, 2);
  assert.equal(before[0]?.id, "cloud-fast");

  registry.recordExecution({
    providerId: "cloud-fast",
    companyId: "c1",
    lane: "inline_reflex",
    success: false,
    latencyMs: 1500,
  });
  registry.recordExecution({
    providerId: "cloud-fast",
    companyId: "c1",
    lane: "inline_reflex",
    success: false,
    latencyMs: 2000,
  });
  registry.recordExecution({
    providerId: "cloud-reliable",
    companyId: "c1",
    lane: "inline_reflex",
    success: true,
    latencyMs: 700,
  });
  registry.recordExecution({
    providerId: "cloud-reliable",
    companyId: "c1",
    lane: "inline_reflex",
    success: true,
    latencyMs: 900,
  });
  registry.recordExecution({
    providerId: "cloud-fast",
    companyId: "c2",
    lane: "inline_reflex",
    success: true,
    latencyMs: 250,
  });
  registry.recordExecution({
    providerId: "cloud-fast",
    companyId: "c2",
    lane: "inline_reflex",
    success: true,
    latencyMs: 300,
  });
  registry.recordExecution({
    providerId: "cloud-reliable",
    companyId: "c2",
    lane: "inline_reflex",
    success: false,
    latencyMs: 1800,
  });
  registry.recordExecution({
    providerId: "cloud-reliable",
    companyId: "c2",
    lane: "inline_reflex",
    success: false,
    latencyMs: 2200,
  });

  const codexRequest = baseRequest({
    lane: "codex",
    approvedCloudVendors: ["openai", "anthropic"],
  });
  const codexCandidates = registry.resolveCandidates(codexRequest);
  assert.equal(codexCandidates.length, 1);
  assert.equal(codexCandidates[0]?.id, "cloud-fast");

  const after = registry.resolveCandidates(request);
  assert.equal(after[0]?.id, "cloud-reliable");
  const otherCompany = registry.resolveCandidates(
    baseRequest({
      company: { companyId: "c2", name: "Other Co" },
      workspace: { workspaceId: "w2", companyId: "c2", name: "Ops" },
      actor: { actorId: "a2", workspaceId: "w2", name: "Founder", role: "owner", isOwner: true },
      lane: "inline_reflex",
      approvedCloudVendors: ["openai", "anthropic"],
    })
  );
  assert.equal(otherCompany[0]?.id, "cloud-fast");

  assert.equal(registry.listTelemetry()[0]?.providerId, "cloud-fast");
  assert.equal(registry.listTelemetry()[0]?.lanes.inline_reflex?.successCount, 2);
  assert.equal(registry.listTelemetry()[0]?.companies.c2?.lanes.inline_reflex?.successCount, 2);
  const reliableTelemetry = registry.listTelemetry().find((entry) => entry.providerId === "cloud-reliable");
  assert.equal(reliableTelemetry?.companies.c1?.lanes.inline_reflex?.successCount, 2);
});

test("ProviderRegistry respects approved cloud vendor allowlists", () => {
  const registry = new ProviderRegistry({
    env: {
      CHIPOS_ALLOW_MOCK_PROVIDERS: "0",
      CHIPOS_CLOUD_BASE_URL: "https://example.test/v1",
      CHIPOS_CLOUD_MODEL: "gpt-4.1-mini",
      CHIPOS_CLOUD_VENDOR: "openai",
    },
  });

  assert.throws(
    () =>
      registry.resolve(
        baseRequest({
          approvedCloudVendors: ["approved-cloud"],
        })
      ),
    /Allowed vendors: approved-cloud/
  );
});

test("ProviderRegistry fails closed in production-style mode without configured providers", () => {
  const registry = new ProviderRegistry({
    env: {
      NODE_ENV: "production",
      CHIPOS_ALLOW_MOCK_PROVIDERS: "0",
    },
  });

  assert.throws(() => registry.resolve(baseRequest()), /No provider available for cloud execution/);
});
