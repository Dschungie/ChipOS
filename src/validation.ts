import type {
  ApiRole,
  ChangeScope,
  DataClassification,
  DeploymentMode,
  EngineAuthMode,
  EngineConnectionStatus,
  EngineKind,
  ExecutionBias,
  FrontierObjectiveKind,
  FrontierReviewDecision,
  FrontierShardStrategy,
  GlyphSignal,
  HumanLanguage,
  InstallerFlavor,
  Jurisdiction,
  MemoryDomain,
  ProviderClass,
  RecoveryStatus,
  SetupStepStatus,
  SkillInstallationStatus,
  TaskRequest,
} from "./contracts.js";

const JURISDICTIONS = new Set<Jurisdiction>(["EU", "US", "VN", "GLOBAL"]);
const DEPLOYMENT_MODES = new Set<DeploymentMode>(["cloud_shared", "regional_private", "private_vpc", "sovereign_local"]);
const PROVIDER_CLASSES = new Set<ProviderClass>(["cloud", "regional", "local"]);
const EXECUTION_BIASES = new Set<ExecutionBias>(["prefer_local", "balanced", "prefer_cloud"]);
const DATA_CLASSIFICATIONS = new Set<DataClassification>(["public", "internal", "confidential", "restricted"]);
const API_ROLES = new Set<ApiRole>(["platform_admin", "company_admin", "company_operator", "company_reader"]);
const HUMAN_LANGUAGES = new Set<HumanLanguage>(["en", "de", "vi"]);
const INSTALLER_FLAVORS = new Set<InstallerFlavor>(["codex", "claude"]);
const ENGINE_KINDS = new Set<EngineKind>(["codex", "claude_code", "local_small", "local_strong"]);
const ENGINE_AUTH_MODES = new Set<EngineAuthMode>(["account_login", "api_key"]);
const ENGINE_CONNECTION_STATUSES = new Set<EngineConnectionStatus>([
  "connected",
  "degraded",
  "disconnected",
  "installing",
]);
const CHANNEL_KINDS = new Set(["general", "project"] as const);
const CHANGE_SCOPES = new Set<ChangeScope>(["ui", "application", "system"]);
const PROJECT_SOURCES = new Set(["server_existing", "server_created", "github"] as const);
const RECOVERY_STATUSES = new Set<RecoveryStatus>(["healthy", "rollback_available", "recovery_required"]);
const SETUP_STEP_STATUSES = new Set<SetupStepStatus>(["pending", "running", "completed", "failed", "skipped"]);
const FRONTIER_OBJECTIVE_KINDS = new Set<FrontierObjectiveKind>([
  "crawl",
  "website_enrichment",
  "org_exec_import",
  "job_scrape",
  "custom",
]);
const FRONTIER_SHARD_STRATEGIES = new Set<FrontierShardStrategy>([
  "alphabet_range",
  "page_window",
  "item_batch",
  "domain_batch",
  "manual",
]);
const FRONTIER_REVIEW_DECISIONS = new Set<FrontierReviewDecision>(["safe_to_continue", "manual_follow_up"]);
const SKILL_INSTALLATION_STATUSES = new Set<SkillInstallationStatus>([
  "pending_approval",
  "installing",
  "installed",
  "failed",
  "disabled",
]);
const MEMORY_DOMAINS = new Set<MemoryDomain>([
  "kernel",
  "workspace",
  "relationship",
  "workflow",
  "experience",
  "site",
  "skill",
]);
const GLYPH_SOURCES = new Set<GlyphSignal["source"]>([
  "anchor",
  "lexical",
  "workflow",
  "relationship",
  "policy",
  "app",
  "skill",
]);

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

function expectObject(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ValidationError(`${label} must be an object.`);
  }
  return value as Record<string, unknown>;
}

