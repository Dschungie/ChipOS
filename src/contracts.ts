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

export interface CompanyRef {
  companyId: string;
  name: string;
  industry?: string;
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

export interface TaskInput {
  text: string;
  requestedAppId?: string;
  requestedSkillId?: string;
  attachments?: string[];
}

export interface TaskRequest {
  company: CompanyRef;
  workspace: WorkspaceRef;
  actor: ActorRef;
  input: TaskInput;
  metadata?: Record<string, unknown>;
}

export interface MemoryNode {
  nodeId: string;
  domain: MemoryDomain;
  companyId: string;
  workspaceId?: string;
  actorId?: string;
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

export interface RetrievalPlan {
  preferredLane: LaneName;
  domains: MemoryDomain[];
  anchors: Record<string, string>;
  mustHaveDomains: MemoryDomain[];
  maxNodes: number;
  maxNeighborHops: number;
  latencyBudgetMs: number;
  glyphPacket: GlyphSignal[];
}

export interface RetrievalResult {
  plan: RetrievalPlan;
  nodes: MemoryNode[];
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
  retrieval: RetrievalPlan;
  reasonCode: string;
}

export interface ProviderRequest {
  prompt: string;
  company: CompanyRef;
  workspace: WorkspaceRef;
  actor: ActorRef;
  taskId: string;
  lane: LaneName;
}

export interface ProviderResponse {
  summary: string;
  output: string;
  provider: string;
  model: string;
}

export interface ExecutionResult {
  success: boolean;
  summary: string;
  output: string;
  appId: string;
  skillId: string;
  lane: LaneName;
  provider?: string;
  model?: string;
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
  status: TaskStatus;
  plan: TaskPlan;
  retrieval: RetrievalResult;
  result?: ExecutionResult;
  createdAt: string;
  updatedAt: string;
}
