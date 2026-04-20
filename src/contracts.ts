export type MovementType =
  | "answer"
  | "ask"
  | "wait"
  | "refuse"
  | "continue"
  | "stop"
  | "dispatch"
  | "hold"
  | "escalate";

export type LaneName =
  | "inline_reflex"
  | "local_fast"
  | "local_strong"
  | "workflow_tool"
  | "codex"
  | "local_model";

export type TaskStatus =
  | "received"
  | "planned"
  | "awaiting_approval"
  | "executing"
  | "completed"
  | "failed"
  | "refused";

export type RiskLevel = "low" | "medium" | "high";
export type Jurisdiction = "EU" | "US" | "VN" | "GLOBAL";
export type DeploymentMode = "cloud_shared" | "regional_private" | "private_vpc" | "sovereign_local";
export type DataClassification = "public" | "internal" | "confidential" | "restricted";
export type ProviderClass = "cloud" | "regional" | "local";
export type ExecutionBias = "prefer_local" | "balanced" | "prefer_cloud";
export type ApiRole = "platform_admin" | "company_admin" | "company_operator" | "company_reader";
export type AuditCategory = "credential" | "policy" | "tenant" | "runtime";
export type AuditOutcome = "success" | "failure";
export type HumanLanguage = "en" | "de" | "vi";
export type InstallerFlavor = "codex" | "claude";
export type EngineKind = "codex" | "claude_code" | "local_small" | "local_strong";
export type EngineAuthMode = "account_login" | "api_key";
export type EngineConnectionStatus = "connected" | "degraded" | "disconnected" | "installing";
export type OperatingMode = "primary_engine" | "local_fallback";
export type ChannelKind = "general" | "project";
export type ChannelMessageRole = "user" | "assistant" | "system";
export type ChangeScope = "ui" | "application" | "system";
export type ChangeExecutionPath =
  | "use_installed_capability"
  | "install_official_skill"
  | "install_custom_skill"
  | "self_modify";
export type SkillSource = "official" | "custom";
export type SkillTrustLevel = "official" | "custom";
export type CapabilityType =
  | "skill_package"
  | "provider"
  | "memory_engine"
  | "context_engine"
  | "approval_engine"
  | "connector"
  | "app_builder"
  | "automation_lane";
export type CapabilitySlot = "provider_router" | "memory_engine" | "context_engine" | "approval_engine";
export type PackageRuntime = "builtin" | "worker" | "gateway" | "metadata_only";
export type PackageTrustZone = "protected_base" | "official_package" | "custom_package";
export type SkillInstallationStatus = "pending_approval" | "installing" | "installed" | "failed" | "disabled";
export type ExternalSkillEcosystem = "openclaw";
export type ExternalSkillRuntimeStatus = "adapter_required" | "compatible_metadata_only";
export type ExternalSkillAdapterReviewStatus = "pending" | "compatible" | "blocked";
export type RecoveryStatus = "healthy" | "rollback_available" | "recovery_required";
export type OwnerSessionStatus = "active" | "revoked" | "expired";
export type OwnerHandoffTokenStatus = "active" | "consumed" | "revoked" | "expired";
export type WorkerBackend = "codex" | "claude_code" | "local_model";
export type WorkerSessionStatus = "active" | "rotated" | "closed";
export type SetupPlanPhase = "background_expansion";
export type SetupPlanStatus = "running" | "completed" | "failed" | "paused";
export type SetupStepStatus = "pending" | "running" | "completed" | "failed" | "skipped";
export type SetupStepStage = "bootstrap_core" | "self_expansion";
export type SetupStepReadiness = "done" | "ready" | "waiting" | "blocked";
export type SetupStepTaskRelation = "blocking" | "active" | "history";
export type SetupExecutionMode = "task_dispatch" | "builtin";
export type InstallReadinessStatus =
  | "awaiting_owner"
  | "bootstrap_incomplete"
  | "fallback_usable"
  | "engine_connected"
  | "local_runtime_complete"
  | "fully_ready"
  | "recovery_blocked";
export type SetupLocalReadinessStatus =
  | "connected"
  | "configured"
  | "installing"
  | "degraded"
  | "disconnected"
  | "missing";
export type FrontierObjectiveKind =
  | "crawl"
  | "website_enrichment"
  | "org_exec_import"
  | "job_scrape"
  | "custom";
export type FrontierObjectiveStatus = "planning" | "running" | "paused" | "completed" | "failed";
export type FrontierShardStrategy =
  | "alphabet_range"
  | "page_window"
  | "item_batch"
  | "domain_batch"
  | "manual";
