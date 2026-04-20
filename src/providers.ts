import crypto from "node:crypto";
import type {
  InstallerFlavor,
  LaneName,
  ProviderClass,
  EngineVerificationResult,
  ProviderRequest,
  ProviderResponse,
  ProviderTelemetrySlice,
  ProviderTelemetry,
} from "./contracts.js";

type EnvSource = Record<string, string | undefined>;
type FetchLike = typeof fetch;
type ProviderDriver =
  | "openai_compatible"
  | "openai_responses"
  | "anthropic_messages"
  | "ollama_chat";
type ProviderCapability =
  | "general"
  | "reasoning"
  | "coding"
  | "low_latency"
  | "local_private";

const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_TOKENS = 1024;
const ALL_LANES: LaneName[] = [
  "inline_reflex",
  "local_fast",
  "local_strong",
  "workflow_tool",
  "codex",
  "local_model",
];

export interface ModelProvider {
  id: string;
  vendor: string;
  providerClass: ProviderClass;
  region: string;
  supportedLanes: LaneName[];
  capabilities: ProviderCapability[];
  priority: number;
  supports(request: ProviderRequest): boolean;
  execute(request: ProviderRequest): Promise<ProviderResponse>;
}

export interface ProviderResolver {
  resolveCandidates(request: ProviderRequest): ModelProvider[];
  recordExecution(outcome: ProviderExecutionOutcome): void;
}

export interface ProviderExecutionOutcome {
  providerId: string;
  companyId: string;
  lane: LaneName;
  success: boolean;
  latencyMs: number;
}

export interface EngineVerificationInput {
  installerFlavor: InstallerFlavor;
  apiKey: string;
  companyId?: string;
  accountLabel?: string;
  env?: EnvSource;
  fetchImpl?: FetchLike;
}

export interface ManagedEngineProviderInput {
  engineId: string;
  installerFlavor: InstallerFlavor;
  apiKey: string;
  env?: EnvSource;
  fetchImpl?: FetchLike;
}

interface HttpProviderConfig {
  id: string;
  vendor: string;
  driver: ProviderDriver;
  providerClass: ProviderClass;
  region: string;
  baseUrl: string;
  apiKey?: string;
  model: string;
  timeoutMs: number;
  maxTokens: number;
  supportedLanes: LaneName[];
  capabilities: ProviderCapability[];
  priority: number;
}

interface ProviderConfigSeed {
  id?: string;
  vendor?: string;
  driver?: string;
  providerClass: ProviderClass;
  region?: string;
  baseUrl?: string;
  apiKey?: string;
  model: string;
  timeoutMs?: number;
  maxTokens?: number;
  supportedLanes?: string | string[];
  capabilities?: string | string[];
  priority?: number;
}

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

function allowMockProviders(env: EnvSource): boolean {
  if (env.CHIPOS_ALLOW_MOCK_PROVIDERS !== undefined) {
    return env.CHIPOS_ALLOW_MOCK_PROVIDERS === "1";
  }
  return env.NODE_ENV !== "production";
}

function parseTimeout(value: string | undefined): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1000 || parsed > 300_000) {
    return DEFAULT_TIMEOUT_MS;
  }
  return parsed;
}

function parseMaxTokens(value: string | undefined): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 64 || parsed > 32_000) {
    return DEFAULT_MAX_TOKENS;
  }
  return Math.floor(parsed);
}

function parsePriority(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed < -100 || parsed > 100) return 0;
  return Math.floor(parsed);
}

function normalizeDriver(value: string | undefined): ProviderDriver | null {
  if (!value) return null;
  return value === "openai_responses" ||
    value === "anthropic_messages" ||
    value === "openai_compatible" ||
    value === "ollama_chat"
    ? value
    : null;
}

function inferDriver(value: string | undefined, vendor: string | undefined): ProviderDriver {
  const normalized = normalizeDriver(value?.trim().toLowerCase());
  if (normalized) return normalized;
  if (vendor === "openai") return "openai_responses";
  if (vendor === "anthropic") return "anthropic_messages";
  if (vendor === "ollama") return "ollama_chat";
  return "openai_compatible";
}

function inferVendor(
  explicitVendor: string | undefined,
  driver: ProviderDriver,
  providerClass: ProviderClass
): string {
  if (explicitVendor) return explicitVendor;
  if (driver === "openai_responses") return "openai";
  if (driver === "anthropic_messages") return "anthropic";
  if (driver === "ollama_chat") return "ollama";
  return providerClass === "cloud" ? "approved-cloud" : `${providerClass}-runtime`;
}

function inferBaseUrl(explicitBaseUrl: string | undefined, driver: ProviderDriver): string {
  if (explicitBaseUrl) return explicitBaseUrl;
  if (driver === "openai_responses") return "https://api.openai.com/v1";
  if (driver === "anthropic_messages") return "https://api.anthropic.com";
  if (driver === "ollama_chat") return "http://127.0.0.1:11434";
  return "";
}

function parseLaneList(value: string | string[] | undefined): LaneName[] {
  const raw = Array.isArray(value)
    ? value
    : String(value || "")
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean);
  const lanes = raw.filter((entry): entry is LaneName => ALL_LANES.includes(entry as LaneName));
  return lanes.length ? lanes : [];
}

