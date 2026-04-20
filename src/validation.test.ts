import test from "node:test";
import assert from "node:assert/strict";
import {
  ValidationError,
  parseChannelActivationPayload,
  parseChannelPayload,
  parseCredentialIssuePayload,
  parseCredentialRotationPayload,
  parseDiscoveredProjectAdoptionPayload,
  parseEngineConnectionPayload,
  parseEngineVerificationPayload,
  parseFrontierDispatchPayload,
  parseFrontierRecoveryPayload,
  parseFrontierTriagePayload,
  parseFrontierMergePayload,
  parseFrontierObjectivePayload,
  parseFrontierShardPlanPayload,
  parseFrontierValidationPayload,
  parseMemoryCreatePayload,
  parseOwnerLoginPayload,
  parseOwnerProfilePayload,
  parseOpenClawSkillImportPayload,
  parsePolicyPatchPayload,
  parseProjectActivationPayload,
  parseProjectRootPayload,
  parseRecoveryStatePayload,
  parseSkillAdapterReviewPayload,
  parseSetupDispatchPayload,
  parseSetupResumePayload,
  parseSetupStepUpdatePayload,
  parseSkillInstallationUpdatePayload,
  parseSkillInstallPayload,
  parseStagedRevisionPayload,
  parseTaskRequestPayload,
} from "./validation.js";

test("parseTaskRequestPayload rejects mismatched workspace company ids", () => {
  assert.throws(
    () =>
      parseTaskRequestPayload({
        company: { companyId: "c1", name: "Company" },
        workspace: { workspaceId: "w1", companyId: "c2", name: "Workspace" },
        actor: { actorId: "a1", workspaceId: "w1", name: "Actor", role: "owner" },
        input: { text: "Hello" },
      }),
    ValidationError
  );
});

test("parseTaskRequestPayload rejects mismatched actor workspace ids", () => {
  assert.throws(
    () =>
      parseTaskRequestPayload({
        company: { companyId: "c1", name: "Company" },
        workspace: { workspaceId: "w1", companyId: "c1", name: "Workspace" },
        actor: { actorId: "a1", workspaceId: "w2", name: "Actor", role: "owner" },
        input: { text: "Hello" },
      }),
    ValidationError
  );
});

test("parsePolicyPatchPayload rejects empty policy updates", () => {
  assert.throws(() => parsePolicyPatchPayload({}), ValidationError);
});

test("parsePolicyPatchPayload accepts partial updates without forcing jurisdiction", () => {
  const parsed = parsePolicyPatchPayload({ retentionDays: 90 });
  assert.equal(parsed.retentionDays, 90);
  assert.equal(parsed.primaryJurisdiction, undefined);
});

test("parsePolicyPatchPayload accepts execution bias updates", () => {
  const parsed = parsePolicyPatchPayload({ executionBias: "prefer_cloud" });
  assert.equal(parsed.executionBias, "prefer_cloud");
});

test("parseTaskRequestPayload requires actor.isOwner to be a boolean when present", () => {
  assert.throws(
    () =>
      parseTaskRequestPayload({
        company: { companyId: "c1", name: "Company" },
        workspace: { workspaceId: "w1", companyId: "c1", name: "Workspace" },
        actor: { actorId: "a1", workspaceId: "w1", name: "Actor", role: "owner", isOwner: "false" },
        input: { text: "Hello" },
      }),
    ValidationError
  );
});

test("parseMemoryCreatePayload rejects invalid glyph sources", () => {
  assert.throws(
    () =>
      parseMemoryCreatePayload("c1", {
        title: "Workflow note",
        body: "Important detail",
        glyphs: [{ glyphId: "g1", weight: 1, source: "mystery" }],
      }),
    ValidationError
  );
});

test("parseCredentialIssuePayload accepts bounded expiry days", () => {
  const parsed = parseCredentialIssuePayload({ label: "ops", expiresInDays: 30 });
  assert.equal(parsed.expiresInDays, 30);
});

test("parseCredentialRotationPayload rejects invalid expiry days", () => {
  assert.throws(() => parseCredentialRotationPayload({ expiresInDays: 0 }), ValidationError);
});

test("parseOwnerProfilePayload accepts supported founder languages", () => {
  const parsed = parseOwnerProfilePayload("c1", {
    email: "founder@example.com",
    preferredLanguage: "vi",
    password: "founder-secret",
  });
  assert.equal(parsed.preferredLanguage, "vi");
  assert.equal(parsed.password, "founder-secret");
});

test("parseOwnerProfilePayload rejects short passwords", () => {
  assert.throws(
    () =>
      parseOwnerProfilePayload("c1", {
        email: "founder@example.com",
        preferredLanguage: "en",
        password: "short",
      }),
    ValidationError
  );
});

test("parseOwnerLoginPayload requires email and password", () => {
  const parsed = parseOwnerLoginPayload("c1", {
    email: "founder@example.com",
    password: "founder-secret",
  });
  assert.equal(parsed.companyId, "c1");
  assert.equal(parsed.email, "founder@example.com");
});

