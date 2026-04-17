import test from "node:test";
import assert from "node:assert/strict";

import { resolveCapabilityEngine } from "./decision-engine.js";
import { Registry } from "./registry.js";
import type { SkillInstallation, TaskRequest } from "./contracts.js";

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

function makeImportedInstallation(): SkillInstallation {
  return {
    installationId: "skill_install_1",
    companyId: "co_1",
    packageId: "openclaw_browser_intake",
    source: "custom",
    trustLevel: "custom",
    trustZone: "custom_package",
    title: "Browser intake",
    summary: "Imported intake capability.",
    capabilityTypes: ["skill_package"],
    runtime: "metadata_only",
    status: "installed",
    externalMetadata: {
      ecosystem: "openclaw",
      sourceReference: "https://example.com/browser-intake",
      manifestFormat: "hybrid",
      runtimeStatus: "compatible_metadata_only",
      adapterReviewStatus: "compatible",
      mappedAppId: "browser",
      mappedSkillId: "browser_open_site",
      mappedLane: "workflow_tool",
      sourceDigest: "sha256:test",
      importedAt: "2026-04-10T00:00:00.000Z",
    },
    createdAt: "2026-04-10T00:00:00.000Z",
    updatedAt: "2026-04-10T00:00:00.000Z",
  };
}

test("resolveCapabilityEngine suggests official packages for extension requests", () => {
  const registry = new Registry();
  const defaultApp = registry.resolveApp("add customer intake workflow");
  const defaultSkill = registry.resolveSkill(defaultApp.appId, "add customer intake workflow");

  const resolution = resolveCapabilityEngine({
    request: makeRequest("add customer intake workflow inside ChipOS"),
    risk: "low",
    registry,
    installedSkills: [],
    defaultApp,
    defaultSkill,
  });

  assert.equal(resolution.capabilityExtension, true);
  assert.equal(resolution.capabilityDecision.executionPath, "install_official_skill");
  assert.equal(resolution.capabilityDecision.suggestedSkillPackageId, "official_customer_intake");
  assert.equal(resolution.skillPackageSuggestions.officialSkillPackages[0]?.packageId, "official_customer_intake");
});

test("resolveCapabilityEngine maps imported custom packages into app, skill, and lane", () => {
  const registry = new Registry();
  const request = makeRequest("use browser intake to open the lead form");
  const defaultApp = registry.resolveApp(request.input.text);
  const defaultSkill = registry.resolveSkill(defaultApp.appId, request.input.text);

  const resolution = resolveCapabilityEngine({
    request,
    risk: "low",
    registry,
    installedSkills: [makeImportedInstallation()],
    defaultApp,
    defaultSkill,
  });

  assert.equal(resolution.capabilityDecision.executionPath, "use_installed_capability");
  assert.equal(resolution.installedCapability?.packageId, "openclaw_browser_intake");
  assert.equal(resolution.app.appId, "browser");
  assert.equal(resolution.skill.skillId, "browser_open_site");
  assert.equal(resolution.requestedLane, "workflow_tool");
});