function parseCapabilityList(value: string | string[] | undefined): ProviderCapability[] {
  const allowed: ProviderCapability[] = ["general", "reasoning", "coding", "low_latency", "local_private"];
  const raw = Array.isArray(value)
    ? value
    : String(value || "")
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean);
  const capabilities = raw.filter(
    (entry): entry is ProviderCapability => allowed.includes(entry as ProviderCapability)
  );
  return capabilities.length ? capabilities : [];
}

function defaultSupportedLanes(
  driver: ProviderDriver,
  providerClass: ProviderClass
): LaneName[] {
  if (driver === "openai_responses") return ["inline_reflex", "local_fast", "local_strong", "codex"];
  if (driver === "anthropic_messages") return ["inline_reflex", "local_fast", "local_strong"];
  if (driver === "ollama_chat") return ["local_fast", "local_strong", "workflow_tool", "local_model", "codex"];
  return providerClass === "local"
    ? ["local_fast", "local_strong", "workflow_tool", "local_model", "codex"]
    : ["inline_reflex", "local_fast", "local_strong", "codex"];
}

function defaultCapabilities(
  driver: ProviderDriver,
  providerClass: ProviderClass
): ProviderCapability[] {
  if (driver === "openai_responses") return ["general", "reasoning", "coding"];
  if (driver === "anthropic_messages") return ["general", "reasoning"];
  if (driver === "ollama_chat") return ["general", "low_latency", "local_private"];
  return providerClass === "local"
    ? ["general", "local_private"]
    : ["general"];
}

function scoreProvider(provider: ModelProvider, request: ProviderRequest): number {
  let score = provider.priority;
  if (provider.supportedLanes.includes(request.lane)) score += 5;
  if (request.lane === "codex" && provider.capabilities.includes("coding")) score += 6;
  if (request.lane === "local_model" && provider.capabilities.includes("local_private")) score += 5;
  if (request.lane === "local_model" && provider.capabilities.includes("reasoning")) score += 2;
  if (request.lane === "local_model" && provider.capabilities.includes("coding")) score += 1;
  if (request.lane === "inline_reflex" && provider.capabilities.includes("low_latency")) score += 3;
  if (request.lane === "local_fast" && provider.capabilities.includes("low_latency")) score += 2;
  if (request.dataClassification === "restricted" && provider.capabilities.includes("local_private")) score += 2;
  if (request.dataClassification === "confidential" && provider.capabilities.includes("local_private")) score += 1;
  if (provider.capabilities.includes("reasoning")) score += 1;
  return score;
}

function nowIso(): string {
  return new Date().toISOString();
}

function verificationBaseUrl(installerFlavor: InstallerFlavor, env: EnvSource): string {
  if (installerFlavor === "claude") {
    return (
      env.CHIPOS_ENGINE_VERIFY_ANTHROPIC_BASE_URL?.trim() ||
      env.CHIPOS_ANTHROPIC_BASE_URL?.trim() ||
      "https://api.anthropic.com"
    );
  }
  return (
    env.CHIPOS_ENGINE_VERIFY_OPENAI_BASE_URL?.trim() ||
    env.CHIPOS_OPENAI_BASE_URL?.trim() ||
    "https://api.openai.com/v1"
  );
}

function verificationModel(installerFlavor: InstallerFlavor, env: EnvSource): string {
  if (installerFlavor === "claude") {
    return env.CHIPOS_ENGINE_VERIFY_ANTHROPIC_MODEL?.trim() || "claude-sonnet-4-5";
  }
  return env.CHIPOS_ENGINE_VERIFY_OPENAI_MODEL?.trim() || "gpt-5.4-mini";
}

function runtimeBaseUrl(installerFlavor: InstallerFlavor, env: EnvSource): string {
  if (installerFlavor === "claude") {
    return (
      env.CHIPOS_ENGINE_RUNTIME_ANTHROPIC_BASE_URL?.trim() ||
      verificationBaseUrl(installerFlavor, env)
    );
  }
  return (
    env.CHIPOS_ENGINE_RUNTIME_OPENAI_BASE_URL?.trim() ||
    verificationBaseUrl(installerFlavor, env)
  );
}

function runtimeModel(installerFlavor: InstallerFlavor, env: EnvSource): string {
  if (installerFlavor === "claude") {
    return env.CHIPOS_ENGINE_RUNTIME_ANTHROPIC_MODEL?.trim() || verificationModel(installerFlavor, env);
  }
  return env.CHIPOS_ENGINE_RUNTIME_OPENAI_MODEL?.trim() || verificationModel(installerFlavor, env);
}

function nextTelemetrySlice(
  existing: ProviderTelemetrySlice | undefined,
  currentTime: string,
  success: boolean,
  latencyMs: number
): ProviderTelemetrySlice {
  return {
    totalAttempts: (existing?.totalAttempts || 0) + 1,
    successCount: (existing?.successCount || 0) + (success ? 1 : 0),
    failureCount: (existing?.failureCount || 0) + (success ? 0 : 1),
    totalLatencyMs: (existing?.totalLatencyMs || 0) + Math.max(0, Math.round(latencyMs)),
    lastUsedAt: currentTime,
    lastSuccessAt: success ? currentTime : existing?.lastSuccessAt,
    lastFailureAt: success ? existing?.lastFailureAt : currentTime,
  };
}

