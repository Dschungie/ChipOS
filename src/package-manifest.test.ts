import test from "node:test";
import assert from "node:assert/strict";

import {
  assertValidCapabilitySlot,
  assertValidPackageManifest,
  assertValidSkillPackage,
  derivePackageTrustZone,
  validatePackageManifest,
} from "./package-manifest.js";
import type { ChipPackageManifest, SkillPackage } from "./contracts.js";

function makeManifest(overrides: Partial<ChipPackageManifest> = {}): ChipPackageManifest {
  return {
    packageId: "chip_memory_core",
    slug: "chip_memory_core",
    title: "Chip memory core",
    summary: "Protected memory contract.",
    capabilityTypes: ["memory_engine"],
    trustZone: "protected_base",
    runtime: "builtin",
    slot: "memory_engine",
    supportedHumanLanguages: ["en"],
    supportedProgrammingLanguages: ["typescript"],
    requiresElevatedApproval: false,
    createdAt: "2026-04-10T00:00:00.000Z",
    updatedAt: "2026-04-10T00:00:00.000Z",
    ...overrides,
  };
}

function makeSkillPackage(overrides: Partial<SkillPackage> = {}): SkillPackage {
  return {
    ...makeManifest({
      packageId: "official_customer_intake",
      slug: "official_customer_intake",
      title: "Customer intake workflow",
      summary: "Customer intake workflow.",
      capabilityTypes: ["skill_package"],
      trustZone: "official_package",
      runtime: "worker",
      slot: undefined,
    }),
    source: "official",
    trustLevel: "official",
    ...overrides,
  };
}

test("derivePackageTrustZone maps official and custom packages into package trust zones", () => {
  assert.equal(derivePackageTrustZone("official", "official"), "official_package");
  assert.equal(derivePackageTrustZone("custom", "custom"), "custom_package");
});

test("validatePackageManifest requires slot-aligned capability types", () => {
  const issues = validatePackageManifest(
    makeManifest({
      capabilityTypes: ["skill_package"],
    })
  );
  assert.deepEqual(issues, ["memory_engine slot requires capability type memory_engine"]);
});

test("assertValidSkillPackage rejects trust-zone drift", () => {
  assert.throws(
    () =>
      assertValidSkillPackage(
        makeSkillPackage({
          trustZone: "custom_package",
        })
      ),
    /trustZone custom_package does not match official\/official/i
  );
});

test("assertValidCapabilitySlot enforces the slot's accepted capability type", () => {
  assert.throws(
    () =>
      assertValidCapabilitySlot({
        slot: "approval_engine",
        title: "Approval engine",
        summary: "Approval slot",
        acceptedCapabilityTypes: ["skill_package"],
        defaultPackageId: "chip_approval_core",
        runtime: "builtin",
        trustZone: "protected_base",
        protectedByDefault: true,
      }),
    /acceptedCapabilityTypes must include approval_engine/i
  );
});

test("assertValidPackageManifest accepts a protected base manifest", () => {
  assert.equal(assertValidPackageManifest(makeManifest()).packageId, "chip_memory_core");
});