test("parseChannelPayload rejects missing bound project ids", () => {
  assert.throws(
    () =>
      parseChannelPayload("c1", {
        workspaceId: "w1",
        name: "General",
      }),
    ValidationError
  );
});

test("parseChannelPayload accepts optional parent channel ids", () => {
  const parsed = parseChannelPayload("c1", {
    workspaceId: "w1",
    kind: "project",
    name: "Landing page",
    boundProjectId: "project_1",
    parentChannelId: "channel_root",
  });
  assert.equal(parsed.parentChannelId, "channel_root");
});

test("parseChannelActivationPayload requires a workspace id", () => {
  const parsed = parseChannelActivationPayload("c1", "channel_1", {
    workspaceId: "w1",
  });
  assert.equal(parsed.companyId, "c1");
  assert.equal(parsed.channelId, "channel_1");
  assert.equal(parsed.workspaceId, "w1");
  assert.throws(() => parseChannelActivationPayload("c1", "channel_1", {}), ValidationError);
});

test("parseSetupStepUpdatePayload requires a workspace id and step status", () => {
  const parsed = parseSetupStepUpdatePayload("c1", "setup_step_1", {
    workspaceId: "w1",
    status: "completed",
  });
  assert.equal(parsed.companyId, "c1");
  assert.equal(parsed.setupStepId, "setup_step_1");
  assert.equal(parsed.workspaceId, "w1");
  assert.equal(parsed.status, "completed");
  assert.throws(
    () => parseSetupStepUpdatePayload("c1", "setup_step_1", { workspaceId: "w1" }),
    ValidationError
  );
});

test("parseSetupResumePayload requires a workspace id", () => {
  const parsed = parseSetupResumePayload("c1", {
    workspaceId: "w1",
  });
  assert.equal(parsed.companyId, "c1");
  assert.equal(parsed.workspaceId, "w1");
  assert.throws(() => parseSetupResumePayload("c1", {}), ValidationError);
});

test("parseSetupDispatchPayload accepts an optional channel id", () => {
  const parsed = parseSetupDispatchPayload("c1", {
    workspaceId: "w1",
    channelId: "channel_1",
    automatic: true,
  });
  assert.equal(parsed.companyId, "c1");
  assert.equal(parsed.workspaceId, "w1");
  assert.equal(parsed.channelId, "channel_1");
  assert.equal(parsed.automatic, true);
  assert.throws(() => parseSetupDispatchPayload("c1", {}), ValidationError);
});

test("parseFrontierObjectivePayload accepts bounded frontier definitions", () => {
  const parsed = parseFrontierObjectivePayload("c1", {
    workspaceId: "w1",
    kind: "crawl",
    title: "VN chamber crawl",
    objective: "Split the chamber directory into bounded alphabet shards.",
    shardStrategy: "alphabet_range",
    sourceLabel: "Vietnam Chamber",
  });
  assert.equal(parsed.companyId, "c1");
  assert.equal(parsed.kind, "crawl");
  assert.equal(parsed.shardStrategy, "alphabet_range");
});

test("parseFrontierShardPlanPayload requires at least one shard", () => {
  assert.throws(
    () =>
      parseFrontierShardPlanPayload("c1", "frontier_1", {
        shards: [],
      }),
    ValidationError
  );
});

test("parseFrontierDispatchPayload accepts optional channel routing", () => {
  const parsed = parseFrontierDispatchPayload("c1", "frontier_1", {
    channelId: "channel_1",
    automatic: true,
  });
  assert.equal(parsed.companyId, "c1");
  assert.equal(parsed.frontierId, "frontier_1");
  assert.equal(parsed.channelId, "channel_1");
  assert.equal(parsed.automatic, true);
});

test("parseFrontierMergePayload accepts an optional shard id", () => {
  const parsed = parseFrontierMergePayload("c1", "frontier_1", {
    shardId: "shard_1",
  });
  assert.equal(parsed.companyId, "c1");
  assert.equal(parsed.frontierId, "frontier_1");
  assert.equal(parsed.shardId, "shard_1");
});

test("parseFrontierValidationPayload accepts an optional shard id", () => {
  const parsed = parseFrontierValidationPayload("c1", "frontier_1", {
    shardId: "shard_1",
  });
  assert.equal(parsed.companyId, "c1");
  assert.equal(parsed.frontierId, "frontier_1");
  assert.equal(parsed.shardId, "shard_1");
});

test("parseFrontierRecoveryPayload accepts an optional shard id", () => {
  const parsed = parseFrontierRecoveryPayload("c1", "frontier_1", {
    shardId: "shard_1",
  });
  assert.equal(parsed.companyId, "c1");
  assert.equal(parsed.frontierId, "frontier_1");
  assert.equal(parsed.shardId, "shard_1");
});