function telemetryScoreForSlice(stats: ProviderTelemetrySlice | undefined, request: ProviderRequest): number {
  if (!stats || stats.totalAttempts < 1) return 0;
  const successRate = stats.successCount / stats.totalAttempts;
  const avgLatencyMs = stats.totalLatencyMs / stats.totalAttempts;
  let score = 0;
  score += successRate * 8;
  score -= (1 - successRate) * 4;
  if (request.lane === "inline_reflex" || request.lane === "local_fast") {
    if (avgLatencyMs < 500) score += 3;
    else if (avgLatencyMs < 1_500) score += 1;
    else if (avgLatencyMs > 5_000) score -= 2;
  }
  if (request.lane === "codex" || request.lane === "local_model") {
    if (successRate > 0.9) score += 2;
  }
  return score;
}

function scoreTelemetry(telemetry: ProviderTelemetry | undefined, request: ProviderRequest): number {
  if (!telemetry) return 0;
  const companyStats = telemetry.companies?.[request.company.companyId];
  const companyLaneStats = companyStats?.lanes?.[request.lane];
  const laneStats = telemetry.lanes?.[request.lane];
  const companyLaneScore = telemetryScoreForSlice(companyLaneStats, request);
  const companyScore = telemetryScoreForSlice(companyStats, request);
  const laneScore = telemetryScoreForSlice(laneStats, request);
  const globalScore = telemetryScoreForSlice(telemetry, request);
  if (companyLaneStats && companyLaneStats.totalAttempts >= 1) {
    return companyLaneScore + companyScore * 0.35 + laneScore * 0.2 + globalScore * 0.1;
  }
  if (companyStats && companyStats.totalAttempts >= 1) {
    return companyScore + laneScore * 0.2 + globalScore * 0.15;
  }
  if (laneStats && laneStats.totalAttempts >= 1) {
    return laneScore + globalScore * 0.25;
  }
  return globalScore;
}

function buildSystemPrompt(request: ProviderRequest): string {
  const promptLines = [
    "You are ChipOS, the governed company intelligence layer.",
    `Company: ${request.company.name}`,
    `Workspace: ${request.workspace.name}`,
    `Actor: ${request.actor.name} (${request.actor.role})`,
    `Execution lane: ${request.lane}`,
    `Data classification: ${request.dataClassification}`,
    `Policy reason: ${request.policyDecision.reasonCode}`,
    "Respond with a concise operational answer suitable for an enterprise workflow.",
  ];
  if (request.recallNotes && request.recallNotes.length) {
    promptLines.push("Relevant recalled memory:");
    for (const note of request.recallNotes.slice(0, 6)) {
      promptLines.push(`- ${note}`);
    }
    promptLines.push("Use recalled memory only when it is directly relevant to the current task.");
  }
  return promptLines.join("\n");
}

function extractText(payload: unknown): string {
  if (typeof payload === "string") return payload;
  if (!payload || typeof payload !== "object") return "";
  const record = payload as Record<string, unknown>;

  if (typeof record.output_text === "string") return record.output_text;

  const topLevelMessage = record.message;
  if (topLevelMessage && typeof topLevelMessage === "object") {
    const messageRecord = topLevelMessage as Record<string, unknown>;
    if (typeof messageRecord.content === "string") return messageRecord.content;
  }

  const output = Array.isArray(record.output) ? record.output : [];
  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    const itemRecord = item as Record<string, unknown>;
    const content = Array.isArray(itemRecord.content) ? itemRecord.content : [];
    const text = content
      .map((entry) => {
        if (!entry || typeof entry !== "object") return "";
        const part = entry as Record<string, unknown>;
        if (typeof part.text === "string") return part.text;
        return "";
      })
      .filter(Boolean)
      .join("\n");
    if (text) return text;
  }

  const choices = Array.isArray(record.choices) ? record.choices : [];
  const firstChoice = choices[0] as Record<string, unknown> | undefined;
  const message = firstChoice?.message as Record<string, unknown> | undefined;
  const content = message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((entry) => {
        if (typeof entry === "string") return entry;
        if (!entry || typeof entry !== "object") return "";
        const part = entry as Record<string, unknown>;
        return typeof part.text === "string" ? part.text : "";
      })
      .filter(Boolean)
      .join("\n");
  }

  if (typeof record.content === "string") return record.content;
  if (Array.isArray(record.content)) {
    return record.content
      .map((entry) => {
        if (!entry || typeof entry !== "object") return "";
        const part = entry as Record<string, unknown>;
        return typeof part.text === "string" ? part.text : "";
      })
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

async function safeReadText(response: Response): Promise<string> {
  try {
    return await response.text();
  } catch {
    return "";
  }
}

abstract class BaseHttpProvider implements ModelProvider {
  readonly id: string;
  readonly vendor: string;
  readonly providerClass: ProviderClass;
  readonly region: string;
  readonly supportedLanes: LaneName[];
  readonly capabilities: ProviderCapability[];
  readonly priority: number;
  protected readonly apiKey?: string;
  protected readonly model: string;
  protected readonly timeoutMs: number;
  protected readonly fetchImpl: FetchLike;

  constructor(config: HttpProviderConfig, fetchImpl: FetchLike) {
    this.id = config.id;
    this.vendor = config.vendor;
    this.providerClass = config.providerClass;
    this.region = config.region;
    this.supportedLanes = [...config.supportedLanes];
    this.capabilities = [...config.capabilities];
    this.priority = config.priority;
    this.apiKey = config.apiKey;
    this.model = config.model;
    this.timeoutMs = config.timeoutMs;
    this.fetchImpl = fetchImpl;
  }

  supports(request: ProviderRequest): boolean {
    if (request.policyDecision.providerClass !== this.providerClass) return false;
    if (!this.supportedLanes.includes(request.lane)) return false;
    if (this.providerClass !== "cloud") return true;
    if (!request.approvedCloudVendors.length) return true;
    return request.approvedCloudVendors.includes(this.vendor) || request.approvedCloudVendors.includes(this.id);
  }

  protected async postJson(
    endpoint: string,
    input: {
      companyName: string;
      headers: Record<string, string>;
      body: Record<string, unknown>;
    }
  ): Promise<ProviderResponse> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(endpoint, {
        method: "POST",
        headers: input.headers,
        signal: controller.signal,
        body: JSON.stringify(input.body),
      });

      if (!response.ok) {
        const body = await safeReadText(response);
        throw new Error(`Provider ${this.id} returned ${response.status}: ${body || "no response body"}`);
      }

      const payload = (await response.json()) as unknown;
      const output = extractText(payload) || "The provider completed without returning text output.";
      return {
        provider: this.id,
        model: this.model,
        summary: `Prepared a ${this.providerClass} provider result for ${input.companyName}.`,
        output,
      };
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error(`Provider ${this.id} timed out after ${this.timeoutMs}ms`);
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  abstract execute(request: ProviderRequest): Promise<ProviderResponse>;
}

class OpenAICompatibleProvider extends BaseHttpProvider {
  private readonly endpoint: string;

  constructor(config: HttpProviderConfig, fetchImpl: FetchLike) {
    super(config, fetchImpl);
    this.endpoint = `${trimTrailingSlash(config.baseUrl)}/chat/completions`;
  }

  async execute(request: ProviderRequest): Promise<ProviderResponse> {
    return this.postJson(this.endpoint, {
      companyName: request.company.name,
      headers: {
        "content-type": "application/json",
        ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}),
      },
      body: {
        model: this.model,
        temperature: request.lane === "codex" ? 0.2 : 0.4,
        messages: [
          { role: "system", content: buildSystemPrompt(request) },
          { role: "user", content: request.prompt },
        ],
      },
    });
  }
}

