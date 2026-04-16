import test from "node:test";
import assert from "node:assert/strict";

import { auditCapability, inferChangeScope, isCapabilityExtensionRequest } from "./capability-audit.js";
import type { SkillPackage, TaskRequest } from "./contracts.js";

function makeRequest(text: string): TaskRequest {
  return {
    company: {
      companyId: "co_1",
      name: "Example Co",
    },
    workspace: {
      workspaceId: "ws_1",
      companyId: "co_1",
      name: "Main",
    },
    actor: {
      actorId: "actor_1",
      workspaceId: "ws_1",
      name: "Owner",
      role: "owner",
      isOwner: true,
    },
    channelId: "channel_general",
    projectId: "project_1",
    input: {
      text,
    },
  };
}

function makePackage(packageId: string, source: SkillPackage["source"]): SkillPackage {
  return {
    packageId,
    source,
    trustLevel: source === "official" ? "official" : "custom",
    trustZone: source === "official" ? "official_package" : "custom_package",
    slug: packageId,
    title: packageId,
    summary: packageId,
    capabilityTypes: ["skill_package"],
    runtime: "worker",
    supportedHumanLanguages: ["en"],
    supportedProgrammingLanguages: ["typescript"],
    requiresElevatedApproval: source === "custom",
    createdAt: "2026-04-01T00:00:00.000Z",
    updatedAt: "2026-04-01T00:00:00.000Z",
  };
}

test("inferChangeScope marks system requests as system scope", () => {
  const scope = inferChangeScope(makeRequest("restart the nginx service and update the server"));
  assert.equal(scope, "system");
});

test("isCapabilityExtensionRequest detects requests to add or install new ChipOS capabilities", () => {
  assert.equal(isCapabilityExtensionRequest(makeRequest("install a customer intake workflow inside ChipOS")), true);
  assert.equal(isCapabilityExtensionRequest(makeRequest("fix the bug in the onboarding flow")), false);
});

test("auditCapability prefers installed capability before install or self-modify", () => {
  const decision = auditCapability({
    request: makeRequest("add invoice approvals"),
    risk: "medium",
    installedSkillId: "workflow_invoice_approval",
    officialSkillPackages: [makePackage("official_invoice_approval", "official")],
    customSkillPackages: [makePackage("custom_invoice_approval", "custom")],
    timestamp: "2026-04-01T00:00:00.000Z",
  });

  assert.equal(decision.executionPath, "use_installed_capability");
  assert.equal(decision.preferredSkillId, "workflow_invoice_approval");
  assert.equal(decision.approvalRequired, false);
  assert.equal(decision.reasonCode, "installed_capability_available");
});

test("auditCapability prefers official skill install before custom skill or self-modify", () => {
  const decision = auditCapability({
    request: makeRequest("add customer intake workflow"),
    risk: "low",
    officialSkillPackages: [makePackage("official_customer_intake", "official")],
    customSkillPackages: [makePackage("custom_customer_intake", "custom")],
    timestamp: "2026-04-01T00:00:00.000Z",
  });

  assert.equal(decision.executionPath, "install_official_skill");
  assert.equal(decision.suggestedSkillPackageId, "official_customer_intake");
  assert.equal(decision.approvalRequired, true);
  assert.equal(decision.reasonCode, "official_skill_available_review_required");
});

test("auditCapability requires approval for custom skills", () => {
  const decision = auditCapability({
    request: makeRequest("install the uploaded CRM sync module"),
    risk: "low",
    customSkillPackages: [makePackage("custom_crm_sync", "custom")],
    timestamp: "2026-04-01T00:00:00.000Z",
  });

  assert.equal(decision.executionPath, "install_custom_skill");
  assert.equal(decision.approvalRequired, true);
  assert.equal(decision.reasonCode, "custom_skill_available_review_required");
});

test("auditCapability requires approval for system-scope self-modification", () => {
  const decision = auditCapability({
    request: makeRequest("change the server firewall and restart the service"),
    risk: "medium",
    timestamp: "2026-04-01T00:00:00.000Z",
  });

  assert.equal(decision.executionPath, "self_modify");
  assert.equal(decision.changeScope, "system");
  assert.equal(decision.approvalRequired, true);
  assert.equal(decision.reasonCode, "self_modification_required_review_required");
});
