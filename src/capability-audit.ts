import type {
  CapabilityAuditDecision,
  ChangeExecutionPath,
  ChangeScope,
  RiskLevel,
  SkillPackage,
  TaskRequest,
} from "./contracts.js";

const SYSTEM_TERMS = [
  "system",
  "server",
  "service",
  "sudo",
  "root",
  "apt",
  "package",
  "nginx",
  "ssl",
  "firewall",
  "port",
  "daemon",
];

const UI_TERMS = [
  "ui",
  "button",
  "page",
  "screen",
  "layout",
  "label",
  "text",
  "color",
  "design",
  "header",
  "footer",
  "modal",
];

const CAPABILITY_NOUNS = ["skill", "module", "plugin", "integration", "workflow", "capability"];
const CAPABILITY_ACTIONS = ["install", "add", "create", "build", "new"];

function nowIso(): string {
  return new Date().toISOString();
}

function includesAny(text: string, terms: string[]): boolean {
  return terms.some((term) => text.includes(term));
}

export function inferChangeScope(request: TaskRequest): ChangeScope {
  const text = String(request.input.text || "").trim().toLowerCase();
  if (includesAny(text, SYSTEM_TERMS)) return "system";
  if (includesAny(text, UI_TERMS)) return "ui";
  return "application";
}

export function isCapabilityExtensionRequest(request: TaskRequest): boolean {
  const text = String(request.input.text || "").trim().toLowerCase();
  if (text.includes("inside chip") || text.includes("inside chipos") || text.includes("to chip") || text.includes("to chipos")) {
    return true;
  }
  if (text.includes("install") && includesAny(text, CAPABILITY_NOUNS)) {
    return true;
  }
  return CAPABILITY_ACTIONS.some((action) => text.includes(action)) && includesAny(text, CAPABILITY_NOUNS);
}

export interface CapabilityAuditInput {
  request: TaskRequest;
  risk: RiskLevel;
  installedSkillId?: string;
  officialSkillPackages?: SkillPackage[];
  customSkillPackages?: SkillPackage[];
  timestamp?: string;
}

export function selectExecutionPath(input: CapabilityAuditInput): {
  executionPath: ChangeExecutionPath;
  suggestedSkillPackageId?: string;
  preferredSkillId?: string;
  reasonCode: string;
} {
  if (input.installedSkillId) {
    return {
      executionPath: "use_installed_capability",
      preferredSkillId: input.installedSkillId,
      reasonCode: "installed_capability_available",
    };
  }

  const official = (input.officialSkillPackages || [])[0];
  if (official) {
    return {
      executionPath: "install_official_skill",
      suggestedSkillPackageId: official.packageId,
      reasonCode: "official_skill_available",
    };
  }

  const custom = (input.customSkillPackages || [])[0];
  if (custom) {
    return {
      executionPath: "install_custom_skill",
      suggestedSkillPackageId: custom.packageId,
      reasonCode: "custom_skill_available",
    };
  }

  return {
    executionPath: "self_modify",
    reasonCode: "self_modification_required",
  };
}

export function requiresAuditApproval(
  executionPath: ChangeExecutionPath,
  changeScope: ChangeScope,
  risk: RiskLevel
): boolean {
  if (executionPath === "install_official_skill") return true;
  if (executionPath === "install_custom_skill") return true;
  if (changeScope === "system") return true;
  if (risk === "high") return true;
  return false;
}

export function auditCapability(input: CapabilityAuditInput): CapabilityAuditDecision {
  const changeScope = inferChangeScope(input.request);
  const selected = selectExecutionPath(input);
  const approvalRequired = requiresAuditApproval(selected.executionPath, changeScope, input.risk);

  return {
    companyId: input.request.company.companyId,
    workspaceId: input.request.workspace.workspaceId,
    channelId: input.request.channelId,
    projectId: input.request.projectId,
    changeScope,
    executionPath: selected.executionPath,
    risk: input.risk,
    approvalRequired,
    reasonCode: approvalRequired ? `${selected.reasonCode}_review_required` : selected.reasonCode,
    preferredSkillId: selected.preferredSkillId,
    suggestedSkillPackageId: selected.suggestedSkillPackageId,
    createdAt: input.timestamp || nowIso(),
  };
}