class OpenAIResponsesProvider extends BaseHttpProvider {
  private readonly endpoint: string;

  constructor(config: HttpProviderConfig, fetchImpl: FetchLike) {
    super(config, fetchImpl);
    this.endpoint = `${trimTrailingSlash(config.baseUrl)}/responses`;
  }

  async execute(request: ProviderRequest): Promise<ProviderResponse> {
    return this.postJson(this.endpoint, {
      companyName: request.company.name,
      headers: {
        "content-type": "application/json",
        ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}),
      },
      body: {
        model: this.model,
        instructions: buildSystemPrompt(request),
        input: request.prompt,
      },
    });
  }
}

class AnthropicMessagesProvider extends BaseHttpProvider {
  private readonly endpoint: string;
  private readonly anthropicVersion = "2023-06-01";
  private readonly maxTokens: number;

  constructor(config: HttpProviderConfig, fetchImpl: FetchLike) {
    super(config, fetchImpl);
    this.endpoint = `${trimTrailingSlash(config.baseUrl)}/v1/messages`;
    this.maxTokens = config.maxTokens;
  }

  async execute(request: ProviderRequest): Promise<ProviderResponse> {
    return this.postJson(this.endpoint, {
      companyName: request.company.name,
      headers: {
        "content-type": "application/json",
        "anthropic-version": this.anthropicVersion,
        ...(this.apiKey ? { "x-api-key": this.apiKey } : {}),
      },
      body: {
        model: this.model,
        max_tokens: this.maxTokens,
        system: buildSystemPrompt(request),
        messages: [
          {
            role: "user",
            content: request.prompt,
          },
        ],
      },
    });
  }
}

class OllamaChatProvider extends BaseHttpProvider {
  private readonly endpoint: string;

  constructor(config: HttpProviderConfig, fetchImpl: FetchLike) {
    super(config, fetchImpl);
    this.endpoint = `${trimTrailingSlash(config.baseUrl)}/api/chat`;
  }

  async execute(request: ProviderRequest): Promise<ProviderResponse> {
    return this.postJson(this.endpoint, {
      companyName: request.company.name,
      headers: {
        "content-type": "application/json",
        ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}),
      },
      body: {
        model: this.model,
        stream: false,
        messages: [
          {
            role: "system",
            content: buildSystemPrompt(request),
          },
          {
            role: "user",
            content: request.prompt,
          },
        ],
      },
    });
  }
}

class MockProvider implements ModelProvider {
  readonly id: string;
  readonly vendor: string;
  readonly providerClass: ProviderClass;
  readonly region: string;
  readonly supportedLanes: LaneName[];
  readonly capabilities: ProviderCapability[];
  readonly priority: number;

  constructor(
    providerClass: ProviderClass,
    region: string,
    vendor: string,
    id: string,
    supportedLanes: LaneName[],
    capabilities: ProviderCapability[],
    priority = 0
  ) {
    this.providerClass = providerClass;
    this.region = region;
    this.vendor = vendor;
    this.id = id;
    this.supportedLanes = [...supportedLanes];
    this.capabilities = [...capabilities];
    this.priority = priority;
  }

  supports(request: ProviderRequest): boolean {
    if (request.policyDecision.providerClass !== this.providerClass) return false;
    if (!this.supportedLanes.includes(request.lane)) return false;
    if (this.providerClass !== "cloud") return true;
    if (!request.approvedCloudVendors.length) return true;
    return request.approvedCloudVendors.includes(this.vendor) || request.approvedCloudVendors.includes(this.id);
  }