test("parseFrontierTriagePayload requires a shard id and accepts a review decision", () => {
  const parsed = parseFrontierTriagePayload("c1", "frontier_1", {
    shardId: "shard_1",
    reviewDecision: "safe_to_continue",
    reviewNote: "Structured result looks safe after founder review.",
  });
  assert.equal(parsed.companyId, "c1");
  assert.equal(parsed.frontierId, "frontier_1");
  assert.equal(parsed.shardId, "shard_1");
  assert.equal(parsed.reviewDecision, "safe_to_continue");
  assert.equal(parsed.reviewNote, "Structured result looks safe after founder review.");
  assert.throws(() => parseFrontierTriagePayload("c1", "frontier_1", {}), ValidationError);
});

test("parseProjectRootPayload requires a root path", () => {
  assert.throws(
    () =>
      parseProjectRootPayload("c1", {
        workspaceId: "w1",
        label: "Main",
      }),
    ValidationError
  );
});

test("parseProjectActivationPayload requires a workspace id", () => {
  assert.throws(
    () =>
      parseProjectActivationPayload("c1", "project_1", {
        channelName: "General",
      }),
    ValidationError
  );
});

test("parseDiscoveredProjectAdoptionPayload requires a root path", () => {
  assert.throws(
    () =>
      parseDiscoveredProjectAdoptionPayload("c1", {
        workspaceId: "w1",
      }),
    ValidationError
  );
});

test("parseEngineConnectionPayload accepts codex account-login connections", () => {
  const parsed = parseEngineConnectionPayload("c1", {
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });
  assert.equal(parsed.kind, "codex");
  assert.equal(parsed.authMode, "account_login");
});

test("parseEngineVerificationPayload requires an API key for api_key verification", () => {
  assert.throws(
    () =>
      parseEngineVerificationPayload("c1", {
        installerFlavor: "codex",
        authMode: "api_key",
      }),
    ValidationError
  );
});

test("parseEngineVerificationPayload defaults to account-login instead of API-key verification", () => {
  const parsed = parseEngineVerificationPayload("c1", {
    installerFlavor: "codex",
  });
  assert.equal(parsed.authMode, "account_login");
});

test("parseSkillInstallPayload accepts official and custom skill install requests", () => {
  const official = parseSkillInstallPayload("c1", {
    packageId: "official_customer_intake",
    source: "official",
  });
  assert.equal(official.packageId, "official_customer_intake");

  const custom = parseSkillInstallPayload("c1", {
    packageId: "custom_crm_sync",
    source: "custom",
    title: "CRM sync",
    summary: "Private CRM sync workflow",
  });
  assert.equal(custom.source, "custom");
  assert.equal(custom.title, "CRM sync");
});

test("parseSkillInstallationUpdatePayload accepts lifecycle updates", () => {
  const parsed = parseSkillInstallationUpdatePayload("c1", "skill_1", {
    status: "failed",
    failureReason: "download_error",
  });
  assert.equal(parsed.status, "failed");
  assert.equal(parsed.failureReason, "download_error");
});

test("parseOpenClawSkillImportPayload accepts local and https references", () => {
  const local = parseOpenClawSkillImportPayload("c1", {
    reference: "./skills/customer-intake",
  });
  assert.equal(local.reference, "./skills/customer-intake");

  const remote = parseOpenClawSkillImportPayload("c1", {
    reference: "https://example.com/SKILL.md",
    packageId: "openclaw_customer_intake",
  });
  assert.equal(remote.packageId, "openclaw_customer_intake");
});

test("parseOpenClawSkillImportPayload rejects insecure http references", () => {
  assert.throws(
    () =>
      parseOpenClawSkillImportPayload("c1", {
        reference: "http://example.com/SKILL.md",
      }),
    ValidationError
  );
});

test("parseSkillAdapterReviewPayload defaults promoteInstalled to true", () => {
  const parsed = parseSkillAdapterReviewPayload("c1", "skill_1", {});
  assert.equal(parsed.companyId, "c1");
  assert.equal(parsed.installationId, "skill_1");
  assert.equal(parsed.promoteInstalled, true);
});

test("parseSkillAdapterReviewPayload accepts explicit promotion control", () => {
  const parsed = parseSkillAdapterReviewPayload("c1", "skill_1", {
    promoteInstalled: false,
  });
  assert.equal(parsed.promoteInstalled, false);
});

test("parseRecoveryStatePayload accepts rollback availability", () => {
  const parsed = parseRecoveryStatePayload("c1", {
    status: "rollback_available",
    recoveryPageEnabled: true,
  });
  assert.equal(parsed.status, "rollback_available");
});

test("parseStagedRevisionPayload requires a valid scope and summary", () => {
  const parsed = parseStagedRevisionPayload("c1", {
    workspaceId: "w1",
    summary: "Add onboarding flow",
    rootPath: "/srv/chipos",
    scope: "application",
  });
  assert.equal(parsed.scope, "application");
});
