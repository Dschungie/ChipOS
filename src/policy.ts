import type {
  CompanyPolicy,
  CompanyRef,
  DataClassification,
  ExecutionBias,
  Jurisdiction,
  LaneName,
  PolicyDecision,
  RiskLevel,
} from "./contracts.js";

const RESTRICTED_TERMS = ["passport", "payroll", "medical", "health", "bank account", "national id", "government id"];
const CONFIDENTIAL_TERMS = ["contract", "employee", "customer", "source code", "repo", "legal", "finance"];

export function classifyDataSensitivity(text: string, explicit?: DataClassification): DataClassification {
  if (explicit) return explicit;
  const normalized = text.toLowerCase();
  if (RESTRICTED_TERMS.some((term) => normalized.includes(term))) return "restricted";
  if (CONFIDENTIAL_TERMS.some((term) => normalized.includes(term))) return "confidential";
  if (normalized.includes("internal") || normalized.includes("workflow") || normalized.includes("team")) return "internal";
  return "public";
}

function defaultPolicyForJurisdiction(companyId: string, jurisdiction: Jurisdiction): CompanyPolicy {
  const executionBias: ExecutionBias = "prefer_local";
  switch (jurisdiction) {
    case "EU":
      return {
        companyId,
        primaryJurisdiction: "EU",
        deploymentMode: "regional_private",
        defaultDataRegion: "eu",
        executionBias,
        allowedProviderClasses: ["regional", "local"],
        requireLocalForRestrictedData: true,
        allowCrossBorderTransfer: false,
        allowCloudTraining: false,
        approvedCloudVendors: [],
        retentionDays: 365,
        notes: "EU-first baseline with region-locked execution and local-only path for restricted data.",
      };
    case "VN":
      return {
        companyId,
        primaryJurisdiction: "VN",
        deploymentMode: "sovereign_local",
        defaultDataRegion: "vn",
        executionBias,
        allowedProviderClasses: ["local"],
        requireLocalForRestrictedData: true,
        allowCrossBorderTransfer: false,
        allowCloudTraining: false,
        approvedCloudVendors: [],
        retentionDays: 365,
        notes: "Vietnam sovereignty-first baseline with in-country local execution.",
      };
    case "US":
      return {
        companyId,
        primaryJurisdiction: "US",
        deploymentMode: "cloud_shared",
        defaultDataRegion: "us",
        executionBias,
        allowedProviderClasses: ["cloud", "regional", "local"],
        requireLocalForRestrictedData: false,
        allowCrossBorderTransfer: true,
        allowCloudTraining: false,
        approvedCloudVendors: ["approved-cloud"],
        retentionDays: 365,
        notes: "US baseline with optional cloud, regional, and local execution.",
      };
    case "GLOBAL":
    default:
      return {
        companyId,
        primaryJurisdiction: "GLOBAL",
        deploymentMode: "private_vpc",
        defaultDataRegion: "sg",
        executionBias,
        allowedProviderClasses: ["regional", "local"],
        requireLocalForRestrictedData: true,
        allowCrossBorderTransfer: false,
        allowCloudTraining: false,
        approvedCloudVendors: [],
        retentionDays: 365,
        notes: "Safe default for a new company before stricter deployment choices are made.",
      };
  }
}

export class CompanyPolicyStore {
  private readonly policies = new Map<string, CompanyPolicy>();

  loadSnapshot(snapshot: Record<string, CompanyPolicy>): void {
    this.policies.clear();
    for (const [companyId, policy] of Object.entries(snapshot)) {
      this.policies.set(companyId, policy);
    }
  }

  exportSnapshot(): Record<string, CompanyPolicy> {
    return Object.fromEntries(this.policies.entries());
  }

  getOrCreate(company: CompanyRef): CompanyPolicy {
    const existing = this.policies.get(company.companyId);
    if (existing) return existing;
    const created = defaultPolicyForJurisdiction(company.companyId, company.primaryJurisdiction || "GLOBAL");
    this.policies.set(company.companyId, created);
    return created;
  }

  get(companyId: string): CompanyPolicy | null {
    return this.policies.get(companyId) || null;
  }

  delete(companyId: string): boolean {
    return this.policies.delete(companyId);
  }

  upsert(companyId: string, patch: Partial<CompanyPolicy> & { primaryJurisdiction?: Jurisdiction }): CompanyPolicy {
    const current =
      this.policies.get(companyId) || defaultPolicyForJurisdiction(companyId, patch.primaryJurisdiction || "GLOBAL");
    const next: CompanyPolicy = {
      ...current,
      ...patch,
      companyId,
    };
    this.policies.set(companyId, next);
    return next;
  }
}

export function resolvePolicyDecision(
  policy: CompanyPolicy,
  lane: LaneName,
  dataClassification: DataClassification,
  risk: RiskLevel
): PolicyDecision {
  if (policy.deploymentMode === "sovereign_local") {
    return {
      providerClass: "local",
      providerRegion: policy.defaultDataRegion,
      enforcedBy: "deployment_mode",
      requiresHumanReview: dataClassification === "restricted" || risk === "high",
      reasonCode: "sovereign_local_required",
    };
  }

  if (dataClassification === "restricted" && policy.requireLocalForRestrictedData) {
    return {
      providerClass: "local",
      providerRegion: policy.defaultDataRegion,
      enforcedBy: "restricted_data_policy",
      requiresHumanReview: true,
      reasonCode: "restricted_data_local_only",
    };
  }

  if (policy.primaryJurisdiction === "EU" && !policy.allowCrossBorderTransfer) {
    return {
      providerClass: policy.allowedProviderClasses.includes("regional") ? "regional" : "local",
      providerRegion: policy.defaultDataRegion,
      enforcedBy: "eu_region_lock",
      requiresHumanReview: risk === "high",
      reasonCode: "eu_region_locked_execution",
    };
  }

  if (policy.primaryJurisdiction === "VN") {
    return {
      providerClass: "local",
      providerRegion: policy.defaultDataRegion,
      enforcedBy: "vn_data_boundary",
      requiresHumanReview: dataClassification !== "public" || risk === "high",
      reasonCode: "vn_local_execution_required",
    };
  }

  if (lane === "codex" && policy.allowedProviderClasses.includes("local") && dataClassification === "confidential") {
    return {
      providerClass: "local",
      providerRegion: policy.defaultDataRegion,
      enforcedBy: "confidential_code_path",
      requiresHumanReview: false,
      reasonCode: "confidential_code_local_preferred",
    };
  }

  if (policy.allowedProviderClasses.includes("cloud")) {
    return {
      providerClass: "cloud",
      providerRegion: policy.defaultDataRegion,
      enforcedBy: "default_cloud_policy",
      requiresHumanReview: risk === "high",
      reasonCode: "cloud_execution_allowed",
    };
  }

  return {
    providerClass: policy.allowedProviderClasses.includes("regional") ? "regional" : "local",
    providerRegion: policy.defaultDataRegion,
    enforcedBy: "fallback_provider_policy",
    requiresHumanReview: false,
    reasonCode: "fallback_non_cloud_execution",
  };
}