  async execute(request: ProviderRequest): Promise<ProviderResponse> {
    const lower = request.prompt.toLowerCase();
    const tone = request.actor.isOwner ? "owner-led" : "operator-led";
    return {
      provider: this.id,
      model: request.lane === "codex" ? `${this.vendor}-coder` : `${this.vendor}-ops`,
      summary:
        lower.includes("code") && this.providerClass === "local"
          ? `Prepared a locally executed code-change plan for ${request.company.name}.`
          : `Prepared a governed ${tone} ${this.providerClass} result for ${request.company.name}.`,
      output: `Task ${request.taskId} used ${this.providerClass} execution in ${request.policyDecision.providerRegion} for ${request.company.name}. Prompt: ${request.prompt}`,
    };
  }
}

export async function verifyPrimaryEngineCredential(
  input: EngineVerificationInput
): Promise<EngineVerificationResult> {
  const env = input.env || process.env;
  const fetchImpl = input.fetchImpl || fetch;
  const installerFlavor = input.installerFlavor;
  const driver: ProviderDriver = installerFlavor === "claude" ? "anthropic_messages" : "openai_responses";
  const vendor = installerFlavor === "claude" ? "anthropic" : "openai";
  const config = buildHttpProviderConfig({
    id: `engine-verify-${installerFlavor}`,
    vendor,
    driver,
    providerClass: "cloud",
    region: "global",
    baseUrl: verificationBaseUrl(installerFlavor, env),
    apiKey: input.apiKey,
    model: verificationModel(installerFlavor, env),
    supportedLanes: ["codex"],
    capabilities: ["coding", "reasoning"],
    priority: 100,
  });

  if (!config) {
    throw new Error("Engine verification provider configuration is incomplete");
  }

  const provider =
    config.driver === "anthropic_messages"
      ? new AnthropicMessagesProvider(config, fetchImpl)
      : new OpenAIResponsesProvider(config, fetchImpl);

  const request: ProviderRequest = {
    taskId: `engine_verify_${crypto.randomBytes(16).toString("hex")}`,
    prompt: "Respond with ENGINE_OK.",
    company: {
      companyId: input.companyId || "engine_verification",
      name: "ChipOS Engine Verification",
    },
    workspace: {
      workspaceId: "engine_verification",
      companyId: input.companyId || "engine_verification",
      name: "Engine Verification",
    },
    actor: {
      actorId: "chipos_engine_probe",
      workspaceId: "engine_verification",
      name: input.accountLabel || "ChipOS",
      role: "system",
      isOwner: false,
    },
    lane: "codex",
    dataClassification: "internal",
    policyDecision: {
      providerClass: "cloud",
      providerRegion: config.region,
      enforcedBy: "engine_verification",
      requiresHumanReview: false,
      reasonCode: "engine_verification",
    },
    approvedCloudVendors: [vendor],
  };

  const response = await provider.execute(request);
  return {
    installerFlavor,
    vendor,
    model: config.model,
    checkedAt: nowIso(),
    output: response.output,
  };
}

export function buildManagedEngineProvider(input: ManagedEngineProviderInput): ModelProvider {
  const env = input.env || process.env;
  const fetchImpl = input.fetchImpl || fetch;
  const installerFlavor = input.installerFlavor;
  const driver: ProviderDriver = installerFlavor === "claude" ? "anthropic_messages" : "openai_responses";
  const vendor = installerFlavor === "claude" ? "anthropic" : "openai";
  const config = buildHttpProviderConfig({
    id: `managed-engine-${input.engineId}`,
    vendor,
    driver,
    providerClass: "cloud",
    region: "global",
    baseUrl: runtimeBaseUrl(installerFlavor, env),
    apiKey: input.apiKey,
    model: runtimeModel(installerFlavor, env),
    supportedLanes: ["inline_reflex", "local_fast", "local_strong", "codex"],
    capabilities: ["general", "reasoning", "coding"],
    priority: 100,
  });

  if (!config) {
    throw new Error("Managed engine provider configuration is incomplete");
  }

  return config.driver === "anthropic_messages"
    ? new AnthropicMessagesProvider(config, fetchImpl)
    : new OpenAIResponsesProvider(config, fetchImpl);
}

function buildHttpProviderConfig(seed: ProviderConfigSeed): HttpProviderConfig | null {
  const explicitVendor = seed.vendor?.trim();
  const driver = inferDriver(seed.driver, explicitVendor);
  const vendor = inferVendor(explicitVendor, driver, seed.providerClass);
  const baseUrl = inferBaseUrl(seed.baseUrl?.trim(), driver);
  if (!seed.model?.trim() || !baseUrl) return null;
  const supportedLanes = parseLaneList(seed.supportedLanes);
  const capabilities = parseCapabilityList(seed.capabilities);
  return {
    id: seed.id?.trim() || `${seed.providerClass}-${driver}`,
    vendor,
    driver,
    providerClass: seed.providerClass,
    region: seed.region?.trim() || (seed.providerClass === "local" ? "local" : seed.providerClass),
    baseUrl,
    apiKey: seed.apiKey?.trim() || undefined,
    model: seed.model.trim(),
    timeoutMs: parseTimeout(seed.timeoutMs === undefined ? undefined : String(seed.timeoutMs)),
    maxTokens: parseMaxTokens(seed.maxTokens === undefined ? undefined : String(seed.maxTokens)),
    supportedLanes: supportedLanes.length ? supportedLanes : defaultSupportedLanes(driver, seed.providerClass),
    capabilities: capabilities.length ? capabilities : defaultCapabilities(driver, seed.providerClass),
    priority: parsePriority(seed.priority),
  };
}