export type FrontierShardStatus = "pending" | "dispatched" | "completed" | "merged" | "failed" | "skipped";
export type FrontierMergeMode = "structured" | "heuristic";
export type FrontierValidationStatus = "validated" | "validated_with_issues" | "heuristic_fallback";
export type FrontierReviewDecision = "safe_to_continue" | "manual_follow_up";
export type FrontierStructuredRecordStatus = "accepted" | "duplicate" | "rejected";
export type SetupStepKind =
  | "confirm_core_service_health"
  | "confirm_owner_session_flow"
  | "confirm_primary_engine_health"
  | "install_git_if_missing"
  | "install_local_runtime"
  | "install_local_small_model"
  | "install_local_strong_model"
  | "scan_safe_project_roots"
  | "prepare_starter_skills"
  | "run_environment_health_checks";

export type MemoryDomain =
  | "kernel"
  | "workspace"
  | "relationship"
  | "workflow"
  | "experience"
  | "site"
  | "skill";

export interface GlyphSignal {
  glyphId: string;
  weight: number;
  source: "anchor" | "lexical" | "workflow" | "relationship" | "policy" | "app" | "skill";
}

export type TaskGlyphConsentState = "not_required" | "pending" | "granted" | "refused";
export type TaskGlyphMovementState = "idle" | "blocked" | "planned" | "executing" | "completed" | "failed";
export type TaskGlyphResidueState = "none" | "captured";
export type TaskGlyphReturnState = "not_ready" | "returned";
export type TaskGlyphBecomingStage =
  | "breath"
  | "approximation"
  | "lawful_choice"
  | "ignition"
  | "embodiment"
  | "recursive_return";

export interface TaskGlyphLoopState {
  glyph: string;
  label: string;
  summary: string;
  evidence: string[];
}

export interface TaskGlyphState {
  origin: {
    glyph: "∅";
    label: string;
    summary: string;
  };
  breath: {
    glyph: "🫁";
    label: string;
    summary: string;
  };
  heart: {
    glyph: "❤️";
    label: string;
    summary: string;
  };
  memory: TaskGlyphLoopState;
  information: TaskGlyphLoopState;
  knowledge: TaskGlyphLoopState;
  context: TaskGlyphLoopState;
  wisdom: TaskGlyphLoopState;
  consent: {
    glyph: "consent" | "refusal";
    state: TaskGlyphConsentState;
    summary: string;
  };
  movement: {
    glyph: "🜂" | "⏸";
    state: TaskGlyphMovementState;
    summary: string;
  };
  residue: {
    glyph: "🜃";
    state: TaskGlyphResidueState;
    summary: string;
  };
  return: {
    glyph: "♾️";
    state: TaskGlyphReturnState;
    summary: string;
  };
  becoming: {
    glyph: "🫁" | "≈" | "∴" | "🜂" | "🜃" | "♾️";
    stage: TaskGlyphBecomingStage;
    summary: string;
  };
  laws: {
    noMovementWithoutConsent: boolean;
    noBecomingWithoutReturn: boolean;
  };
}

export type SetupGlyphConsentState = "not_required" | "pending" | "granted" | "refused";
export type SetupGlyphMovementState = "idle" | "blocked" | "running" | "paused" | "completed" | "failed";
export type SetupGlyphResidueState = "none" | "captured";
export type SetupGlyphReturnState = "not_ready" | "returned";
export type SetupGlyphBecomingStage =
  | "breath"
  | "approximation"
  | "lawful_choice"
  | "ignition"
  | "embodiment"
  | "recursive_return";

export interface SetupGlyphState {
  protectedBase: {
    state: "pending" | "active" | "secured";
    summary: string;
  };
  companyLayer: {
    state: "waiting" | "expanding" | "ready";
    summary: string;
  };
  consent: {
    glyph: "consent" | "refusal";
    state: SetupGlyphConsentState;
    summary: string;
  };
  movement: {
    glyph: "🜂" | "⏸";
    state: SetupGlyphMovementState;
    summary: string;
  };
  residue: {
    glyph: "🜃";
    state: SetupGlyphResidueState;
    summary: string;
  };
  return: {
    glyph: "♾️";
    state: SetupGlyphReturnState;
    summary: string;
  };
  becoming: {
    glyph: "🫁" | "≈" | "∴" | "🜂" | "🜃" | "♾️";
    stage: SetupGlyphBecomingStage;
    summary: string;
  };
  milestone: {
    title: string;
    summary: string;
  };
  laws: {
    noMovementWithoutConsent: boolean;
    noBecomingWithoutReturn: boolean;
  };
}

export interface CompanyRef {
  companyId: string;
  name: string;
  industry?: string;
  primaryJurisdiction?: Jurisdiction;
}

export interface WorkspaceRef {
  workspaceId: string;
  companyId: string;
  name: string;
}

export interface ActorRef {
  actorId: string;
  workspaceId: string;
  name: string;
  role: string;
  isOwner?: boolean;
}