function expectNonEmptyString(value: unknown, label: string, maxLength = 4000): string {
  if (typeof value !== "string") {
    throw new ValidationError(`${label} must be a string.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new ValidationError(`${label} is required.`);
  }
  if (trimmed.length > maxLength) {
    throw new ValidationError(`${label} must be ${maxLength} characters or fewer.`);
  }
  return trimmed;
}

function optionalString(value: unknown, label: string, maxLength = 4000): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  return expectNonEmptyString(value, label, maxLength);
}

function optionalBoolean(value: unknown, label: string): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") {
    throw new ValidationError(`${label} must be true or false.`);
  }
  return value;
}

function optionalNumber(value: unknown, label: string): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "number" || Number.isNaN(value)) {
    throw new ValidationError(`${label} must be a number.`);
  }
  return value;
}

function optionalStringArray(value: unknown, label: string, maxItems = 20, itemMaxLength = 200): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) {
    throw new ValidationError(`${label} must be an array of strings.`);
  }
  if (value.length > maxItems) {
    throw new ValidationError(`${label} must have ${maxItems} items or fewer.`);
  }
  return value.map((entry, index) => expectNonEmptyString(entry, `${label}[${index}]`, itemMaxLength));
}

function optionalEnum<T extends string>(value: unknown, label: string, allowed: Set<T>): T | undefined {
  if (value === undefined) return undefined;
  const parsed = expectNonEmptyString(value, label, 100) as T;
  if (!allowed.has(parsed)) {
    throw new ValidationError(`${label} is invalid.`);
  }
  return parsed;
}

function parseGlyphs(value: unknown): GlyphSignal[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    throw new ValidationError(`glyphs must be an array.`);
  }
  if (value.length > 12) {
    throw new ValidationError(`glyphs must have 12 items or fewer.`);
  }
  return value.map((entry, index) => {
    const object = expectObject(entry, `glyphs[${index}]`);
    const glyphId = expectNonEmptyString(object.glyphId, `glyphs[${index}].glyphId`, 100);
    const weight = optionalNumber(object.weight, `glyphs[${index}].weight`);
    const source = expectNonEmptyString(object.source, `glyphs[${index}].source`, 100) as GlyphSignal["source"];
    if (weight === undefined || weight < 0 || weight > 1.5) {
      throw new ValidationError(`glyphs[${index}].weight must be between 0 and 1.5.`);
    }
    if (!GLYPH_SOURCES.has(source)) {
      throw new ValidationError(`glyphs[${index}].source is invalid.`);
    }
    return { glyphId, weight, source };
  });
}

export function parseCredentialIssuePayload(payload: unknown): {
  role: ApiRole;
  label: string;
  expiresInDays?: number;
} {
  const object = expectObject(payload, "Credential payload");
  const expiresInDays = optionalNumber(object.expiresInDays, "expiresInDays");
  if (expiresInDays !== undefined && (!Number.isInteger(expiresInDays) || expiresInDays < 1 || expiresInDays > 3650)) {
    throw new ValidationError(`expiresInDays must be an integer between 1 and 3650.`);
  }
  return {
    role: optionalEnum(object.role, "role", API_ROLES) || "company_operator",
    label: expectNonEmptyString(object.label ?? "company credential", "label", 120),
    expiresInDays,
  };
}

export function parseCredentialRotationPayload(payload: unknown): {
  label?: string;
  expiresInDays?: number;
} {
  const object = expectObject(payload, "Credential rotation payload");
  const expiresInDays = optionalNumber(object.expiresInDays, "expiresInDays");
  if (expiresInDays !== undefined && (!Number.isInteger(expiresInDays) || expiresInDays < 1 || expiresInDays > 3650)) {
    throw new ValidationError(`expiresInDays must be an integer between 1 and 3650.`);
  }
  return {
    label: optionalString(object.label, "label", 120),
    expiresInDays,
  };
}

export function parsePolicyPatchPayload(payload: unknown): {
  primaryJurisdiction?: Jurisdiction;
  deploymentMode?: "cloud_shared" | "regional_private" | "private_vpc" | "sovereign_local";
  defaultDataRegion?: string;
  executionBias?: ExecutionBias;
  allowedProviderClasses?: Array<"cloud" | "regional" | "local">;
  requireLocalForRestrictedData?: boolean;
  allowCrossBorderTransfer?: boolean;
  allowCloudTraining?: boolean;
  approvedCloudVendors?: string[];
  retentionDays?: number;
  notes?: string;
} {
  const object = expectObject(payload, "Policy payload");
  const parsed = {
    primaryJurisdiction: optionalEnum(object.primaryJurisdiction, "primaryJurisdiction", JURISDICTIONS),
    deploymentMode: optionalEnum(object.deploymentMode, "deploymentMode", DEPLOYMENT_MODES),
    defaultDataRegion: optionalString(object.defaultDataRegion, "defaultDataRegion", 32),
    executionBias: optionalEnum(object.executionBias, "executionBias", EXECUTION_BIASES),
    allowedProviderClasses: optionalStringArray(object.allowedProviderClasses, "allowedProviderClasses", 3, 20) as
      | ProviderClass[]
      | undefined,
    requireLocalForRestrictedData: optionalBoolean(object.requireLocalForRestrictedData, "requireLocalForRestrictedData"),
    allowCrossBorderTransfer: optionalBoolean(object.allowCrossBorderTransfer, "allowCrossBorderTransfer"),
    allowCloudTraining: optionalBoolean(object.allowCloudTraining, "allowCloudTraining"),
    approvedCloudVendors: optionalStringArray(object.approvedCloudVendors, "approvedCloudVendors", 20, 120),
    retentionDays: optionalNumber(object.retentionDays, "retentionDays"),
    notes: optionalString(object.notes, "notes", 500),
  };

  if (parsed.allowedProviderClasses) {
    parsed.allowedProviderClasses.forEach((entry) => {
      if (!PROVIDER_CLASSES.has(entry)) {
        throw new ValidationError(`allowedProviderClasses contains an invalid value.`);
      }
    });
  }
  if (parsed.retentionDays !== undefined && (parsed.retentionDays < 1 || parsed.retentionDays > 3650)) {
    throw new ValidationError(`retentionDays must be between 1 and 3650.`);
  }
  if (Object.values(parsed).every((value) => value === undefined)) {
    throw new ValidationError(`Policy payload must include at least one field.`);
  }

  return parsed;
}

export function parseMemoryCreatePayload(companyId: string, payload: unknown) {
  const object = expectObject(payload, "Memory payload");
  const confidence = optionalNumber(object.confidence, "confidence");
  if (confidence !== undefined && (confidence < 0 || confidence > 1)) {
    throw new ValidationError(`confidence must be between 0 and 1.`);
  }
  const domain = optionalEnum(object.domain, "domain", MEMORY_DOMAINS) || "workspace";
  return {
    domain,
    companyId,
    workspaceId: optionalString(object.workspaceId, "workspaceId", 120),
    actorId: optionalString(object.actorId, "actorId", 120),
    taskId: optionalString(object.taskId, "taskId", 120),
    relationshipId: optionalString(object.relationshipId, "relationshipId", 120),
    workflowId: optionalString(object.workflowId, "workflowId", 120),
    title: expectNonEmptyString(object.title ?? "Untitled memory", "title", 200),
    body: optionalString(object.body, "body", 10000) || "",
    tags: optionalStringArray(object.tags, "tags", 20, 64) || [],
    glyphs: parseGlyphs(object.glyphs),
    confidence: confidence ?? 0.8,
  };
}

export function parseTaskRequestPayload(payload: unknown): TaskRequest {
  const object = expectObject(payload, "Task payload");
  const company = expectObject(object.company, "company");
  const workspace = expectObject(object.workspace, "workspace");
  const actor = expectObject(object.actor, "actor");
  const input = expectObject(object.input, "input");
  const metadata = object.metadata === undefined ? undefined : expectObject(object.metadata, "metadata");

  const companyId = expectNonEmptyString(company.companyId, "company.companyId", 120);
  const workspaceCompanyId = expectNonEmptyString(workspace.companyId, "workspace.companyId", 120);
  const workspaceId = expectNonEmptyString(workspace.workspaceId, "workspace.workspaceId", 120);
  const actorWorkspaceId = expectNonEmptyString(actor.workspaceId, "actor.workspaceId", 120);

  if (workspaceCompanyId !== companyId) {
    throw new ValidationError(`workspace.companyId must match company.companyId.`);
  }
  if (actorWorkspaceId !== workspaceId) {
    throw new ValidationError(`actor.workspaceId must match workspace.workspaceId.`);
  }

  const attachments = optionalStringArray(input.attachments, "input.attachments", 20, 400);

  return {
    company: {
      companyId,
      name: expectNonEmptyString(company.name, "company.name", 160),
      industry: optionalString(company.industry, "company.industry", 160),
      primaryJurisdiction: optionalEnum(company.primaryJurisdiction, "company.primaryJurisdiction", JURISDICTIONS),
    },
    workspace: {
      workspaceId,
      companyId,
      name: expectNonEmptyString(workspace.name, "workspace.name", 160),
    },
    actor: {
      actorId: expectNonEmptyString(actor.actorId, "actor.actorId", 120),
      workspaceId,
      name: expectNonEmptyString(actor.name, "actor.name", 160),
      role: expectNonEmptyString(actor.role, "actor.role", 120),
      isOwner: optionalBoolean(actor.isOwner, "actor.isOwner"),
    },
    input: {
      text: expectNonEmptyString(input.text, "input.text", 10000),
      requestedAppId: optionalString(input.requestedAppId, "input.requestedAppId", 120),
      requestedSkillId: optionalString(input.requestedSkillId, "input.requestedSkillId", 120),
      attachments,
      dataClassification: optionalEnum(input.dataClassification, "input.dataClassification", DATA_CLASSIFICATIONS),
    },
    metadata,
  };
}

export function parseOwnerProfilePayload(companyId: string, payload: unknown) {
  const object = expectObject(payload, "Owner profile payload");
  const password = optionalString(object.password, "password", 256);
  if (password !== undefined && password.length < 8) {
    throw new ValidationError(`password must be at least 8 characters.`);
  }
  return {
    companyId,
    email: expectNonEmptyString(object.email, "email", 320),
    preferredLanguage: optionalEnum(object.preferredLanguage, "preferredLanguage", HUMAN_LANGUAGES) || "en",
    displayName: optionalString(object.displayName, "displayName", 160),
    password,
  };
}

export function parseOwnerLoginPayload(companyId: string, payload: unknown) {
  const object = expectObject(payload, "Owner login payload");
  return {
    companyId,
    email: expectNonEmptyString(object.email, "email", 320),
    password: expectNonEmptyString(object.password, "password", 256),
  };
}

export function parseOwnerHandoffExchangePayload(payload: unknown) {
  const object = expectObject(payload, "Owner handoff exchange payload");
  return {
    handoffToken: expectNonEmptyString(object.handoffToken, "handoffToken", 320),
  };
}

export function parseProjectRootPayload(companyId: string, payload: unknown) {
  const object = expectObject(payload, "Project root payload");
  return {
    companyId,
    workspaceId: expectNonEmptyString(object.workspaceId, "workspaceId", 120),
    label: expectNonEmptyString(object.label, "label", 160),
    rootPath: expectNonEmptyString(object.rootPath, "rootPath", 1000),
    source: optionalEnum(object.source, "source", PROJECT_SOURCES) || "server_existing",
    programmingLanguage: optionalString(object.programmingLanguage, "programmingLanguage", 120),
    framework: optionalString(object.framework, "framework", 120),
    gitInitialized: optionalBoolean(object.gitInitialized, "gitInitialized") ?? false,
    repoUrl: optionalString(object.repoUrl, "repoUrl", 1000),
  };
}

export function parseProjectActivationPayload(companyId: string, projectId: string, payload: unknown) {
  const object = expectObject(payload, "Project activation payload");
  return {
    companyId,
    projectId,
    workspaceId: expectNonEmptyString(object.workspaceId, "workspaceId", 120),
    channelName: optionalString(object.channelName, "channelName", 160),
  };
}

export function parseDiscoveredProjectAdoptionPayload(companyId: string, payload: unknown) {
  const object = expectObject(payload, "Discovered project adoption payload");
  return {
    companyId,
    workspaceId: expectNonEmptyString(object.workspaceId, "workspaceId", 120),
    rootPath: expectNonEmptyString(object.rootPath, "rootPath", 1000),
    label: optionalString(object.label, "label", 160),
    channelName: optionalString(object.channelName, "channelName", 160),
  };
}

export function parseChannelPayload(companyId: string, payload: unknown) {
  const object = expectObject(payload, "Channel payload");
  return {
    companyId,
    workspaceId: expectNonEmptyString(object.workspaceId, "workspaceId", 120),
    kind: optionalEnum(object.kind, "kind", CHANNEL_KINDS) || "general",
    name: expectNonEmptyString(object.name, "name", 160),
    boundProjectId: expectNonEmptyString(object.boundProjectId, "boundProjectId", 120),
    parentChannelId: optionalString(object.parentChannelId, "parentChannelId", 120),
  };
}

export function parseChannelActivationPayload(companyId: string, channelId: string, payload: unknown) {
  const object = expectObject(payload, "Channel activation payload");
  return {
    companyId,
    channelId,
    workspaceId: expectNonEmptyString(object.workspaceId, "workspaceId", 120),
  };
}

export function parseSetupStepUpdatePayload(companyId: string, setupStepId: string, payload: unknown) {
  const object = expectObject(payload, "Setup step update payload");
  const status = optionalEnum(object.status, "status", SETUP_STEP_STATUSES);
  if (!status) {
    throw new ValidationError("status is required.");
  }
  return {
    companyId,
    setupStepId,
    workspaceId: expectNonEmptyString(object.workspaceId, "workspaceId", 120),
    status,
    errorSummary: optionalString(object.errorSummary, "errorSummary", 500),
  };
}

export function parseSetupResumePayload(companyId: string, payload: unknown) {
  const object = expectObject(payload, "Setup resume payload");
  return {
    companyId,
    workspaceId: expectNonEmptyString(object.workspaceId, "workspaceId", 120),
  };
}

export function parseSetupDispatchPayload(companyId: string, payload: unknown) {
  const object = expectObject(payload, "Setup dispatch payload");
  return {
    companyId,
    workspaceId: expectNonEmptyString(object.workspaceId, "workspaceId", 120),
    channelId: optionalString(object.channelId, "channelId", 120),
    automatic: optionalBoolean(object.automatic, "automatic") ?? false,
  };
}

export function parseFrontierObjectivePayload(companyId: string, payload: unknown) {
  const object = expectObject(payload, "Frontier objective payload");
  return {
    companyId,
    workspaceId: expectNonEmptyString(object.workspaceId, "workspaceId", 120),
    kind: optionalEnum(object.kind, "kind", FRONTIER_OBJECTIVE_KINDS) || "custom",
    title: expectNonEmptyString(object.title, "title", 200),
    objective: expectNonEmptyString(object.objective, "objective", 2000),
    shardStrategy: optionalEnum(object.shardStrategy, "shardStrategy", FRONTIER_SHARD_STRATEGIES) || "manual",
    sourceLabel: optionalString(object.sourceLabel, "sourceLabel", 200),
  };
}

export function parseFrontierShardPlanPayload(companyId: string, frontierId: string, payload: unknown) {
  const object = expectObject(payload, "Frontier shard plan payload");
  if (!Array.isArray(object.shards) || object.shards.length === 0) {
    throw new ValidationError("shards must be a non-empty array.");
  }
  if (object.shards.length > 200) {
    throw new ValidationError("shards must have 200 items or fewer.");
  }
  return {
    companyId,
    frontierId,
    shards: object.shards.map((entry, index) => {
      const shard = expectObject(entry, `shards[${index}]`);
      return {
        label: expectNonEmptyString(shard.label, `shards[${index}].label`, 160),
        objective: expectNonEmptyString(shard.objective, `shards[${index}].objective`, 2000),
        coverageKey: optionalString(shard.coverageKey, `shards[${index}].coverageKey`, 160),
        cursor: optionalString(shard.cursor, `shards[${index}].cursor`, 200),
        inputHints: optionalStringArray(shard.inputHints, `shards[${index}].inputHints`, 20, 160),
      };
    }),
  };
}

export function parseFrontierDispatchPayload(companyId: string, frontierId: string, payload: unknown) {
  const object = expectObject(payload, "Frontier dispatch payload");
  return {
    companyId,
    frontierId,
    channelId: optionalString(object.channelId, "channelId", 120),
    automatic: optionalBoolean(object.automatic, "automatic") ?? false,
  };
}

export function parseFrontierMergePayload(companyId: string, frontierId: string, payload: unknown) {
  const object = expectObject(payload, "Frontier merge payload");
  return {
    companyId,
    frontierId,
    shardId: optionalString(object.shardId, "shardId", 120),
  };
}

export function parseFrontierValidationPayload(companyId: string, frontierId: string, payload: unknown) {
  const object = expectObject(payload, "Frontier validation payload");
  return {
    companyId,
    frontierId,
    shardId: optionalString(object.shardId, "shardId", 120),
  };
}

export function parseFrontierRecoveryPayload(companyId: string, frontierId: string, payload: unknown) {
  const object = expectObject(payload, "Frontier recovery payload");
  return {
    companyId,
    frontierId,
    shardId: optionalString(object.shardId, "shardId", 120),
  };
}

export function parseFrontierTriagePayload(companyId: string, frontierId: string, payload: unknown) {
  const object = expectObject(payload, "Frontier triage payload");
  return {
    companyId,
    frontierId,
    shardId: expectNonEmptyString(object.shardId, "shardId", 120),
    reviewDecision: optionalEnum(object.reviewDecision, "reviewDecision", FRONTIER_REVIEW_DECISIONS) || "manual_follow_up",
    reviewNote: optionalString(object.reviewNote, "reviewNote", 280),
  };
}

export function parseEngineConnectionPayload(companyId: string, payload: unknown) {
  const object = expectObject(payload, "Engine connection payload");
  return {
    companyId,
    engineId: optionalString(object.engineId, "engineId", 120),
    installerFlavor: optionalEnum(object.installerFlavor, "installerFlavor", INSTALLER_FLAVORS) || "codex",
    kind: optionalEnum(object.kind, "kind", ENGINE_KINDS) || "codex",
    authMode: optionalEnum(object.authMode, "authMode", ENGINE_AUTH_MODES) || "account_login",
    status: optionalEnum(object.status, "status", ENGINE_CONNECTION_STATUSES) || "connected",
    accountLabel: optionalString(object.accountLabel, "accountLabel", 200),
    lastCheckedAt: optionalString(object.lastCheckedAt, "lastCheckedAt", 120),
    lastFailureAt: optionalString(object.lastFailureAt, "lastFailureAt", 120),
    failureReason: optionalString(object.failureReason, "failureReason", 500),
  };
}

export function parseEngineVerificationPayload(companyId: string, payload: unknown) {
  const object = expectObject(payload, "Engine verification payload");
  const authMode = optionalEnum(object.authMode, "authMode", ENGINE_AUTH_MODES) || "account_login";
  const apiKey = optionalString(object.apiKey, "apiKey", 400);
  if (authMode === "api_key" && !apiKey) {
    throw new ValidationError(`apiKey is required when authMode is api_key.`);
  }
  return {
    companyId,
    engineId: optionalString(object.engineId, "engineId", 120),
    installerFlavor: optionalEnum(object.installerFlavor, "installerFlavor", INSTALLER_FLAVORS) || "codex",
    authMode,
    accountLabel: optionalString(object.accountLabel, "accountLabel", 200),
    apiKey,
  };
}

export function parseRecoveryStatePayload(companyId: string, payload: unknown) {
  const object = expectObject(payload, "Recovery state payload");
  return {
    companyId,
    status: optionalEnum(object.status, "status", RECOVERY_STATUSES) || "healthy",
    activeRevisionId: optionalString(object.activeRevisionId, "activeRevisionId", 120),
    rollbackRevisionId: optionalString(object.rollbackRevisionId, "rollbackRevisionId", 120),
    recoveryPageEnabled: optionalBoolean(object.recoveryPageEnabled, "recoveryPageEnabled") ?? true,
    lastIncidentAt: optionalString(object.lastIncidentAt, "lastIncidentAt", 120),
    lastRecoveryAt: optionalString(object.lastRecoveryAt, "lastRecoveryAt", 120),
  };
}

export function parseSkillInstallPayload(companyId: string, payload: unknown) {
  const object = expectObject(payload, "Skill install payload");
  const source = optionalEnum(object.source, "source", new Set(["official", "custom"] as const)) || "official";
  return {
    companyId,
    packageId: expectNonEmptyString(object.packageId, "packageId", 160),
    source,
    title: source === "custom" ? optionalString(object.title, "title", 200) : undefined,
    summary: source === "custom" ? optionalString(object.summary, "summary", 500) : undefined,
    status: optionalEnum(object.status, "status", SKILL_INSTALLATION_STATUSES),
  };
}

export function parseOpenClawSkillImportPayload(companyId: string, payload: unknown) {
  const object = expectObject(payload, "OpenClaw skill import payload");
  const reference = expectNonEmptyString(object.reference, "reference", 2000);
  if (!/^https:\/\//i.test(reference)) {
    throw new ValidationError("reference must use https when importing an OpenClaw skill over HTTP.");
  }
  return {
    companyId,
    reference,
    packageId: optionalString(object.packageId, "packageId", 160),
    title: optionalString(object.title, "title", 200),
    summary: optionalString(object.summary, "summary", 500),
  };
}

export function parseSkillAdapterReviewPayload(companyId: string, installationId: string, payload: unknown) {
  const object = payload === undefined || payload === null ? {} : expectObject(payload, "Skill adapter review payload");
  return {
    companyId,
    installationId,
    promoteInstalled: optionalBoolean(object.promoteInstalled, "promoteInstalled") ?? true,
  };
}

export function parseSkillInstallationUpdatePayload(companyId: string, installationId: string, payload: unknown) {
  const object = expectObject(payload, "Skill installation update payload");
  return {
    companyId,
    installationId,
    status: optionalEnum(object.status, "status", SKILL_INSTALLATION_STATUSES) || "pending_approval",
    approvedAt: optionalString(object.approvedAt, "approvedAt", 120),
    installedAt: optionalString(object.installedAt, "installedAt", 120),
    failureReason: optionalString(object.failureReason, "failureReason", 500),
  };
}

export function parseStagedRevisionPayload(companyId: string, payload: unknown) {
  const object = expectObject(payload, "Staged revision payload");
  return {
    companyId,
    workspaceId: expectNonEmptyString(object.workspaceId, "workspaceId", 120),
    channelId: optionalString(object.channelId, "channelId", 120),
    projectId: optionalString(object.projectId, "projectId", 120),
    scope: optionalEnum(object.scope, "scope", CHANGE_SCOPES) || "application",
    summary: expectNonEmptyString(object.summary, "summary", 500),
    rootPath: expectNonEmptyString(object.rootPath, "rootPath", 1000),
    sourceTaskId: optionalString(object.sourceTaskId, "sourceTaskId", 120),
    previousRevisionId: optionalString(object.previousRevisionId, "previousRevisionId", 120),
    status: optionalEnum(
      object.status,
      "status",
      new Set(["staged", "validated", "promoted", "rejected", "rolled_back"] as const)
    ) || "staged",
  };
}