function readHttpProviderConfig(providerClass: ProviderClass, env: EnvSource): HttpProviderConfig | null {
  const prefix = `CHIPOS_${providerClass.toUpperCase()}_`;
  const model = env[`${prefix}MODEL`]?.trim();
  if (!model) return null;
  return buildHttpProviderConfig({
    id: env[`${prefix}ID`],
    vendor: env[`${prefix}VENDOR`],
    driver: env[`${prefix}DRIVER`],
    providerClass,
    region: env[`${prefix}REGION`],
    baseUrl: env[`${prefix}BASE_URL`],
    apiKey: env[`${prefix}API_KEY`],
    model,
    timeoutMs: env[`${prefix}TIMEOUT_MS`] ? Number(env[`${prefix}TIMEOUT_MS`]) : undefined,
    maxTokens: env[`${prefix}MAX_TOKENS`] ? Number(env[`${prefix}MAX_TOKENS`]) : undefined,
    supportedLanes: env[`${prefix}SUPPORTED_LANES`],
    capabilities: env[`${prefix}CAPABILITIES`],
    priority: env[`${prefix}PRIORITY`] ? Number(env[`${prefix}PRIORITY`]) : undefined,
  });
}

function builtinLocalProviderConfigs(env: EnvSource): HttpProviderConfig[] {
  const ready = env.CHIPOS_LOCAL_PROVIDER_READY === "1";
  const explicitSingleModel = env.CHIPOS_LOCAL_MODEL?.trim();
  const vendor = env.CHIPOS_LOCAL_VENDOR?.trim();
  if (explicitSingleModel) {
    const single = buildHttpProviderConfig({
      id: env.CHIPOS_LOCAL_ID,
      vendor,
      driver: env.CHIPOS_LOCAL_DRIVER,
      providerClass: "local",
      region: env.CHIPOS_LOCAL_REGION,
      baseUrl: env.CHIPOS_LOCAL_BASE_URL,
      apiKey: env.CHIPOS_LOCAL_API_KEY,
      model: explicitSingleModel,
      timeoutMs: env.CHIPOS_LOCAL_TIMEOUT_MS ? Number(env.CHIPOS_LOCAL_TIMEOUT_MS) : undefined,
      maxTokens: env.CHIPOS_LOCAL_MAX_TOKENS ? Number(env.CHIPOS_LOCAL_MAX_TOKENS) : undefined,
      supportedLanes: env.CHIPOS_LOCAL_SUPPORTED_LANES,
      capabilities: env.CHIPOS_LOCAL_CAPABILITIES,
      priority: env.CHIPOS_LOCAL_PRIORITY ? Number(env.CHIPOS_LOCAL_PRIORITY) : 2,
    });
    return single ? [single] : [];
  }
  if (!ready || !vendor) return [];
  const common = {
    vendor,
    driver: env.CHIPOS_LOCAL_DRIVER,
    providerClass: "local" as const,
    region: env.CHIPOS_LOCAL_REGION,
    baseUrl: env.CHIPOS_LOCAL_BASE_URL,
    apiKey: env.CHIPOS_LOCAL_API_KEY,
    timeoutMs: env.CHIPOS_LOCAL_TIMEOUT_MS ? Number(env.CHIPOS_LOCAL_TIMEOUT_MS) : undefined,
    maxTokens: env.CHIPOS_LOCAL_MAX_TOKENS ? Number(env.CHIPOS_LOCAL_MAX_TOKENS) : undefined,
  };
  const configs: HttpProviderConfig[] = [];
  const smallModel = env.CHIPOS_LOCAL_SMALL_MODEL?.trim();
  const strongModel = env.CHIPOS_LOCAL_STRONG_MODEL?.trim();
  if (smallModel) {
    const small = buildHttpProviderConfig({
      id: env.CHIPOS_LOCAL_SMALL_ID || `${vendor}-local-fast`,
      ...common,
      model: smallModel,
      supportedLanes: ["inline_reflex", "local_fast", "workflow_tool", "local_model"],
      capabilities: ["general", "low_latency", "local_private"],
      priority: env.CHIPOS_LOCAL_SMALL_PRIORITY ? Number(env.CHIPOS_LOCAL_SMALL_PRIORITY) : 3,
    });
    if (small) configs.push(small);
  }
  if (strongModel) {
    const strong = buildHttpProviderConfig({
      id: env.CHIPOS_LOCAL_STRONG_ID || `${vendor}-local-strong`,
      ...common,
      model: strongModel,
      supportedLanes: ["local_fast", "local_strong", "workflow_tool", "local_model", "codex"],
      capabilities: ["general", "reasoning", "coding", "local_private"],
      priority: env.CHIPOS_LOCAL_STRONG_PRIORITY ? Number(env.CHIPOS_LOCAL_STRONG_PRIORITY) : 2,
    });
    if (strong) configs.push(strong);
  }
  return configs;
}