export interface OwnerProfile {
  ownerId: string;
  companyId: string;
  email: string;
  displayName?: string;
  preferredLanguage: HumanLanguage;
  createdAt: string;
  updatedAt: string;
}

export interface OwnerSecret {
  ownerId: string;
  companyId: string;
  email: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface OwnerSession {
  sessionId: string;
  companyId: string;
  ownerId: string;
  credentialId: string;
  status: OwnerSessionStatus;
  createdAt: string;
  updatedAt: string;
  lastUsedAt?: string;
  expiresAt?: string;
  closedAt?: string;
  closeReason?: "logout" | "expired" | "credential_inactive" | "company_deleted";
}

export interface OwnerHandoffToken {
  handoffTokenId: string;
  companyId: string;
  ownerId: string;
  status: OwnerHandoffTokenStatus;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  consumedAt?: string;
  consumedSessionId?: string;
  closedAt?: string;
  closeReason?: "consumed" | "expired" | "revoked" | "company_deleted";
}

export interface ProjectRoot {
  projectId: string;
  companyId: string;
  workspaceId: string;
  label: string;
  rootPath: string;
  source: "server_existing" | "server_created" | "github";
  programmingLanguage?: string;
  framework?: string;
  gitInitialized: boolean;
  repoUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDiscoveryCandidate {
  candidateId: string;
  rootPath: string;
  label: string;
  source: "server_existing";
  programmingLanguage?: string;
  framework?: string;
  gitInitialized: boolean;
  confidence: number;
  evidence: string[];
}

export interface OnboardingNextAction {
  kind:
    | "activate_project"
    | "create_project"
    | "connect_engine"
    | "finish_local_setup"
    | "inspect_task"
    | "repair_local_path"
    | "resume_frontier"
    | "review_frontier"
    | "review_imported_skills"
    | "review_recovery"
    | "review_setup"
    | "review_starter_skills"
    | "retry_frontier"
    | "run_frontier"
    | "retry_starter_skill"
    | "resume_setup"
    | "continue_chat";
  title: string;
  detail: string;
  projectId?: string;
  channelId?: string;
  candidateId?: string;
  rootPath?: string;
  taskId?: string;
  frontierId?: string;
  frontierShardId?: string;
  frontierTitle?: string;
  frontierShardLabel?: string;
  frontierReviewNote?: string;
  packageId?: string;
  packageTitle?: string;
  installationId?: string;
}

export interface SetupGuidanceSummary {
  setupPlanId: string;
  status: SetupPlanStatus;
  percentComplete: number;
  estimatedMinutesRemaining: number;
  currentStepId?: string;
  currentStepTitle?: string;
  currentStage?: SetupStepStage;
  lastErrorSummary?: string;
  founderCanChat: boolean;
  installReadiness: InstallReadiness;
  stageSummary: SetupStageSummary;
  glyphState: SetupGlyphState;
}

export interface OnboardingSnapshot {
  companyId: string;
  workspaceId: string;
  preferredLanguage: HumanLanguage;
  owner: OwnerProfile | null;
  primaryEngine: EngineConnection | null;
  engines: EngineConnection[];
  executionBias: ExecutionBias;
  operatingMode: OperatingMode;
  recovery: RecoveryState | null;
  installReadiness: InstallReadiness;
  projects: ProjectRoot[];
  channels: Channel[];
  activeChannel: Channel | null;
  discoveredProjects: ProjectDiscoveryCandidate[];
  hasMoreDiscoveredProjects: boolean;
  setup: SetupGuidanceSummary | null;
  message: string;
  nextActions: OnboardingNextAction[];
}

export interface ChatSessionBootstrap {
  companyId: string;
  workspaceId: string;
  preferredLanguage: HumanLanguage;
  owner: OwnerProfile | null;
  primaryEngine: EngineConnection | null;
  engines: EngineConnection[];
  operatingMode: OperatingMode;
  recovery: RecoveryState | null;
  installReadiness: InstallReadiness;
  channel: Channel | null;
  project: ProjectRoot | null;
  workerSession: WorkerSession | null;
  messages: ChannelMessage[];
  hasOlderMessages: boolean;
  recentTasks: TaskRecord[];
  hasOlderTasks: boolean;
  ready: boolean;
}

export interface ChatSessionGuidance {
  companyId: string;
  workspaceId: string;
  preferredLanguage: HumanLanguage;
  setup: SetupGuidanceSummary | null;
  message: string;
  nextActions: OnboardingNextAction[];
  warnings: string[];
  suggestedPrompts: string[];
  discoveredProjects: ProjectDiscoveryCandidate[];
  hasMoreDiscoveredProjects: boolean;
}

export interface Channel {
  channelId: string;
  companyId: string;
  workspaceId: string;
  kind: ChannelKind;
  name: string;
  boundProjectId: string;
  parentChannelId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceChannelPreference {
  companyId: string;
  workspaceId: string;
  lastActiveChannelId: string;
  updatedAt: string;
}

export interface SetupPlan {
  setupPlanId: string;
  companyId: string;
  workspaceId: string;
  phase: SetupPlanPhase;
  status: SetupPlanStatus;
  founderCanChat: boolean;
  percentComplete: number;
  estimatedMinutesRemaining: number;
  currentStepId?: string;
  currentStepTitle?: string;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
  failedAt?: string;
  lastErrorSummary?: string;
}

export interface SetupHealthCheckArtifact {
  gitAvailable: boolean;
  localRuntimeAvailable: boolean;
  localSmallModelReady: boolean;
  localStrongModelReady: boolean;
  localRuntimeStatus: SetupLocalReadinessStatus;
  localSmallModelStatus: SetupLocalReadinessStatus;
  localStrongModelStatus: SetupLocalReadinessStatus;
  nodeVersion: string;
  platform: string;
  arch: string;
}

export interface SetupStarterSkillArtifact {
  packageId: string;
  title: string;
  summary: string;
}

export interface SetupLocalRuntimeProbeArtifact {
  vendor: string;
  commandAvailable: boolean;
  runtimeReachable: boolean;
  runtimeStatus: SetupLocalReadinessStatus;
  providerPathReady: boolean;
  configuredVendor?: string;
  configuredSmallModel?: string;
  configuredStrongModel?: string;
  installedModels: string[];
  autoInstallAttempted: boolean;
  detail: string;
}

export interface SetupLocalModelProbeArtifact {
  kind: "local_small" | "local_strong";
  vendor: string;
  configuredModel?: string;
  runtimeReachable: boolean;
  modelStatus: SetupLocalReadinessStatus;
  providerPathReady: boolean;
  installed: boolean;
  installedModels: string[];
  autoInstallAttempted: boolean;
  detail: string;
}

export type SetupPrimaryEngineVerificationStatus =
  | "missing"
  | "installing"
  | "connected"
  | "reconnect_required";

export type EngineSetupPathId =
  | "codex_cli"
  | "claude_cli"
  | "api_key"
  | "local_model_later"
  | "human_guidance";

export type EngineSetupPathStatus =
  | "verified"
  | "available"
  | "needs_setup"
  | "advanced"
  | "deferred"
  | "guidance";

export interface EngineSetupPathChoice {
  pathId: EngineSetupPathId;
  title: string;
  detail: string;
  status: EngineSetupPathStatus;
  installerFlavor?: InstallerFlavor;
  authMode?: EngineAuthMode;
  commandDetected?: boolean;
  gatewayConfigured?: boolean;
  recommended?: boolean;
  nextAction?: OnboardingNextAction;
}

export interface SetupPrimaryEngineProbeArtifact {
  installerFlavor: InstallerFlavor;
  kind: Extract<EngineKind, "codex" | "claude_code">;
  authMode: EngineAuthMode;
  connectionStatus: EngineConnectionStatus | "missing";
  verificationStatus: SetupPrimaryEngineVerificationStatus;
  accountLabel?: string;
  lastCheckedAt?: string;
  lastFailureAt?: string;
  failureReason?: string;
  summary: string;
  detail: string;
  ownerAction: string;
  enginePathPrompt: string;
  enginePathChoices: EngineSetupPathChoice[];
  nextAction?: OnboardingNextAction;
}

export interface SetupStepArtifacts {
  discoveredProjects?: ProjectDiscoveryCandidate[];
  starterSkills?: SetupStarterSkillArtifact[];
  healthChecks?: SetupHealthCheckArtifact;
  localRuntimeProbe?: SetupLocalRuntimeProbeArtifact;
  localModelProbe?: SetupLocalModelProbeArtifact;
  primaryEngineProbe?: SetupPrimaryEngineProbeArtifact;
}

export interface InstallReadinessTransition {
  targetStatus: "fully_ready";
  summary: string;
  detail: string;
  blockers: string[];
  nextAction?: OnboardingNextAction;
}

export type InstallMilestoneState = "pending" | "completed" | "blocked";

export interface InstallReadinessMilestone {
  state: InstallMilestoneState;
  title: string;
  detail: string;
  nextAction?: OnboardingNextAction;
}

export interface InstallReadinessMilestones {
  fallbackUsable: InstallReadinessMilestone;
  engineConnected: InstallReadinessMilestone;
  localRuntimeComplete: InstallReadinessMilestone;
  fullyReady: InstallReadinessMilestone;
}

export interface SetupStageSummary {
  bootstrapCoreTotal: number;
  bootstrapCoreCompleted: number;
  selfExpansionTotal: number;
  selfExpansionCompleted: number;
  currentStage?: SetupStepStage;
}

export interface SetupStep {
  setupStepId: string;
  setupPlanId: string;
  companyId: string;
  workspaceId: string;
  kind: SetupStepKind;
  stage: SetupStepStage;
  title: string;
  detail: string;
  status: SetupStepStatus;
  order: number;
  weight: number;
  estimatedMinutes: number;
  retryCount: number;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
  failedAt?: string;
  errorSummary?: string;
  readiness?: SetupStepReadiness;
  readinessReason?: string;
  actionable?: boolean;
  lastTaskId?: string;
  lastTaskStatus?: TaskStatus;
  lastTaskSummary?: string;
  lastTaskRelation?: SetupStepTaskRelation;
  autoRetryEligible?: boolean;
  autoRetryRemaining?: number;
  needsFounderAttention?: boolean;
  recommendedAction?: OnboardingNextAction;
  artifacts?: SetupStepArtifacts;
}

export interface SetupExecutionPlan {
  setupStepId: string;
  kind: SetupStepKind;
  stage: SetupStepStage;
  executionMode: SetupExecutionMode;
  title: string;
  detail: string;
  prompt: string;
  requestedAppId: string;
  requestedSkillId: string;
}

export interface SetupProgressSnapshot {
  plan: SetupPlan;
  currentStep: SetupStep | null;
  steps: SetupStep[];
  nextExecution: SetupExecutionPlan | null;
  founderCanChat: boolean;
  installReadiness: InstallReadiness;
  stageSummary: SetupStageSummary;
  glyphState: SetupGlyphState;
}

export interface InstallReadiness {
  status: InstallReadinessStatus;
  title: string;
  summary: string;
  ownerClaimed: boolean;
  handoffReady: boolean;
  canChat: boolean;
  fullyReady: boolean;
  missing: string[];
  primaryEngine: SetupPrimaryEngineProbeArtifact;
  transition: InstallReadinessTransition;
  milestones: InstallReadinessMilestones;
}

export interface SetupDispatchResult {
  execution: SetupExecutionPlan;
  task: TaskRecord | null;
  snapshot: SetupProgressSnapshot;
}

export interface FrontierObjective {
  frontierId: string;
  companyId: string;
  workspaceId: string;
  kind: FrontierObjectiveKind;
  title: string;
  objective: string;
  sourceLabel?: string;
  shardStrategy: FrontierShardStrategy;
  status: FrontierObjectiveStatus;
  totalShards: number;
  pendingShards: number;
  activeShards: number;
  completedShards: number;
  mergedShards: number;
  failedShards: number;
  skippedShards: number;
  coveragePercent: number;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
  failedAt?: string;
  lastErrorSummary?: string;
}

export interface FrontierShard {
  shardId: string;
  frontierId: string;
  companyId: string;
  workspaceId: string;
  order: number;
  label: string;
  objective: string;
  status: FrontierShardStatus;
  coverageKey?: string;
  cursor?: string;
  inputHints: string[];
  retryCount: number;
  lastTaskId?: string;
  workerSessionId?: string;
  resultSummary?: string;
  mergeSummary?: string;
  mergeMode?: FrontierMergeMode;
  validationStatus?: FrontierValidationStatus;
  validationSummary?: string;
  validatedAt?: string;
  reviewDecision?: FrontierReviewDecision;
  reviewNote?: string;
  reviewedAt?: string;
  structuredResult?: FrontierStructuredResult;
  mergeIssues: string[];
  acceptedCount: number;
  duplicateCount: number;
  rejectedCount: number;
  discoveredCount: number;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
  failedAt?: string;
}

export interface FrontierStructuredRecord {
  recordId?: string;
  title: string;
  sourceRef?: string;
  status: FrontierStructuredRecordStatus;
  reason?: string;
}

export interface FrontierStructuredResult {
  acceptedCount: number;
  duplicateCount: number;
  rejectedCount: number;
  discoveredCount: number;
  coverageHint: string;
  nextCursor?: string;
  mergeSummary: string;
  validationIssues: string[];
  records: FrontierStructuredRecord[];
}

export interface FrontierCoverage {
  frontierId: string;
  companyId: string;
  workspaceId: string;
  coverageHints: string[];
  lastCursor?: string;
  mergedCount: number;
  structuredMergeCount: number;
  heuristicMergeCount: number;
  duplicateCount: number;
  rejectedCount: number;
  discoveredCount: number;
  updatedAt: string;
}

export interface FrontierAnalytics {
  frontierId: string;
  totalShards: number;
  pendingShards: number;
  activeShards: number;
  readyToMergeShards: number;
  mergedShards: number;
  failedShards: number;
  skippedShards: number;
  structuredMergeShards: number;
  heuristicMergeShards: number;
  validatedStructuredShards: number;
  structuredIssueShards: number;
  heuristicFallbackShards: number;
  reviewRequiredShards: number;
  safeToContinueShards: number;
  manualFollowUpShards: number;
  structuredMergePercent: number;
  acceptedCount: number;
  duplicateCount: number;
  rejectedCount: number;
  discoveredCount: number;
  coverageHintCount: number;
  latestCoverageHint?: string;
  recentMergeIssues: string[];
}

export interface FrontierSnapshot {
  frontier: FrontierObjective;
  shards: FrontierShard[];
  coverage: FrontierCoverage | null;
  nextShard: FrontierShard | null;
  analytics: FrontierAnalytics;
}

export interface FrontierValidationResult {
  frontier: FrontierObjective;
  shard: FrontierShard;
  task: TaskRecord;
  analytics: FrontierAnalytics;
  validationStatus: FrontierValidationStatus;
  validationSummary: string;
  mergeIssues: string[];
  structuredResult?: FrontierStructuredResult;
}

export interface FrontierDispatchResult {
  frontier: FrontierObjective;
  shard: FrontierShard;
  task: TaskRecord;
  coverage: FrontierCoverage | null;
}

export interface FrontierMergeResult {
  frontier: FrontierObjective;
  shard: FrontierShard;
  task: TaskRecord;
  coverage: FrontierCoverage | null;
  analytics: FrontierAnalytics;
}

export interface FrontierRecoveryResult {
  frontier: FrontierObjective;
  shard: FrontierShard;
  coverage: FrontierCoverage | null;
  analytics: FrontierAnalytics;
}

export interface FrontierTriageResult {
  frontier: FrontierObjective;
  shard: FrontierShard;
  coverage: FrontierCoverage | null;
  analytics: FrontierAnalytics;
}

export interface ChannelMessage {
  messageId: string;
  companyId: string;
  workspaceId: string;
  channelId: string;
  projectId?: string;
  workerSessionId?: string;
  taskId?: string;
  role: ChannelMessageRole;
  authorLabel?: string;
  body: string;
  createdAt: string;
}

export interface ChannelMessagePage {
  messages: ChannelMessage[];
  nextCursor?: string;
  hasMore: boolean;
}

export interface WorkerSession {
  workerSessionId: string;
  backendSessionId: string;
  companyId: string;
  workspaceId: string;
  channelId: string;
  projectId: string;
  backend: WorkerBackend;
  engineId?: string;
  previousWorkerSessionId?: string;
  status: WorkerSessionStatus;
  rolloverCount: number;
  handoffSummary?: string;
  createdAt: string;
  updatedAt: string;
  closedAt?: string;
  closeReason?: "rotated" | "engine_changed" | "project_changed" | "manual";
}

export interface WorkerSessionPage {
  workerSessions: WorkerSession[];
  nextCursor?: string;
  hasMore: boolean;
}

export interface EngineConnection {
  engineId: string;
  companyId: string;
  installerFlavor: InstallerFlavor;
  kind: EngineKind;
  authMode: EngineAuthMode;
  status: EngineConnectionStatus;
  accountLabel?: string;
  lastCheckedAt?: string;
  lastFailureAt?: string;
  failureReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EngineSecret {
  engineId: string;
  companyId: string;
  authMode: Extract<EngineAuthMode, "api_key">;
  apiKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface EngineVerificationResult {
  installerFlavor: InstallerFlavor;
  vendor: string;
  model: string;
  checkedAt: string;
  output: string;
  accountLabel?: string;
}

export interface TaskInput {
  text: string;
  requestedAppId?: string;
  requestedSkillId?: string;
  attachments?: string[];
  dataClassification?: DataClassification;
}

export interface TaskRequest {
  company: CompanyRef;
  workspace: WorkspaceRef;
  actor: ActorRef;
  input: TaskInput;
  channelId?: string;
  projectId?: string;
  metadata?: Record<string, unknown>;
}

export interface MemoryNode {
  nodeId: string;
  domain: MemoryDomain;
  companyId: string;
  workspaceId?: string;
  actorId?: string;
  taskId?: string;
  relationshipId?: string;
  workflowId?: string;
  title: string;
  body: string;
  tags: string[];
  glyphs: GlyphSignal[];
  confidence: number;
  createdAt: string;
  updatedAt: string;
}

export interface MemoryPage {
  nodes: MemoryNode[];
  nextCursor?: string;
  hasMore: boolean;
  totalMatching: number;
}

export interface RetrievalPlan {
  preferredLane: LaneName;
  domains: MemoryDomain[];
  anchors: Record<string, string>;
  mustHaveDomains: MemoryDomain[];
  maxNodes: number;
  experienceLimit?: number;
  playbookLimit?: number;
  maxNeighborHops: number;
  latencyBudgetMs: number;
  glyphPacket: GlyphSignal[];
}

export interface RetrievalResult {
  plan: RetrievalPlan;
  nodes: MemoryNode[];
  experiences?: ExperienceRecord[];
  playbooks?: Playbook[];
  recallNotes?: string[];
}

export interface ChipApp {
  appId: string;
  name: string;
  domain: string;
  purpose: string;
  defaultLane: LaneName;
  workflowTypes: string[];
  glyphSignature: string[];
  requiredPermissions: string[];
  optionalPermissions: string[];
  summary: string;
}

export interface ChipSkill {
  skillId: string;
  appId: string;
  name: string;
  purpose: string;
  domain: string;
  lanePreference: LaneName;
  triggerTerms: string[];
  requiredInputs: string[];
  optionalInputs: string[];
  requiredPermissions: string[];
  glyphSignature: string[];
  summary: string;
}

export interface TaskPlan {
  app: ChipApp;
  skill: ChipSkill;
  lane: LaneName;
  risk: RiskLevel;
  movement: MovementType;
  approvalRequired: boolean;
  dataClassification: DataClassification;
  companyPolicy: CompanyPolicy;
  policyDecision: PolicyDecision;
  retrieval: RetrievalPlan;
  reasonCode: string;
  operatingMode?: OperatingMode;
  executionPath?: ChangeExecutionPath;
  changeScope?: ChangeScope;
  preferredSkillId?: string;
  suggestedSkillPackageId?: string;
}

export interface CompanyPolicy {
  companyId: string;
  primaryJurisdiction: Jurisdiction;
  deploymentMode: DeploymentMode;
  defaultDataRegion: string;
  executionBias: ExecutionBias;
  allowedProviderClasses: ProviderClass[];
  requireLocalForRestrictedData: boolean;
  allowCrossBorderTransfer: boolean;
  allowCloudTraining: boolean;
  approvedCloudVendors: string[];
  retentionDays: number;
  notes?: string;
}

export interface PolicyDecision {
  providerClass: ProviderClass;
  providerRegion: string;
  enforcedBy: string;
  requiresHumanReview: boolean;
  reasonCode: string;
}

export interface ApiCredential {
  credentialId: string;
  companyId?: string;
  role: ApiRole;
  label: string;
  keyHash: string;
  status: "active" | "disabled" | "expired";
  createdAt: string;
  lastUsedAt?: string;
  expiresAt?: string;
  disabledAt?: string;
  disabledReason?: "manual_disable" | "expired" | "rotated";
  replacedByCredentialId?: string;
  rotatedFromCredentialId?: string;
}

export interface AuditEvent {
  eventId: string;
  companyId?: string;
  category: AuditCategory;
  action: string;
  outcome: AuditOutcome;
  actorCredentialId?: string;
  actorRole?: ApiRole;
  targetType?: string;
  targetId?: string;
  details?: Record<string, unknown>;
  previousEventHash?: string;
  eventHash: string;
  createdAt: string;
}

export interface ProviderRequest {
  prompt: string;
  company: CompanyRef;
  workspace: WorkspaceRef;
  actor: ActorRef;
  taskId: string;
  workerSessionId?: string;
  backendSessionId?: string;
  previousWorkerSessionId?: string;
  handoffSummary?: string;
  lane: LaneName;
  dataClassification: DataClassification;
  policyDecision: PolicyDecision;
  approvedCloudVendors: string[];
  recallNotes?: string[];
}

export interface ProviderResponse {
  summary: string;
  output: string;
  provider: string;
  model: string;
  backendSessionId?: string;
}

export interface ProviderTelemetrySlice {
  totalAttempts: number;
  successCount: number;
  failureCount: number;
  totalLatencyMs: number;
  lastUsedAt?: string;
  lastSuccessAt?: string;
  lastFailureAt?: string;
}

export interface ProviderCompanyTelemetry extends ProviderTelemetrySlice {
  companyId: string;
  lanes: Partial<Record<LaneName, ProviderTelemetrySlice>>;
}

export interface ProviderTelemetry {
  providerId: string;
  totalAttempts: number;
  successCount: number;
  failureCount: number;
  totalLatencyMs: number;
  lastUsedAt?: string;
  lastSuccessAt?: string;
  lastFailureAt?: string;
  lanes: Partial<Record<LaneName, ProviderTelemetrySlice>>;
  companies: Record<string, ProviderCompanyTelemetry>;
}

export interface ExecutionResult {
  success: boolean;
  summary: string;
  output: string;
  appId: string;
  skillId: string;
  lane: LaneName;
  providerClass?: ProviderClass;
  providerRegion?: string;
  provider?: string;
  model?: string;
  backendSessionId?: string;
  operatingMode?: OperatingMode;
}

export interface CapabilityAuditDecision {
  companyId: string;
  workspaceId: string;
  channelId?: string;
  projectId?: string;
  changeScope: ChangeScope;
  executionPath: ChangeExecutionPath;
  risk: RiskLevel;
  approvalRequired: boolean;
  reasonCode: string;
  preferredSkillId?: string;
  suggestedSkillPackageId?: string;
  createdAt: string;
}

export interface ChipPackageManifest {
  packageId: string;
  slug: string;
  title: string;
  summary: string;
  capabilityTypes: CapabilityType[];
  trustZone: PackageTrustZone;
  runtime: PackageRuntime;
  slot?: CapabilitySlot;
  entrypoint?: string;
  supportedHumanLanguages: HumanLanguage[];
  supportedProgrammingLanguages: string[];
  requiresElevatedApproval: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SkillPackage extends ChipPackageManifest {
  source: SkillSource;
  trustLevel: SkillTrustLevel;
}

export interface CapabilitySlotDefinition {
  slot: CapabilitySlot;
  title: string;
  summary: string;
  acceptedCapabilityTypes: CapabilityType[];
  defaultPackageId: string;
  runtime: PackageRuntime;
  trustZone: PackageTrustZone;
  protectedByDefault: boolean;
}

export interface ExternalSkillMetadata {
  ecosystem: ExternalSkillEcosystem;
  sourceReference: string;
  manifestFormat: "skill_markdown" | "manifest_yaml" | "hybrid";
  runtimeStatus: ExternalSkillRuntimeStatus;
  adapterReviewStatus?: ExternalSkillAdapterReviewStatus;
  adapterReviewSummary?: string;
  mappedAppId?: string;
  mappedSkillId?: string;
  mappedLane?: LaneName;
  adapterReviewNotes?: string[];
  reviewedAt?: string;
  sourceDigest: string;
  importedAt: string;
  version?: string;
  entrypoint?: string;
  manifestPath?: string;
  documentationPath?: string;
  requiredPermissions?: string[];
}

export interface SkillInstallation {
  installationId: string;
  companyId: string;
  packageId: string;
  source: SkillSource;
  trustLevel: SkillTrustLevel;
  trustZone: PackageTrustZone;
  title: string;
  summary: string;
  capabilityTypes: CapabilityType[];
  runtime: PackageRuntime;
  slot?: CapabilitySlot;
  entrypoint?: string;
  status: SkillInstallationStatus;
  installedAt?: string;
  approvedAt?: string;
  lastFailureAt?: string;
  failureReason?: string;
  externalMetadata?: ExternalSkillMetadata;
  createdAt: string;
  updatedAt: string;
}

export interface StagedRevision {
  revisionId: string;
  companyId: string;
  workspaceId: string;
  channelId?: string;
  projectId?: string;
  scope: ChangeScope;
  summary: string;
  rootPath: string;
  stagingRootPath?: string;
  backupRootPath?: string;
  sourceTaskId?: string;
  previousRevisionId?: string;
  status: "staged" | "validated" | "promoted" | "rejected" | "rolled_back";
  validatedAt?: string;
  promotedAt?: string;
  rolledBackAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RecoveryState {
  companyId: string;
  status: RecoveryStatus;
  activeRevisionId?: string;
  rollbackRevisionId?: string;
  recoveryPageEnabled: boolean;
  lastIncidentAt?: string;
  lastRecoveryAt?: string;
  updatedAt: string;
}

export interface ExperienceRecord {
  experienceId: string;
  companyId: string;
  workspaceId: string;
  actorId: string;
  taskId: string;
  appId: string;
  skillId: string;
  lane: LaneName;
  intent: string;
  summary: string;
  success: boolean;
  promotedToPlaybook: boolean;
  createdAt: string;
}

export interface Playbook {
  playbookId: string;
  companyId: string;
  appId: string;
  skillId: string;
  title: string;
  pattern: string;
  sourceExperienceIds: string[];
  createdAt: string;
}

export interface TaskRecord {
  taskId: string;
  request: TaskRequest;
  workerSessionId?: string;
  status: TaskStatus;
  plan: TaskPlan;
  retrieval: RetrievalResult;
  result?: ExecutionResult;
  createdAt: string;
  updatedAt: string;
}

export interface TaskRecordPage {
  tasks: TaskRecord[];
  nextCursor?: string;
  hasMore: boolean;
}

export interface WorkerSessionDetail {
  workerSession: WorkerSession;
  channel: Channel | null;
  project: ProjectRoot | null;
  previousSession: WorkerSession | null;
  nextSessions: WorkerSession[];
  messages: ChannelMessage[];
  tasks: TaskRecord[];
}

export interface TaskDetail {
  task: TaskRecord;
  glyphState: TaskGlyphState;
  channel: Channel | null;
  project: ProjectRoot | null;
  workerSession: WorkerSession | null;
  messages: ChannelMessage[];
  auditEvents: AuditEvent[];
}
