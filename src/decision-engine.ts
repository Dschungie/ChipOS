import { auditCapability, isCapabilityExtensionRequest } from "./capability-audit.js";
import type {
  CapabilityAuditDecision,
  ChipApp,
  ChipSkill,
  LaneName,
  RiskLevel,
  SkillInstallation,
  SkillPackage,
  TaskRequest,
} from "./contracts.js";

export interface CapabilityRegistryResolver {
  findExplicitInstalledSkill(input: string, installedSkills: SkillInstallation[]): SkillInstallation | null;
  matchInstalledSkillPackage(input: string, installedSkills: SkillInstallation[]): SkillInstallation | null;
  suggestSkillPackages(input: string): {
    officialSkillPackages: SkillPackage[];
    customSkillPackages: SkillPackage[];
  };
  getApp(appId: string): ChipApp | null;
  resolveSkill(appId: string, input: string, requestedSkillId?: string): ChipSkill;
}

export interface ResolveCapabilityEngineInput {
  request: TaskRequest;
  risk: RiskLevel;
  registry: CapabilityRegistryResolver;
  installedSkills: SkillInstallation[];
  defaultApp: ChipApp;
  defaultSkill: ChipSkill;
}

export interface CapabilityEngineResolution {
  capabilityExtension: boolean;
  installedCapability: SkillInstallation | null;
  skillPackageSuggestions: {
    officialSkillPackages: SkillPackage[];
    customSkillPackages: SkillPackage[];
  };
  capabilityDecision: CapabilityAuditDecision;
  app: ChipApp;
  skill: ChipSkill;
  requestedLane: LaneName;
}

export function resolveCapabilityEngine(input: ResolveCapabilityEngineInput): CapabilityEngineResolution {
  const capabilityExtension = isCapabilityExtensionRequest(input.request);
  const explicitInstalledCapability = input.registry.findExplicitInstalledSkill(
    input.request.input.text,
    input.installedSkills
  );
  const installedCapability =
    explicitInstalledCapability ||
    (capabilityExtension
      ? input.registry.matchInstalledSkillPackage(input.request.input.text, input.installedSkills)
      : null);
  const skillPackageSuggestions = capabilityExtension
    ? input.registry.suggestSkillPackages(input.request.input.text)
    : { officialSkillPackages: [], customSkillPackages: [] };
  const capabilityDecision = auditCapability({
    request: input.request,
    risk: input.risk,
    installedSkillId: installedCapability?.packageId || (capabilityExtension ? undefined : input.defaultSkill.skillId),
    officialSkillPackages: skillPackageSuggestions.officialSkillPackages,
    customSkillPackages: skillPackageSuggestions.customSkillPackages,
  });
  const importedMetadata = installedCapability?.externalMetadata;
  const app =
    capabilityDecision.executionPath === "use_installed_capability" &&
    installedCapability?.source === "custom" &&
    importedMetadata?.mappedAppId
      ? input.registry.getApp(importedMetadata.mappedAppId) || input.defaultApp
      : input.defaultApp;
  const skill =
    capabilityDecision.executionPath === "use_installed_capability" &&
    installedCapability?.source === "custom" &&
    importedMetadata?.mappedSkillId
      ? input.registry.resolveSkill(app.appId, input.request.input.text, importedMetadata.mappedSkillId)
      : capabilityDecision.executionPath === "use_installed_capability" &&
          installedCapability?.source === "custom" &&
          importedMetadata?.mappedAppId
        ? input.registry.resolveSkill(app.appId, input.request.input.text)
        : input.defaultSkill;
  const requestedLane =
    capabilityDecision.executionPath === "use_installed_capability" &&
    installedCapability?.source === "custom" &&
    importedMetadata?.mappedLane
      ? importedMetadata.mappedLane
      : skill.lanePreference || app.defaultLane;

  return {
    capabilityExtension,
    installedCapability,
    skillPackageSuggestions,
    capabilityDecision,
    app,
    skill,
    requestedLane,
  };
}