function readJsonProviderConfigs(env: EnvSource): HttpProviderConfig[] {
  const raw = env.CHIPOS_PROVIDERS_JSON?.trim();
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .flatMap((entry) => {
        if (!entry || typeof entry !== "object") return [];
        const record = entry as Record<string, unknown>;
        const providerClass = record.providerClass;
        const model = record.model;
        if (
          (providerClass !== "cloud" && providerClass !== "regional" && providerClass !== "local") ||
          typeof model !== "string"
        ) {
          return [];
        }
        const apiKeyEnv = typeof record.apiKeyEnv === "string" ? record.apiKeyEnv : "";
        return [
          buildHttpProviderConfig({
            id: typeof record.id === "string" ? record.id : undefined,
            vendor: typeof record.vendor === "string" ? record.vendor : undefined,
            driver: typeof record.driver === "string" ? record.driver : undefined,
            providerClass,
            region: typeof record.region === "string" ? record.region : undefined,
            baseUrl: typeof record.baseUrl === "string" ? record.baseUrl : undefined,
            apiKey:
              typeof record.apiKey === "string"
                ? record.apiKey
                : apiKeyEnv
                  ? env[apiKeyEnv]
                  : undefined,
            model,
            timeoutMs: typeof record.timeoutMs === "number" ? record.timeoutMs : undefined,
            maxTokens: typeof record.maxTokens === "number" ? record.maxTokens : undefined,
            supportedLanes:
              Array.isArray(record.supportedLanes) || typeof record.supportedLanes === "string"
                ? (record.supportedLanes as string | string[])
                : undefined,
            capabilities:
              Array.isArray(record.capabilities) || typeof record.capabilities === "string"
                ? (record.capabilities as string | string[])
                : undefined,
            priority: typeof record.priority === "number" ? record.priority : undefined,
          }),
        ].filter((config): config is HttpProviderConfig => Boolean(config));
      });
  } catch {
    return [];
  }
}

export interface ProviderRegistryOptions {
  env?: EnvSource;
  fetchImpl?: FetchLike;
}

export class ProviderRegistry {
  private readonly providers: ModelProvider[];
  private readonly telemetry = new Map<string, ProviderTelemetry>();

  constructor(options: ProviderRegistryOptions = {}) {
    const env = options.env || (process.env as EnvSource);
    const fetchImpl = options.fetchImpl || fetch;
    const providers: ModelProvider[] = [];
    const configured = new Map<string, HttpProviderConfig>();

    for (const config of builtinLocalProviderConfigs(env)) {
      configured.set(config.id, config);
    }
    for (const config of readJsonProviderConfigs(env)) {
      configured.set(config.id, config);
    }

    for (const providerClass of ["cloud", "regional", "local"] as const) {
      const config = readHttpProviderConfig(providerClass, env);
      if (config) {
        configured.set(config.id, config);
      }

      const hasConfiguredForClass = [...configured.values()].some((entry) => entry.providerClass === providerClass);
      if (!hasConfiguredForClass && allowMockProviders(env)) {
        providers.push(
          new MockProvider(
            providerClass,
            providerClass === "local" ? "local" : providerClass,
            providerClass === "cloud" ? "approved-cloud" : `${providerClass}-mock`,
            `mock-${providerClass}-provider`,
            defaultSupportedLanes("openai_compatible", providerClass),
            defaultCapabilities("openai_compatible", providerClass)
          )
        );
      }
    }

    for (const config of configured.values()) {
      providers.push(
        config.driver === "openai_responses"
          ? new OpenAIResponsesProvider(config, fetchImpl)
          : config.driver === "anthropic_messages"
            ? new AnthropicMessagesProvider(config, fetchImpl)
            : config.driver === "ollama_chat"
              ? new OllamaChatProvider(config, fetchImpl)
              : new OpenAICompatibleProvider(config, fetchImpl)
      );
    }

    this.providers = providers;
  }

  resolveCandidates(request: ProviderRequest): ModelProvider[] {
    return this.providers
      .filter((entry) => entry.supports(request))
      .sort((left, right) => {
        const scoreDelta =
          scoreProvider(right, request) +
            scoreTelemetry(this.telemetry.get(right.id), request) -
          (scoreProvider(left, request) + scoreTelemetry(this.telemetry.get(left.id), request));
        if (scoreDelta !== 0) return scoreDelta;
        return left.id.localeCompare(right.id);
      });
  }

  resolve(request: ProviderRequest): ModelProvider {
    const provider = this.resolveCandidates(request)[0];
    if (!provider) {
      const vendorHint =
        request.policyDecision.providerClass === "cloud" && request.approvedCloudVendors.length
          ? ` Allowed vendors: ${request.approvedCloudVendors.join(", ")}.`
          : "";
      throw new Error(`No provider available for ${request.policyDecision.providerClass} execution.${vendorHint}`);
    }
    return provider;
  }

