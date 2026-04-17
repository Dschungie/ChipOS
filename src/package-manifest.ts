import type {
  CapabilitySlot,
  CapabilitySlotDefinition,
  CapabilityType,
  ChipPackageManifest,
  PackageTrustZone,
  SkillPackage,
  SkillSource,
  SkillTrustLevel,
} from "./contracts.js";

const SLOT_CAPABILITY_MAP: Record<CapabilitySlot, CapabilityType> = {
  provider_router: "provider",
  memory_engine: "memory_engine",
  context_engine: "context_engine",
  approval_engine: "approval_engine",
};

export function derivePackageTrustZone(
  source: SkillSource,
  trustLevel: SkillTrustLevel
): Extract<PackageTrustZone, "official_package" | "custom_package"> {
  return source === "official" && trustLevel === "official" ? "official_package" : "custom_package";
}

export function validatePackageManifest(manifest: ChipPackageManifest): string[] {
  const issues: string[] = [];
  if (!manifest.packageId.trim()) issues.push("packageId is required");
  if (!manifest.slug.trim()) issues.push("slug is required");
  if (!manifest.title.trim()) issues.push("title is required");
  if (!manifest.summary.trim()) issues.push("summary is required");
  if (!manifest.capabilityTypes.length) issues.push("at least one capability type is required");
  if (manifest.slot) {
    const requiredType = SLOT_CAPABILITY_MAP[manifest.slot];
    if (!manifest.capabilityTypes.includes(requiredType)) {
      issues.push(`${manifest.slot} slot requires capability type ${requiredType}`);
    }
  }
  if (manifest.trustZone === "protected_base" && manifest.requiresElevatedApproval) {
    issues.push("protected base manifests must not require elevated approval");
  }
  return issues;
}

export function assertValidPackageManifest(manifest: ChipPackageManifest): ChipPackageManifest {
  const issues = validatePackageManifest(manifest);
  if (issues.length) {
    throw new Error(`Invalid package manifest for ${manifest.packageId}: ${issues.join("; ")}`);
  }
  return manifest;
}

export function assertValidSkillPackage(pkg: SkillPackage): SkillPackage {
  assertValidPackageManifest(pkg);
  const expectedTrustZone = derivePackageTrustZone(pkg.source, pkg.trustLevel);
  if (pkg.trustZone !== expectedTrustZone) {
    throw new Error(
      `Invalid package manifest for ${pkg.packageId}: trustZone ${pkg.trustZone} does not match ${pkg.source}/${pkg.trustLevel}`
    );
  }
  return pkg;
}

export function assertValidCapabilitySlot(slot: CapabilitySlotDefinition): CapabilitySlotDefinition {
  if (!slot.acceptedCapabilityTypes.length) {
    throw new Error(`Invalid capability slot ${slot.slot}: acceptedCapabilityTypes must not be empty`);
  }
  if (!slot.acceptedCapabilityTypes.includes(SLOT_CAPABILITY_MAP[slot.slot])) {
    throw new Error(
      `Invalid capability slot ${slot.slot}: acceptedCapabilityTypes must include ${SLOT_CAPABILITY_MAP[slot.slot]}`
    );
  }
  return slot;
}