  recordExecution(outcome: ProviderExecutionOutcome): void {
    const existing = this.telemetry.get(outcome.providerId);
    const currentTime = nowIso();
    const nextGlobal = nextTelemetrySlice(existing, currentTime, outcome.success, outcome.latencyMs);
    const existingLane = existing?.lanes?.[outcome.lane];
    const nextLane = nextTelemetrySlice(existingLane, currentTime, outcome.success, outcome.latencyMs);
    const existingCompany = existing?.companies?.[outcome.companyId];
    const nextCompany = nextTelemetrySlice(existingCompany, currentTime, outcome.success, outcome.latencyMs);
    const existingCompanyLane = existingCompany?.lanes?.[outcome.lane];
    const nextCompanyLane = nextTelemetrySlice(
      existingCompanyLane,
      currentTime,
      outcome.success,
      outcome.latencyMs
    );
    const next: ProviderTelemetry = {
      providerId: outcome.providerId,
      ...nextGlobal,
      lanes: {
        ...(existing?.lanes || {}),
        [outcome.lane]: nextLane,
      },
      companies: {
        ...(existing?.companies || {}),
        [outcome.companyId]: {
          companyId: outcome.companyId,
          ...nextCompany,
          lanes: {
            ...(existingCompany?.lanes || {}),
            [outcome.lane]: nextCompanyLane,
          },
        },
      },
    };
    this.telemetry.set(outcome.providerId, next);
  }

  loadTelemetrySnapshot(snapshot: Record<string, ProviderTelemetry> | undefined): void {
    this.telemetry.clear();
    for (const [providerId, entry] of Object.entries(snapshot || {})) {
      this.telemetry.set(providerId, {
        providerId,
        totalAttempts: Math.max(0, Number(entry.totalAttempts || 0)),
        successCount: Math.max(0, Number(entry.successCount || 0)),
        failureCount: Math.max(0, Number(entry.failureCount || 0)),
        totalLatencyMs: Math.max(0, Number(entry.totalLatencyMs || 0)),
        lastUsedAt: entry.lastUsedAt,
        lastSuccessAt: entry.lastSuccessAt,
        lastFailureAt: entry.lastFailureAt,
        lanes: Object.fromEntries(
          Object.entries(entry.lanes || {}).flatMap(([lane, laneEntry]) => {
            if (!ALL_LANES.includes(lane as LaneName) || !laneEntry || typeof laneEntry !== "object") {
              return [];
            }
            const record = laneEntry as unknown as Record<string, unknown>;
            return [[
              lane,
              {
                totalAttempts: Math.max(0, Number(record.totalAttempts || 0)),
                successCount: Math.max(0, Number(record.successCount || 0)),
                failureCount: Math.max(0, Number(record.failureCount || 0)),
                totalLatencyMs: Math.max(0, Number(record.totalLatencyMs || 0)),
                lastUsedAt: typeof record.lastUsedAt === "string" ? record.lastUsedAt : undefined,
                lastSuccessAt: typeof record.lastSuccessAt === "string" ? record.lastSuccessAt : undefined,
                lastFailureAt: typeof record.lastFailureAt === "string" ? record.lastFailureAt : undefined,
              },
            ]];
          })
        ),
        companies: Object.fromEntries(
          Object.entries(entry.companies || {}).flatMap(([companyId, companyEntry]) => {
            if (!companyEntry || typeof companyEntry !== "object") return [];
            const record = companyEntry as unknown as Record<string, unknown>;
            return [[
              companyId,
              {
                companyId,
                totalAttempts: Math.max(0, Number(record.totalAttempts || 0)),
                successCount: Math.max(0, Number(record.successCount || 0)),
                failureCount: Math.max(0, Number(record.failureCount || 0)),
                totalLatencyMs: Math.max(0, Number(record.totalLatencyMs || 0)),
                lastUsedAt: typeof record.lastUsedAt === "string" ? record.lastUsedAt : undefined,
                lastSuccessAt: typeof record.lastSuccessAt === "string" ? record.lastSuccessAt : undefined,
                lastFailureAt: typeof record.lastFailureAt === "string" ? record.lastFailureAt : undefined,
                lanes: Object.fromEntries(
                  Object.entries((record.lanes as Record<string, unknown>) || {}).flatMap(([lane, laneEntry]) => {
                    if (!ALL_LANES.includes(lane as LaneName) || !laneEntry || typeof laneEntry !== "object") {
                      return [];
                    }
                    const laneRecord = laneEntry as Record<string, unknown>;
                    return [[
                      lane,
                      {
                        totalAttempts: Math.max(0, Number(laneRecord.totalAttempts || 0)),
                        successCount: Math.max(0, Number(laneRecord.successCount || 0)),
                        failureCount: Math.max(0, Number(laneRecord.failureCount || 0)),
                        totalLatencyMs: Math.max(0, Number(laneRecord.totalLatencyMs || 0)),
                        lastUsedAt: typeof laneRecord.lastUsedAt === "string" ? laneRecord.lastUsedAt : undefined,
                        lastSuccessAt:
                          typeof laneRecord.lastSuccessAt === "string" ? laneRecord.lastSuccessAt : undefined,
                        lastFailureAt:
                          typeof laneRecord.lastFailureAt === "string" ? laneRecord.lastFailureAt : undefined,
                      },
                    ]];
                  })
                ),
              },
            ]];
          })
        ),
      });
    }
  }

  exportTelemetrySnapshot(): Record<string, ProviderTelemetry> {
    return Object.fromEntries(
      [...this.telemetry.entries()].map(([providerId, entry]) => [providerId, { ...entry }])
    );
  }

  listTelemetry(): ProviderTelemetry[] {
    return [...this.telemetry.values()].sort((left, right) => {
      const rightSuccessRate = right.totalAttempts ? right.successCount / right.totalAttempts : 0;
      const leftSuccessRate = left.totalAttempts ? left.successCount / left.totalAttempts : 0;
      if (rightSuccessRate !== leftSuccessRate) return rightSuccessRate - leftSuccessRate;
      return right.totalAttempts - left.totalAttempts;
    });
  }
}
