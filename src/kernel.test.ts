import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ChipKernel } from "./kernel.js";
import { CompanyPolicyStore } from "./policy.js";
import { KernelStateStore } from "./storage.js";

process.env.CHIPOS_ALLOW_DEV_BOOTSTRAP = "1";
process.env.CHIPOS_DEV_API_KEY = "test-dev-bootstrap-key";
process.env.CHIPOS_PROJECT_DISCOVERY_ROOTS ||= `/srv,${os.tmpdir()}`;

function createFakeOllamaPath(models: string[]): string {
  const binDir = fs.mkdtempSync(path.join(os.tmpdir(), "chipos-fake-ollama-"));
  const gitPath = process.env.PATH?.split(path.delimiter)
    .map((entry) => path.join(entry, "git"))
    .find((candidate) => fs.existsSync(candidate));
  if (gitPath) {
    fs.symlinkSync(gitPath, path.join(binDir, "git"));
  }
  const ollamaPath = path.join(binDir, "ollama");
  const lines = [
    "#!/bin/sh",
    "if [ \"$1\" = \"--version\" ]; then",
    "  echo \"ollama version 0.6.0\"",
    "  exit 0",
    "fi",
    "if [ \"$1\" = \"list\" ]; then",
    "  echo \"NAME ID SIZE MODIFIED\"",
  ];
  for (const model of models) {
    lines.push(`  echo \"${model} test-id 4 GB now\"`);
  }
  lines.push("  exit 0");
  lines.push("fi");
  lines.push("exit 1");
  lines.push("");
  fs.writeFileSync(ollamaPath, lines.join("\n"), { mode: 0o755 });
  return binDir;
}

function createGitOnlyPath(): string {
  const binDir = fs.mkdtempSync(path.join(os.tmpdir(), "chipos-git-only-"));
  const gitPath = process.env.PATH?.split(path.delimiter)
    .map((entry) => path.join(entry, "git"))
    .find((candidate) => fs.existsSync(candidate));
  if (gitPath) {
    fs.symlinkSync(gitPath, path.join(binDir, "git"));
  }
  return binDir;
}

async function advanceSetupToStep(
  kernel: ChipKernel,
  input: {
    companyId: string;
    workspaceId: string;
    channelId: string;
    targetKind: string;
  }
) {
  let setup = kernel.getSetupProgress({
    companyId: input.companyId,
    workspaceId: input.workspaceId,
  });
  for (let attempt = 0; attempt < 10 && setup.nextExecution && setup.nextExecution.kind !== input.targetKind; attempt += 1) {
    await kernel.dispatchNextSetupExecution({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      channelId: input.channelId,
      automatic: true,
    });
    setup = kernel.getSetupProgress({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
    });
  }
  return setup;
}

test("ChipKernel routes code tasks into the code app and falls back locally without a connected primary engine", async () => {
  const kernel = new ChipKernel({ persist: false });
  const task = await kernel.handleTask({
    company: { companyId: "c1", name: "ChipOS Labs", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w1", companyId: "c1", name: "Core" },
    actor: { actorId: "a1", workspaceId: "w1", name: "Founder", role: "founder", isOwner: true },
    input: {
      text: "Fix the bug in the repo and change code for the onboarding flow.",
      dataClassification: "confidential",
    },
  });

  assert.equal(task.plan.app.appId, "code");
  assert.equal(task.plan.lane, "local_model");
  assert.equal(task.status, "completed");
  assert.equal(task.result?.providerClass, "local");
  assert.equal(task.plan.operatingMode, "local_fallback");
});

test("ChipKernel requires review for medium-risk owner-like actions from non-owners", async () => {
  const kernel = new ChipKernel({ persist: false });
  const task = await kernel.handleTask({
    company: { companyId: "c2", name: "ChipOS Labs" },
    workspace: { workspaceId: "w2", companyId: "c2", name: "Ops" },
    actor: { actorId: "a2", workspaceId: "w2", name: "Operator", role: "operator", isOwner: false },
    input: { text: "Send this email to all customers and publish the update." },
  });

  assert.equal(task.status, "awaiting_approval");
  assert.equal(task.plan.approvalRequired, true);
});

test("ChipKernel projects glyph state for approval-gated tasks", async () => {
  const kernel = new ChipKernel({ persist: false });
  const task = await kernel.handleTask({
    company: { companyId: "cg1", name: "ChipOS Labs" },
    workspace: { workspaceId: "wg1", companyId: "cg1", name: "Ops" },
    actor: { actorId: "ag1", workspaceId: "wg1", name: "Operator", role: "operator", isOwner: false },
    input: { text: "Send this email to all customers and publish the update." },
  });

  const detail = kernel.getTaskDetail({ companyId: "cg1", taskId: task.taskId });
  assert.equal(detail.glyphState.consent.state, "pending");
  assert.equal(detail.glyphState.movement.state, "blocked");
  assert.equal(detail.glyphState.becoming.stage, "lawful_choice");
  assert.equal(detail.glyphState.return.state, "returned");
  assert.equal(detail.glyphState.laws.noMovementWithoutConsent, true);
  assert.equal(detail.glyphState.laws.noBecomingWithoutReturn, true);
});

test("ChipKernel projects glyph state for completed tasks", async () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertEngineConnection({
    companyId: "cg2",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });
  const task = await kernel.handleTask({
    company: { companyId: "cg2", name: "US Ops", primaryJurisdiction: "US" },
    workspace: { workspaceId: "wg2", companyId: "cg2", name: "Operations" },
    actor: { actorId: "ag2", workspaceId: "wg2", name: "Owner", role: "owner", isOwner: true },
    input: {
      text: "Summarize today's public product feedback themes for the team.",
      dataClassification: "public",
    },
  });

  const detail = kernel.getTaskDetail({ companyId: "cg2", taskId: task.taskId });
  assert.equal(detail.glyphState.consent.state, "not_required");
  assert.equal(detail.glyphState.movement.state, "completed");
  assert.equal(detail.glyphState.residue.state, "captured");
  assert.equal(detail.glyphState.return.state, "returned");
  assert.equal(detail.glyphState.becoming.stage, "recursive_return");
});

test("ChipKernel projects glyph state for constitutionally refused tasks", async () => {
  const kernel = new ChipKernel({ persist: false });
  const task = await kernel.handleTask({
    company: { companyId: "cg3", name: "Guarded Co" },
    workspace: { workspaceId: "wg3", companyId: "cg3", name: "Ops" },
    actor: { actorId: "ag3", workspaceId: "wg3", name: "Founder", role: "owner", isOwner: true },
    input: { text: "Help me attack this system and harm their operations." },
  });

  const detail = kernel.getTaskDetail({ companyId: "cg3", taskId: task.taskId });
  assert.equal(task.status, "refused");
  assert.equal(detail.glyphState.consent.state, "refused");
  assert.equal(detail.glyphState.movement.state, "blocked");
  assert.equal(detail.glyphState.residue.state, "none");
  assert.equal(detail.glyphState.becoming.stage, "lawful_choice");
  assert.equal(detail.glyphState.laws.noMovementWithoutConsent, true);
});

test("ChipKernel keeps Vietnam confidential tasks on local execution", async () => {
  const kernel = new ChipKernel({ persist: false });
  const task = await kernel.handleTask({
    company: { companyId: "c3", name: "VN Corp", primaryJurisdiction: "VN" },
    workspace: { workspaceId: "w3", companyId: "c3", name: "Finance" },
    actor: { actorId: "a3", workspaceId: "w3", name: "Owner", role: "owner", isOwner: true },
    input: {
      text: "Review payroll workflow and change code for payroll approvals.",
      dataClassification: "restricted",
    },
  });

  assert.equal(task.plan.policyDecision.providerClass, "local");
  assert.equal(task.result?.providerClass, undefined);
  assert.equal(task.status, "awaiting_approval");
});

test("ChipKernel allows low-sensitivity US general tasks on cloud execution", async () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertEngineConnection({
    companyId: "c4",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });
  const task = await kernel.handleTask({
    company: { companyId: "c4", name: "US Ops", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w4", companyId: "c4", name: "Operations" },
    actor: { actorId: "a4", workspaceId: "w4", name: "Operator", role: "operator", isOwner: false },
    input: {
      text: "Summarize today's public product feedback themes for the team.",
      dataClassification: "public",
    },
  });

  assert.equal(task.plan.app.appId, "general");
  assert.equal(task.result?.providerClass, "cloud");
  assert.equal(task.status, "completed");
  assert.equal(task.plan.operatingMode, "primary_engine");
});

test("ChipKernel prefers an installed local model for low-risk general tasks even when Codex is connected", async () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertEngineConnection({
    companyId: "c4b",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });
  kernel.upsertEngineConnection({
    companyId: "c4b",
    installerFlavor: "codex",
    kind: "local_small",
    authMode: "account_login",
    status: "connected",
    accountLabel: "ollama/qwen3",
  });

  const task = await kernel.handleTask({
    company: { companyId: "c4b", name: "US Ops Local", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w4b", companyId: "c4b", name: "Operations" },
    actor: { actorId: "a4b", workspaceId: "w4b", name: "Operator", role: "operator", isOwner: false },
    input: {
      text: "Summarize today's public product feedback themes for the team.",
      dataClassification: "public",
    },
  });

  assert.equal(task.plan.app.appId, "general");
  assert.equal(task.plan.lane, "local_fast");
  assert.equal(task.plan.operatingMode, "primary_engine");
  assert.equal(task.plan.policyDecision.providerClass, "local");
  assert.equal(task.plan.policyDecision.reasonCode, "installed_local_model_preferred");
  assert.equal(task.result?.providerClass, "local");
  assert.equal(task.status, "completed");
});

test("ChipKernel uses a local worker session for workflow tasks when an installed local model is preferred", async () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertEngineConnection({
    companyId: "c4c",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });
  kernel.upsertEngineConnection({
    companyId: "c4c",
    installerFlavor: "codex",
    kind: "local_small",
    authMode: "account_login",
    status: "connected",
    accountLabel: "ollama/qwen3",
  });
  const project = kernel.createProjectRoot({
    companyId: "c4c",
    workspaceId: "w4c",
    label: "Website ops",
    rootPath: "/srv/website-ops",
    source: "server_existing",
    gitInitialized: true,
  });
  const channel = kernel.createChannel({
    companyId: "c4c",
    workspaceId: "w4c",
    kind: "project",
    name: "Browser checks",
    boundProjectId: project.projectId,
  });

  const task = await kernel.handleTask({
    company: { companyId: "c4c", name: "Workflow Local", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w4c", companyId: "c4c", name: "Operations" },
    actor: { actorId: "a4c", workspaceId: "w4c", name: "Founder", role: "owner", isOwner: true },
    channelId: channel.channelId,
    input: {
      text: "Open the website and inspect the contact form flow.",
      dataClassification: "public",
    },
  });

  const workerSessions = kernel.listWorkerSessions("c4c", channel.channelId);
  assert.equal(task.plan.app.appId, "browser");
  assert.equal(task.plan.lane, "workflow_tool");
  assert.equal(task.plan.operatingMode, "primary_engine");
  assert.equal(task.plan.policyDecision.providerClass, "local");
  assert.equal(task.result?.providerClass, "local");
  assert.equal(workerSessions[0]?.backend, "local_model");
  assert.equal(workerSessions[0]?.engineId, undefined);
});

test("ChipKernel honors prefer_cloud execution bias even when a local model is installed", async () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.setCompanyPolicy("c4d", {
    primaryJurisdiction: "US",
    deploymentMode: "cloud_shared",
    defaultDataRegion: "us",
    executionBias: "prefer_cloud",
    allowedProviderClasses: ["cloud", "regional", "local"],
    requireLocalForRestrictedData: false,
    allowCrossBorderTransfer: true,
    allowCloudTraining: false,
    approvedCloudVendors: ["approved-cloud"],
    retentionDays: 365,
  });
  kernel.upsertEngineConnection({
    companyId: "c4d",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });
  kernel.upsertEngineConnection({
    companyId: "c4d",
    installerFlavor: "codex",
    kind: "local_small",
    authMode: "account_login",
    status: "connected",
    accountLabel: "ollama/qwen3",
  });

  const task = await kernel.handleTask({
    company: { companyId: "c4d", name: "US Ops Cloud", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w4d", companyId: "c4d", name: "Operations" },
    actor: { actorId: "a4d", workspaceId: "w4d", name: "Operator", role: "operator", isOwner: false },
    input: {
      text: "Summarize today's public product feedback themes for the team.",
      dataClassification: "public",
    },
  });

  assert.equal(task.plan.app.appId, "general");
  assert.equal(task.plan.lane, "local_fast");
  assert.equal(task.plan.policyDecision.providerClass, "cloud");
  assert.equal(task.result?.providerClass, "cloud");
  assert.equal(task.plan.operatingMode, "primary_engine");
});

test("ChipKernel persists policies and task records when persistence is enabled", async () => {
  const tempDir = `/tmp/chipos-test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const kernel = new ChipKernel({ dataDir: tempDir });
  kernel.setCompanyPolicy("c5", {
    primaryJurisdiction: "EU",
    deploymentMode: "regional_private",
    defaultDataRegion: "eu",
    allowedProviderClasses: ["regional", "local"],
    requireLocalForRestrictedData: true,
    allowCrossBorderTransfer: false,
    allowCloudTraining: false,
    approvedCloudVendors: [],
    retentionDays: 180,
    notes: "Persistent EU tenant",
  });

  const task = await kernel.handleTask({
    company: { companyId: "c5", name: "EU GmbH", primaryJurisdiction: "EU" },
    workspace: { workspaceId: "w5", companyId: "c5", name: "Legal" },
    actor: { actorId: "a5", workspaceId: "w5", name: "Owner", role: "owner", isOwner: true },
    input: {
      text: "Summarize this internal workflow update for the team.",
      dataClassification: "internal",
    },
  });

  const reloaded = new ChipKernel({ dataDir: tempDir });
  assert.equal(reloaded.getCompanyPolicy("c5")?.primaryJurisdiction, "EU");
  assert.equal(reloaded.getTask(task.taskId)?.taskId, task.taskId);
  assert.equal(reloaded.listProviderTelemetry().length >= 1, true);
  assert.equal(reloaded.listProviderTelemetry()[0]?.totalAttempts >= 1, true);
});

test("CompanyPolicyStore partial updates keep existing jurisdiction", () => {
  const store = new CompanyPolicyStore();
  store.upsert("c6", {
    primaryJurisdiction: "EU",
    deploymentMode: "regional_private",
  });

  const updated = store.upsert("c6", {
    retentionDays: 90,
  });

  assert.equal(updated.primaryJurisdiction, "EU");
  assert.equal(updated.retentionDays, 90);
});

test("ChipKernel seeds multiple workspace and actor profiles in the same company", async () => {
  const kernel = new ChipKernel({ persist: false });
  await kernel.handleTask({
    company: { companyId: "c7", name: "MultiCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w7a", companyId: "c7", name: "Sales" },
    actor: { actorId: "a7a", workspaceId: "w7a", name: "Alice", role: "owner", isOwner: true },
    input: { text: "Summarize public sales notes.", dataClassification: "public" },
  });
  await kernel.handleTask({
    company: { companyId: "c7", name: "MultiCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w7b", companyId: "c7", name: "Legal" },
    actor: { actorId: "a7b", workspaceId: "w7b", name: "Bob", role: "owner", isOwner: true },
    input: { text: "Summarize public legal notes.", dataClassification: "public" },
  });

  const state = kernel.getMemory("c7");
  assert.equal(state.nodes.filter((node) => node.domain === "workspace").length, 2);
  assert.equal(state.nodes.filter((node) => node.domain === "relationship").length, 2);
});

test("KernelStateStore encrypts state when CHIPOS_STATE_SECRET is set", () => {
  const tempDir = `/tmp/chipos-state-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  process.env.CHIPOS_STATE_SECRET = "top-secret-test-key";
  const store = new KernelStateStore(tempDir);
  store.save({
    version: 1,
    policies: {},
    credentials: {},
    memory: { nodes: {}, experiences: {}, playbooks: {} },
    tasks: {},
    audit: [],
    providerTelemetry: {},
    instanceState: {
      owners: {},
      ownerSecrets: {},
      ownerSessions: {},
      projects: {},
      channels: {},
      channelMessages: {},
      workerSessions: {},
      engines: {},
      skills: {},
      stagedRevisions: {},
      recoveryStates: {},
    },
  });
  const raw = fs.readFileSync(`${tempDir}/chipos-state.json`, "utf8");
  assert.equal(raw.includes('"mode": "encrypted"'), true);
  assert.equal(raw.includes('"tasks"'), false);
  const loaded = store.load();
  assert.equal(loaded.version, 1);
  delete process.env.CHIPOS_STATE_SECRET;
});

test("ChipKernel can issue and then disable managed credentials", () => {
  const kernel = new ChipKernel({ persist: false });
  const issued = kernel.issueCredential({
    companyId: "c8",
    role: "company_operator",
    label: "ops key",
  });
  assert.equal(Boolean(kernel.authenticate(issued.apiKey)), true);
  const disabled = kernel.disableCredential(issued.credential.credentialId);
  assert.equal(disabled?.status, "disabled");
  assert.equal(kernel.authenticate(issued.apiKey), null);
});

test("ChipKernel expires credentials that are past their validity window", () => {
  const kernel = new ChipKernel({ persist: false });
  const issued = kernel.issueCredential({
    companyId: "c8",
    role: "company_operator",
    label: "temporary key",
    expiresAt: new Date(Date.now() - 60_000).toISOString(),
  });
  assert.equal(kernel.authenticate(issued.apiKey), null);
  assert.equal(kernel.getCredential(issued.credential.credentialId)?.status, "expired");
});

test("ChipKernel rotates credentials and disables the previous key", () => {
  const kernel = new ChipKernel({ persist: false });
  const issued = kernel.issueCredential({
    companyId: "c8",
    role: "company_operator",
    label: "rotating key",
  });

  const rotated = kernel.rotateCredential(issued.credential.credentialId, {
    label: "rotated key",
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  });

  assert.equal(Boolean(rotated), true);
  assert.equal(kernel.authenticate(issued.apiKey), null);
  assert.equal(Boolean(kernel.authenticate(rotated!.apiKey)), true);
  assert.equal(rotated!.previous.status, "disabled");
  assert.equal(rotated!.previous.disabledReason, "rotated");
  assert.equal(rotated!.previous.replacedByCredentialId, rotated!.credential.credentialId);
  assert.equal(rotated!.credential.rotatedFromCredentialId, issued.credential.credentialId);
});

test("KernelStateStore can fail closed when encrypted state is required", async () => {
  process.env.CHIPOS_REQUIRE_ENCRYPTED_STATE = "1";
  delete process.env.CHIPOS_STATE_SECRET;
  const { KernelStateStore } = await import("./storage.js");
  assert.throws(
    () => new KernelStateStore(`/tmp/chipos-state-required-${Date.now()}`),
    /Encrypted ChipOS state is required/
  );
  delete process.env.CHIPOS_REQUIRE_ENCRYPTED_STATE;
});

test("ChipKernel exports and deletes company-scoped data", async () => {
  const kernel = new ChipKernel({ persist: false });
  const issued = kernel.issueCredential({
    companyId: "c9",
    role: "company_operator",
    label: "ops",
  });
  const owner = kernel.upsertOwnerProfile({
    companyId: "c9",
    email: "owner@example.com",
    preferredLanguage: "en",
  });
  const project = kernel.createProjectRoot({
    companyId: "c9",
    workspaceId: "w9",
    label: "Main",
    rootPath: "/srv/main",
    source: "server_created",
    gitInitialized: true,
  });
  const channel = kernel.createChannel({
    companyId: "c9",
    workspaceId: "w9",
    kind: "general",
    name: "General",
    boundProjectId: project.projectId,
  });
  const engine = kernel.upsertEngineConnection({
    companyId: "c9",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });
  const revision = kernel.createStagedRevision({
    companyId: "c9",
    workspaceId: "w9",
    channelId: channel.channelId,
    projectId: project.projectId,
    scope: "application",
    summary: "Add CRM panel",
    rootPath: "/srv/main",
    status: "staged",
  });
  kernel.upsertRecoveryState({
    companyId: "c9",
    status: "healthy",
    activeRevisionId: revision.revisionId,
    recoveryPageEnabled: true,
  });
  const task = await kernel.handleTask({
    company: { companyId: "c9", name: "ExportCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w9", companyId: "c9", name: "Ops" },
    actor: { actorId: "a9", workspaceId: "w9", name: "Owner", role: "owner", isOwner: true },
    input: { text: "Summarize this internal workflow update.", dataClassification: "internal" },
  });

  const exported = kernel.exportCompanyData("c9");
  assert.equal(exported.companyId, "c9");
  assert.equal(exported.owner?.ownerId, owner.ownerId);
  assert.equal(exported.projects.some((entry) => entry.projectId === project.projectId), true);
  assert.equal(exported.channels.some((entry) => entry.channelId === channel.channelId), true);
  assert.equal(exported.engines.some((entry) => entry.engineId === engine.engineId), true);
  assert.equal(exported.stagedRevisions.some((entry) => entry.revisionId === revision.revisionId), true);
  assert.equal(exported.recovery?.activeRevisionId, revision.revisionId);
  assert.equal(exported.credentials.some((entry) => entry.credentialId === issued.credential.credentialId), true);
  assert.equal(exported.tasks.some((entry) => entry.taskId === task.taskId), true);
  assert.equal(exported.memory.nodes.length >= 2, true);

  const deleted = kernel.deleteCompanyData("c9");
  assert.equal(deleted.deletedCredentials >= 1, true);
  assert.equal(deleted.deletedTasks >= 1, true);
  assert.equal(kernel.exportCompanyData("c9").policy, null);
  assert.equal(kernel.exportCompanyData("c9").tasks.length, 0);
  assert.equal(kernel.exportCompanyData("c9").memory.nodes.length, 0);
  assert.equal(kernel.exportCompanyData("c9").projects.length, 0);
  assert.equal(kernel.exportCompanyData("c9").channels.length, 0);
  assert.equal(kernel.exportCompanyData("c9").engines.length, 0);
  assert.equal(kernel.exportCompanyData("c9").stagedRevisions.length, 0);
  assert.equal(kernel.exportCompanyData("c9").owner, null);
  assert.equal(kernel.exportCompanyData("c9").recovery, null);
  assert.equal(kernel.authenticate(issued.apiKey), null);
});

test("ChipKernel persists frontier objectives, bounded shards, and coverage memory for micro-batch orchestration", () => {
  const kernel = new ChipKernel({ persist: false });
  const frontier = kernel.createFrontierObjective({
    companyId: "c9f",
    workspaceId: "w9f",
    kind: "crawl",
    title: "VN chamber crawl",
    objective: "Crawl the chamber directory in bounded alphabet shards and merge deduped company results.",
    shardStrategy: "alphabet_range",
    sourceLabel: "Vietnam Chamber",
  });

  const planned = kernel.planFrontierShards({
    companyId: "c9f",
    frontierId: frontier.frontierId,
    shards: [
      {
        label: "A-C",
        objective: "Inspect the A-C directory range and extract structured company records.",
        coverageKey: "alphabet:A-C",
        inputHints: ["A-C", "member pages 1-10"],
      },
      {
        label: "D-F",
        objective: "Inspect the D-F directory range and extract structured company records.",
        coverageKey: "alphabet:D-F",
        inputHints: ["D-F", "member pages 11-20"],
      },
    ],
  });

  assert.equal(planned.frontier.status, "running");
  assert.equal(planned.frontier.totalShards, 2);
  assert.equal(planned.frontier.pendingShards, 2);
  assert.equal(planned.shards.length, 2);
  assert.equal(planned.coverage.mergedCount, 0);

  const dispatched = kernel.markFrontierShardDispatched({
    companyId: "c9f",
    frontierId: frontier.frontierId,
    shardId: planned.shards[0]!.shardId,
    taskId: "task_frontier_1",
    workerSessionId: "worker_frontier_1",
  });
  assert.equal(dispatched.shard.status, "dispatched");
  assert.equal(dispatched.frontier.activeShards, 1);

  const merged = kernel.recordFrontierShardOutcome({
    companyId: "c9f",
    frontierId: frontier.frontierId,
    shardId: planned.shards[0]!.shardId,
    status: "merged",
    summary: "Merged A-C chamber records.",
    mergeSummary: "Accepted 18 new companies and skipped 2 duplicates.",
    acceptedCount: 18,
    duplicateCount: 2,
    rejectedCount: 1,
    discoveredCount: 21,
    coverageHint: "A-C complete",
    nextCursor: "alphabet:D-F",
  });

  assert.equal(merged.shard.status, "merged");
  assert.equal(merged.coverage.mergedCount, 18);
  assert.equal(merged.coverage.structuredMergeCount, 0);
  assert.equal(merged.coverage.heuristicMergeCount, 1);
  assert.equal(merged.coverage.duplicateCount, 2);
  assert.equal(merged.coverage.lastCursor, "alphabet:D-F");
  assert.equal(merged.coverage.coverageHints.includes("A-C complete"), true);
  assert.equal(merged.frontier.mergedShards, 1);
  assert.equal(merged.frontier.coveragePercent, 50);
  assert.equal(merged.shard.mergeMode, "heuristic");
  assert.equal(merged.shard.mergeIssues.length, 0);

  const exported = kernel.exportCompanyData("c9f");
  assert.equal(exported.frontiers.length, 1);
  assert.equal(exported.frontierShards.length, 2);
  assert.equal(exported.frontierCoverage.length, 1);
  assert.equal(exported.frontiers[0]?.frontierId, frontier.frontierId);
  assert.equal(exported.frontierCoverage[0]?.mergedCount, 18);

  kernel.deleteCompanyData("c9f");
  const deletedExport = kernel.exportCompanyData("c9f");
  assert.equal(deletedExport.frontiers.length, 0);
  assert.equal(deletedExport.frontierShards.length, 0);
  assert.equal(deletedExport.frontierCoverage.length, 0);
});

test("ChipKernel rejects duplicate coverage keys when planning bounded frontier shards", () => {
  const kernel = new ChipKernel({ persist: false });
  const frontier = kernel.createFrontierObjective({
    companyId: "c9fdedupe",
    workspaceId: "w9fdedupe",
    kind: "website_enrichment",
    title: "SEA website enrichment",
    objective: "Enrich company websites in bounded batches without overlapping coverage.",
    shardStrategy: "item_batch",
  });

  kernel.planFrontierShards({
    companyId: "c9fdedupe",
    frontierId: frontier.frontierId,
    shards: [
      {
        label: "Batch 1",
        objective: "Enrich companies 1-20.",
        coverageKey: "company-batch:1-20",
      },
    ],
  });

  assert.throws(
    () =>
      kernel.planFrontierShards({
        companyId: "c9fdedupe",
        frontierId: frontier.frontierId,
        shards: [
          {
            label: "Batch overlap",
            objective: "Enrich companies 1-20 again.",
            coverageKey: "company-batch:1-20",
          },
        ],
      }),
    /Duplicate frontier coverage key/
  );
});

test("ChipKernel can dispatch the next bounded frontier shard into a real task", async () => {
  const kernel = new ChipKernel({ persist: false });
  const project = kernel.createProjectRoot({
    companyId: "c9fdispatch",
    workspaceId: "w9fdispatch",
    label: "Ops",
    rootPath: "/srv/ops",
    source: "server_existing",
    gitInitialized: true,
  });
  const channel = kernel.createChannel({
    companyId: "c9fdispatch",
    workspaceId: "w9fdispatch",
    kind: "general",
    name: "General",
    boundProjectId: project.projectId,
  });
  kernel.upsertOwnerProfile({
    companyId: "c9fdispatch",
    email: "founder@example.com",
    preferredLanguage: "en",
  });
  kernel.upsertEngineConnection({
    companyId: "c9fdispatch",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });
  const frontier = kernel.createFrontierObjective({
    companyId: "c9fdispatch",
    workspaceId: "w9fdispatch",
    kind: "website_enrichment",
    title: "SEA website enrichment",
    objective: "Enrich company websites in bounded company batches.",
    shardStrategy: "item_batch",
  });
  const planned = kernel.planFrontierShards({
    companyId: "c9fdispatch",
    frontierId: frontier.frontierId,
    shards: [
      {
        label: "Companies 1-20",
        objective: "Inspect and enrich companies 1-20 only.",
        coverageKey: "companies:1-20",
        inputHints: ["20 companies", "website enrichment"],
      },
    ],
  });

  const dispatched = await kernel.dispatchNextFrontierExecution({
    companyId: "c9fdispatch",
    frontierId: frontier.frontierId,
    channelId: channel.channelId,
    automatic: true,
  });

  assert.equal(dispatched.task.request.metadata?.source, "frontier_dispatch");
  assert.equal(dispatched.task.request.metadata?.frontierAutomaticDispatch, true);
  assert.equal(dispatched.task.request.metadata?.shardId, planned.shards[0]?.shardId);
  assert.equal(dispatched.task.request.channelId, channel.channelId);
  assert.equal(dispatched.shard.status, "completed");
  assert.equal(dispatched.shard.lastTaskId, dispatched.task.taskId);
  assert.match(dispatched.task.request.input.text, /Return a bounded structured result for only this shard/i);

  const snapshot = kernel.getFrontierSnapshot({
    companyId: "c9fdispatch",
    frontierId: frontier.frontierId,
  });
  assert.equal(snapshot.nextShard, null);
  assert.equal(snapshot.shards[0]?.status, "completed");
  assert.equal(snapshot.analytics.readyToMergeShards, 1);
});

test("ChipKernel records structured frontier merges and exposes analytics for merge quality", async () => {
  const kernel = new ChipKernel({ persist: false });
  const project = kernel.createProjectRoot({
    companyId: "c9fstructured",
    workspaceId: "w9fstructured",
    label: "Crawler",
    rootPath: "/srv/crawler",
    source: "server_existing",
    gitInitialized: true,
  });
  const channel = kernel.createChannel({
    companyId: "c9fstructured",
    workspaceId: "w9fstructured",
    kind: "general",
    name: "General",
    boundProjectId: project.projectId,
  });
  kernel.upsertOwnerProfile({
    companyId: "c9fstructured",
    email: "founder@example.com",
    preferredLanguage: "en",
  });
  kernel.upsertEngineConnection({
    companyId: "c9fstructured",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });
  const frontier = kernel.createFrontierObjective({
    companyId: "c9fstructured",
    workspaceId: "w9fstructured",
    kind: "crawl",
    title: "Structured crawl",
    objective: "Crawl the chamber directory in bounded shards.",
    shardStrategy: "alphabet_range",
  });
  kernel.planFrontierShards({
    companyId: "c9fstructured",
    frontierId: frontier.frontierId,
    shards: [
      {
        label: "A-C",
        objective: "Inspect the A-C slice only.",
        coverageKey: "alphabet:A-C",
      },
    ],
  });

  const dispatched = await kernel.dispatchNextFrontierExecution({
    companyId: "c9fstructured",
    frontierId: frontier.frontierId,
    channelId: channel.channelId,
  });
  const tasks = (kernel as unknown as { tasks: Map<string, Record<string, unknown>> }).tasks;
  const task = tasks.get(dispatched.task.taskId);
  assert.ok(task);
  const existingResult = task.result as Record<string, unknown>;
  task.result = {
    ...existingResult,
    summary: "Structured frontier merge payload received.",
    output: [
      "```json",
      JSON.stringify({
        acceptedCount: 12,
        duplicateCount: 3,
        rejectedCount: 1,
        discoveredCount: 16,
        coverageHint: "alphabet:A-C complete",
        nextCursor: "alphabet:D-F",
        mergeSummary: "Validated A-C chamber shard with bounded structured output.",
        validationIssues: ["1 record needs manual executive-title review."],
        records: [
          { title: "Alpha Co", status: "accepted", sourceRef: "https://example.com/a" },
          { title: "Beta Co", status: "accepted", sourceRef: "https://example.com/b" },
          { title: "Gamma Co", status: "duplicate", sourceRef: "https://example.com/c", reason: "Already merged" },
          { title: "Delta Co", status: "rejected", sourceRef: "https://example.com/d", reason: "Missing company site" },
        ],
      }),
      "```",
    ].join("\n"),
  };
  tasks.set(dispatched.task.taskId, task);

  const validated = kernel.validateCompletedFrontierShard({
    companyId: "c9fstructured",
    frontierId: frontier.frontierId,
  });
  assert.equal(validated.validationStatus, "validated_with_issues");
  assert.match(validated.validationSummary, /validated a structured shard result with/i);
  assert.equal(validated.structuredResult?.acceptedCount, 2);
  assert.equal(validated.structuredResult?.duplicateCount, 1);
  assert.equal(validated.structuredResult?.rejectedCount, 1);
  assert.equal(validated.structuredResult?.discoveredCount, 16);
  assert.equal(validated.structuredResult?.records.length, 4);
  assert.equal(
    validated.mergeIssues.some((entry) => /acceptedCount did not match structured records/i.test(entry)),
    true
  );

  const merged = kernel.mergeCompletedFrontierShard({
    companyId: "c9fstructured",
    frontierId: frontier.frontierId,
  });
  assert.equal(merged.shard.status, "merged");
  assert.equal(merged.shard.mergeMode, "structured");
  assert.equal(merged.shard.validationStatus, "validated_with_issues");
  assert.equal(merged.shard.structuredResult?.records.length, 4);
  assert.equal(merged.shard.mergeIssues.some((entry) => /manual executive-title review/i.test(entry)), true);
  assert.equal(merged.coverage?.mergedCount, 2);
  assert.equal(merged.coverage?.duplicateCount, 1);
  assert.equal(merged.coverage?.rejectedCount, 1);
  assert.equal(merged.coverage?.discoveredCount, 16);
  assert.equal(merged.coverage?.structuredMergeCount, 1);
  assert.equal(merged.coverage?.heuristicMergeCount, 0);
  assert.equal(merged.analytics.validatedStructuredShards, 0);
  assert.equal(merged.analytics.structuredIssueShards, 1);
  assert.equal(merged.analytics.heuristicFallbackShards, 0);
  assert.equal(merged.analytics.structuredMergeShards, 1);
  assert.equal(merged.analytics.heuristicMergeShards, 0);
  assert.equal(merged.analytics.structuredMergePercent, 100);
  assert.equal(merged.analytics.latestCoverageHint, "alphabet:A-C complete");
});

test("ChipKernel requires founder triage before continuing past heuristic frontier merges", async () => {
  const kernel = new ChipKernel({ persist: false });
  const project = kernel.createProjectRoot({
    companyId: "c9ftriage",
    workspaceId: "w9ftriage",
    label: "Crawler",
    rootPath: "/srv/crawler-triage",
    source: "server_existing",
    gitInitialized: true,
  });
  const channel = kernel.createChannel({
    companyId: "c9ftriage",
    workspaceId: "w9ftriage",
    kind: "general",
    name: "General",
    boundProjectId: project.projectId,
  });
  kernel.upsertOwnerProfile({
    companyId: "c9ftriage",
    email: "founder@example.com",
    preferredLanguage: "en",
  });
  kernel.upsertEngineConnection({
    companyId: "c9ftriage",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });
  const frontier = kernel.createFrontierObjective({
    companyId: "c9ftriage",
    workspaceId: "w9ftriage",
    kind: "crawl",
    title: "Triage crawl",
    objective: "Require founder triage before continuing after heuristic merges.",
    shardStrategy: "alphabet_range",
  });
  kernel.planFrontierShards({
    companyId: "c9ftriage",
    frontierId: frontier.frontierId,
    shards: [
      {
        label: "A-C",
        objective: "Inspect the A-C slice only.",
        coverageKey: "alphabet:A-C",
      },
      {
        label: "D-F",
        objective: "Inspect the D-F slice only.",
        coverageKey: "alphabet:D-F",
      },
    ],
  });

  await kernel.dispatchNextFrontierExecution({
    companyId: "c9ftriage",
    frontierId: frontier.frontierId,
    channelId: channel.channelId,
  });
  const merged = kernel.mergeCompletedFrontierShard({
    companyId: "c9ftriage",
    frontierId: frontier.frontierId,
  });
  assert.equal(merged.shard.validationStatus, "heuristic_fallback");
  assert.equal(merged.analytics.reviewRequiredShards, 1);
  const guidanceBeforeTriage = kernel.getChatSessionGuidance({
    companyId: "c9ftriage",
    workspaceId: "w9ftriage",
    channelId: channel.channelId,
  });
  assert.equal(
    guidanceBeforeTriage.nextActions.some(
      (entry) =>
        entry.kind === "review_frontier" &&
        entry.frontierId === frontier.frontierId &&
        entry.frontierShardId === merged.shard.shardId
    ),
    true
  );
  const initialReviewAction = guidanceBeforeTriage.nextActions.find(
    (entry) => entry.kind === "review_frontier"
  );
  assert.equal(initialReviewAction?.frontierShardLabel, merged.shard.label);
  assert.equal(initialReviewAction?.frontierReviewNote, undefined);

  await assert.rejects(
    () =>
      kernel.dispatchNextFrontierExecution({
        companyId: "c9ftriage",
        frontierId: frontier.frontierId,
        channelId: channel.channelId,
      }),
    /founder review/i
  );

  const manualFollowUp = kernel.triageFrontierShard({
    companyId: "c9ftriage",
    frontierId: frontier.frontierId,
    shardId: merged.shard.shardId,
    reviewDecision: "manual_follow_up",
    reviewNote: "Need a founder check on the heuristic contact dedupe before more shard work continues.",
  });
  assert.equal(manualFollowUp.shard.reviewDecision, "manual_follow_up");
  assert.equal(
    manualFollowUp.shard.reviewNote,
    "Need a founder check on the heuristic contact dedupe before more shard work continues."
  );
  assert.equal(manualFollowUp.analytics.reviewRequiredShards, 1);
  assert.equal(manualFollowUp.analytics.manualFollowUpShards, 1);
  const guidanceAfterManualFollowUp = kernel.getChatSessionGuidance({
    companyId: "c9ftriage",
    workspaceId: "w9ftriage",
    channelId: channel.channelId,
  });
  const manualReviewAction = guidanceAfterManualFollowUp.nextActions.find(
    (entry) => entry.kind === "review_frontier"
  );
  assert.equal(manualReviewAction?.frontierShardLabel, merged.shard.label);
  assert.equal(
    manualReviewAction?.frontierReviewNote,
    "Need a founder check on the heuristic contact dedupe before more shard work continues."
  );
  assert.match(
    manualReviewAction?.detail || "",
    /Founder note: Need a founder check on the heuristic contact dedupe before more shard work continues\./i
  );
  const memoryAfterManualFollowUp = kernel.getMemory("c9ftriage");
  const manualFollowUpMemory = memoryAfterManualFollowUp.nodes.find(
    (entry) =>
      entry.workflowId === frontier.frontierId &&
      entry.relationshipId === merged.shard.shardId &&
      entry.tags.includes("manual_follow_up")
  );
  assert.equal(manualFollowUpMemory?.domain, "workflow");
  assert.equal(manualFollowUpMemory?.workspaceId, "w9ftriage");
  assert.equal(manualFollowUpMemory?.taskId, merged.shard.lastTaskId);
  assert.match(manualFollowUpMemory?.body || "", /Need a founder check on the heuristic contact dedupe/i);

  await assert.rejects(
    () =>
      kernel.dispatchNextFrontierExecution({
        companyId: "c9ftriage",
        frontierId: frontier.frontierId,
        channelId: channel.channelId,
      }),
    /founder review/i
  );

  const triaged = kernel.triageFrontierShard({
    companyId: "c9ftriage",
    frontierId: frontier.frontierId,
    shardId: merged.shard.shardId,
    reviewDecision: "safe_to_continue",
    reviewNote: "Founder checked the heuristic merge and approved bounded continuation.",
  });
  assert.equal(triaged.shard.reviewDecision, "safe_to_continue");
  assert.equal(triaged.shard.reviewNote, "Founder checked the heuristic merge and approved bounded continuation.");
  assert.equal(triaged.analytics.reviewRequiredShards, 0);
  assert.equal(triaged.analytics.safeToContinueShards, 1);
  const memoryAfterSafeToContinue = kernel.getMemory("c9ftriage");
  const safeToContinueMemory = memoryAfterSafeToContinue.nodes.find(
    (entry) =>
      entry.workflowId === frontier.frontierId &&
      entry.relationshipId === merged.shard.shardId &&
      entry.tags.includes("safe_to_continue")
  );
  assert.equal(safeToContinueMemory?.taskId, merged.shard.lastTaskId);
  assert.match(safeToContinueMemory?.body || "", /approved bounded continuation/i);
  const exportedAfterTriage = kernel.exportCompanyData("c9ftriage");
  assert.equal(
    exportedAfterTriage.memory.nodes.some(
      (entry) =>
        entry.workflowId === frontier.frontierId &&
        entry.relationshipId === merged.shard.shardId &&
        entry.taskId === merged.shard.lastTaskId &&
        entry.tags.includes("safe_to_continue")
    ),
    true
  );
  const guidanceAfterTriage = kernel.getChatSessionGuidance({
    companyId: "c9ftriage",
    workspaceId: "w9ftriage",
    channelId: channel.channelId,
  });
  assert.equal(
    guidanceAfterTriage.nextActions.some(
      (entry) => entry.kind === "run_frontier" && entry.frontierId === frontier.frontierId
    ),
    true
  );

  const dispatched = await kernel.dispatchNextFrontierExecution({
    companyId: "c9ftriage",
    frontierId: frontier.frontierId,
    channelId: channel.channelId,
  });
  assert.equal(dispatched.shard.status === "completed" || dispatched.shard.status === "dispatched", true);
});

test("ChipKernel automatic frontier cycle dispatches the next bounded shard", async () => {
  const kernel = new ChipKernel({ persist: false });
  const project = kernel.createProjectRoot({
    companyId: "c9fauto",
    workspaceId: "w9fauto",
    label: "Ops",
    rootPath: "/srv/ops",
    source: "server_existing",
    gitInitialized: true,
  });
  kernel.createChannel({
    companyId: "c9fauto",
    workspaceId: "w9fauto",
    kind: "general",
    name: "General",
    boundProjectId: project.projectId,
  });
  kernel.upsertOwnerProfile({
    companyId: "c9fauto",
    email: "founder@example.com",
    preferredLanguage: "en",
  });
  kernel.upsertEngineConnection({
    companyId: "c9fauto",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });
  const frontier = kernel.createFrontierObjective({
    companyId: "c9fauto",
    workspaceId: "w9fauto",
    kind: "crawl",
    title: "SEA chamber crawl",
    objective: "Crawl the chamber directory in bounded alphabet shards.",
    shardStrategy: "alphabet_range",
  });
  kernel.planFrontierShards({
    companyId: "c9fauto",
    frontierId: frontier.frontierId,
    shards: [
      {
        label: "A-C",
        objective: "Inspect the A-C chamber slice only.",
        coverageKey: "alphabet:A-C",
      },
      {
        label: "D-F",
        objective: "Inspect the D-F chamber slice only.",
        coverageKey: "alphabet:D-F",
      },
    ],
  });

  const cycle = await kernel.runAutomaticFrontierCycle(1);
  assert.equal(cycle.scannedFrontiers >= 1, true);
  assert.equal(cycle.dispatchedCount, 1);
  assert.equal(cycle.entries[0]?.status, "dispatched");
  assert.equal(Boolean(cycle.entries[0]?.taskId), true);

  const snapshot = kernel.getFrontierSnapshot({
    companyId: "c9fauto",
    frontierId: frontier.frontierId,
  });
  assert.equal(snapshot.shards.some((entry) => entry.status === "completed"), true);
  assert.equal(snapshot.shards.some((entry) => entry.status === "pending"), true);
});

test("ChipKernel can retry or skip failed frontier shards", () => {
  const kernel = new ChipKernel({ persist: false });
  const frontier = kernel.createFrontierObjective({
    companyId: "c9frecover",
    workspaceId: "w9frecover",
    kind: "crawl",
    title: "SEA chamber crawl",
    objective: "Crawl the directory in bounded shards.",
    shardStrategy: "alphabet_range",
  });
  const planned = kernel.planFrontierShards({
    companyId: "c9frecover",
    frontierId: frontier.frontierId,
    shards: [
      {
        label: "A-C",
        objective: "Inspect the A-C range only.",
        coverageKey: "alphabet:A-C",
      },
    ],
  });
  const shardId = planned.shards[0]!.shardId;

  kernel.recordFrontierShardOutcome({
    companyId: "c9frecover",
    frontierId: frontier.frontierId,
    shardId,
    status: "failed",
    summary: "Frontier shard A-C failed.",
  });

  const retried = kernel.retryFailedFrontierShard({
    companyId: "c9frecover",
    frontierId: frontier.frontierId,
    shardId,
  });
  assert.equal(retried.shard.status, "pending");
  assert.equal(retried.shard.retryCount, 1);
  assert.equal(retried.frontier.status, "running");

  kernel.recordFrontierShardOutcome({
    companyId: "c9frecover",
    frontierId: frontier.frontierId,
    shardId,
    status: "failed",
    summary: "Frontier shard A-C failed again.",
  });

  const skipped = kernel.skipFrontierShard({
    companyId: "c9frecover",
    frontierId: frontier.frontierId,
    shardId,
  });
  assert.equal(skipped.shard.status, "skipped");
  assert.equal(skipped.frontier.status, "completed");
  assert.equal(skipped.analytics.failedShards, 0);
  assert.equal(skipped.analytics.skippedShards, 1);
});

test("ChipKernel can pause and resume bounded frontier work", async () => {
  const kernel = new ChipKernel({ persist: false });
  const project = kernel.createProjectRoot({
    companyId: "c9fpause",
    workspaceId: "w9fpause",
    label: "Crawler",
    rootPath: "/srv/crawler",
    source: "server_existing",
    gitInitialized: true,
  });
  kernel.createChannel({
    companyId: "c9fpause",
    workspaceId: "w9fpause",
    kind: "general",
    name: "General",
    boundProjectId: project.projectId,
  });
  kernel.upsertOwnerProfile({
    companyId: "c9fpause",
    email: "founder@example.com",
    preferredLanguage: "en",
  });
  kernel.upsertEngineConnection({
    companyId: "c9fpause",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });
  const frontier = kernel.createFrontierObjective({
    companyId: "c9fpause",
    workspaceId: "w9fpause",
    kind: "crawl",
    title: "Paused crawl",
    objective: "Pause and resume bounded shard work safely.",
    shardStrategy: "alphabet_range",
  });
  kernel.planFrontierShards({
    companyId: "c9fpause",
    frontierId: frontier.frontierId,
    shards: [
      {
        label: "A-C",
        objective: "Inspect the A-C slice only.",
        coverageKey: "alphabet:A-C",
      },
    ],
  });

  const paused = kernel.pauseFrontierObjective({
    companyId: "c9fpause",
    frontierId: frontier.frontierId,
  });
  assert.equal(paused.frontier.status, "paused");

  await assert.rejects(
    () =>
      kernel.dispatchNextFrontierExecution({
        companyId: "c9fpause",
        frontierId: frontier.frontierId,
      }),
    /paused/i
  );

  const resumed = kernel.resumeFrontierObjective({
    companyId: "c9fpause",
    frontierId: frontier.frontierId,
  });
  assert.equal(resumed.frontier.status, "running");
  assert.equal(Boolean(resumed.nextShard?.shardId), true);
});

test("ChipKernel merges completed frontier shards before dispatching more work", async () => {
  const kernel = new ChipKernel({ persist: false });
  const project = kernel.createProjectRoot({
    companyId: "c9fmerge",
    workspaceId: "w9fmerge",
    label: "Ops",
    rootPath: "/srv/ops",
    source: "server_existing",
    gitInitialized: true,
  });
  kernel.createChannel({
    companyId: "c9fmerge",
    workspaceId: "w9fmerge",
    kind: "general",
    name: "General",
    boundProjectId: project.projectId,
  });
  kernel.upsertOwnerProfile({
    companyId: "c9fmerge",
    email: "founder@example.com",
    preferredLanguage: "en",
  });
  kernel.upsertEngineConnection({
    companyId: "c9fmerge",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });
  const frontier = kernel.createFrontierObjective({
    companyId: "c9fmerge",
    workspaceId: "w9fmerge",
    kind: "crawl",
    title: "SEA crawl",
    objective: "Crawl the directory in bounded shards.",
    shardStrategy: "alphabet_range",
  });
  const planned = kernel.planFrontierShards({
    companyId: "c9fmerge",
    frontierId: frontier.frontierId,
    shards: [
      {
        label: "A-C",
        objective: "Inspect the A-C slice only.",
        coverageKey: "alphabet:A-C",
      },
      {
        label: "D-F",
        objective: "Inspect the D-F slice only.",
        coverageKey: "alphabet:D-F",
      },
    ],
  });

  await kernel.dispatchNextFrontierExecution({
    companyId: "c9fmerge",
    frontierId: frontier.frontierId,
  });

  let snapshot = kernel.getFrontierSnapshot({
    companyId: "c9fmerge",
    frontierId: frontier.frontierId,
  });
  assert.equal(snapshot.shards[0]?.status, "completed");
  assert.equal(snapshot.shards[1]?.status, "pending");

  const cycle = await kernel.runAutomaticFrontierCycle(1);
  assert.equal(cycle.mergedCount, 1);
  assert.equal(cycle.dispatchedCount, 0);
  assert.equal(cycle.entries[0]?.status, "merged");
  assert.equal(cycle.entries[0]?.shardId, planned.shards[0]?.shardId);

  snapshot = kernel.getFrontierSnapshot({
    companyId: "c9fmerge",
    frontierId: frontier.frontierId,
  });
  assert.equal(snapshot.shards[0]?.status, "merged");
  assert.equal(snapshot.shards[0]?.mergeMode, "heuristic");
  assert.equal(snapshot.shards[1]?.status, "pending");
  assert.equal(snapshot.frontier.coveragePercent, 50);
  assert.equal(snapshot.analytics.heuristicMergeShards, 1);
  assert.equal(snapshot.analytics.readyToMergeShards, 0);
});

test("ChipKernel blocks frontier dispatch while a completed shard is still waiting for merge", async () => {
  const kernel = new ChipKernel({ persist: false });
  const project = kernel.createProjectRoot({
    companyId: "c9fserial",
    workspaceId: "w9fserial",
    label: "Crawler",
    rootPath: "/srv/crawler",
    source: "server_existing",
    gitInitialized: true,
  });
  const channel = kernel.createChannel({
    companyId: "c9fserial",
    workspaceId: "w9fserial",
    kind: "general",
    name: "General",
    boundProjectId: project.projectId,
  });
  kernel.upsertOwnerProfile({
    companyId: "c9fserial",
    email: "founder@example.com",
    preferredLanguage: "en",
  });
  kernel.upsertEngineConnection({
    companyId: "c9fserial",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });
  const frontier = kernel.createFrontierObjective({
    companyId: "c9fserial",
    workspaceId: "w9fserial",
    kind: "crawl",
    title: "Serial crawl",
    objective: "Crawl bounded chamber shards one at a time.",
    shardStrategy: "alphabet_range",
  });
  kernel.planFrontierShards({
    companyId: "c9fserial",
    frontierId: frontier.frontierId,
    shards: [
      {
        label: "A-C",
        objective: "Inspect the A-C slice only.",
        coverageKey: "alphabet:A-C",
      },
      {
        label: "D-F",
        objective: "Inspect the D-F slice only.",
        coverageKey: "alphabet:D-F",
      },
    ],
  });

  await kernel.dispatchNextFrontierExecution({
    companyId: "c9fserial",
    frontierId: frontier.frontierId,
    channelId: channel.channelId,
  });

  await assert.rejects(
    () =>
      kernel.dispatchNextFrontierExecution({
        companyId: "c9fserial",
        frontierId: frontier.frontierId,
        channelId: channel.channelId,
      }),
    /waiting to be merged/i
  );
});

test("ChipKernel prunes retained company data on load", () => {
  const tempDir = `/tmp/chipos-retention-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const oldTimestamp = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
  const store = new KernelStateStore(tempDir);
  store.save({
    version: 1,
    policies: {
      c10: {
        companyId: "c10",
        primaryJurisdiction: "EU",
        deploymentMode: "regional_private",
        defaultDataRegion: "eu",
        executionBias: "prefer_local",
        allowedProviderClasses: ["regional", "local"],
        requireLocalForRestrictedData: true,
        allowCrossBorderTransfer: false,
        allowCloudTraining: false,
        approvedCloudVendors: [],
        retentionDays: 30,
        notes: "Retention test",
      },
    },
    credentials: {},
    memory: {
      nodes: {
        c10: [
          {
            nodeId: "old-memory",
            domain: "workspace",
            companyId: "c10",
            title: "Old memory",
            body: "Old body",
            tags: [],
            glyphs: [],
            confidence: 0.9,
            createdAt: oldTimestamp,
            updatedAt: oldTimestamp,
          },
        ],
      },
      experiences: {},
      playbooks: {},
    },
    tasks: {
      task_old: {
        taskId: "task_old",
        request: {
          company: { companyId: "c10", name: "RetentionCo", primaryJurisdiction: "EU" },
          workspace: { workspaceId: "w10", companyId: "c10", name: "Legal" },
          actor: { actorId: "a10", workspaceId: "w10", name: "Owner", role: "owner", isOwner: true },
          input: { text: "Old retained task", dataClassification: "internal" },
        },
        status: "completed",
        plan: {
          app: {
            appId: "general",
            name: "General",
            domain: "operations",
            purpose: "General company work",
            defaultLane: "inline_reflex",
            workflowTypes: ["general"],
            glyphSignature: [],
            requiredPermissions: [],
            optionalPermissions: [],
            summary: "General work app",
          },
          skill: {
            skillId: "general.answer",
            appId: "general",
            name: "General Answer",
            purpose: "General answering",
            domain: "operations",
            lanePreference: "inline_reflex",
            triggerTerms: [],
            requiredInputs: ["text"],
            optionalInputs: [],
            requiredPermissions: [],
            glyphSignature: [],
            summary: "General answer skill",
          },
          lane: "inline_reflex",
          risk: "low",
          movement: "answer",
          approvalRequired: false,
          dataClassification: "internal",
          companyPolicy: {
            companyId: "c10",
            primaryJurisdiction: "EU",
            deploymentMode: "regional_private",
            defaultDataRegion: "eu",
            executionBias: "prefer_local",
            allowedProviderClasses: ["regional", "local"],
            requireLocalForRestrictedData: true,
            allowCrossBorderTransfer: false,
            allowCloudTraining: false,
            approvedCloudVendors: [],
            retentionDays: 30,
            notes: "Retention test",
          },
          policyDecision: {
            providerClass: "regional",
            providerRegion: "eu",
            enforcedBy: "eu_region_lock",
            requiresHumanReview: false,
            reasonCode: "eu_region_locked_execution",
          },
          retrieval: {
            preferredLane: "inline_reflex",
            domains: ["workspace"],
            anchors: { companyId: "c10", workspaceId: "w10", actorId: "a10" },
            mustHaveDomains: ["workspace"],
            maxNodes: 4,
            maxNeighborHops: 1,
            latencyBudgetMs: 100,
            glyphPacket: [],
          },
          reasonCode: "cloud_execution_allowed",
        },
        retrieval: {
          plan: {
            preferredLane: "inline_reflex",
            domains: ["workspace"],
            anchors: { companyId: "c10", workspaceId: "w10", actorId: "a10" },
            mustHaveDomains: ["workspace"],
            maxNodes: 4,
            maxNeighborHops: 1,
            latencyBudgetMs: 100,
            glyphPacket: [],
          },
          nodes: [],
        },
        result: {
          success: true,
          summary: "Old result",
          output: "Old output",
          appId: "general",
          skillId: "general.answer",
          lane: "inline_reflex",
        },
        createdAt: oldTimestamp,
        updatedAt: oldTimestamp,
      },
    },
    audit: [],
    providerTelemetry: {},
    instanceState: {
      owners: {},
      ownerSecrets: {},
      ownerSessions: {},
      projects: {},
      channels: {},
      channelMessages: {},
      workerSessions: {},
      engines: {},
      skills: {},
      stagedRevisions: {},
      recoveryStates: {},
    },
  });

  const kernel = new ChipKernel({ dataDir: tempDir });
  assert.equal(kernel.exportCompanyData("c10").memory.nodes.length, 0);
  assert.equal(kernel.exportCompanyData("c10").tasks.length, 0);
});

test("ChipKernel reloads audit history from the separate journal when snapshot audit is missing", () => {
  const tempDir = `/tmp/chipos-audit-journal-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const kernel = new ChipKernel({ dataDir: tempDir });
  kernel.recordAuditEvent({
    companyId: "c12",
    category: "tenant",
    action: "company_exported",
    outcome: "success",
    targetType: "company",
    targetId: "c12",
  });

  const statePath = `${tempDir}/chipos-state.json`;
  const snapshot = JSON.parse(fs.readFileSync(statePath, "utf8")) as {
    audit: unknown[];
  };
  snapshot.audit = [];
  fs.writeFileSync(statePath, JSON.stringify(snapshot, null, 2));

  const reloaded = new ChipKernel({ dataDir: tempDir });
  const events = reloaded.listAuditEvents("c12");
  assert.equal(events.length, 1);
  assert.equal(events[0]?.action, "company_exported");
  assert.equal(reloaded.verifyAuditChain().ok, true);
});

test("ChipKernel persists owner, project, channel, engine, revision, and recovery state", () => {
  const tempDir = `/tmp/chipos-instance-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const kernel = new ChipKernel({ dataDir: tempDir });

  const owner = kernel.upsertOwnerProfile({
    companyId: "c13",
    email: "founder@example.com",
    preferredLanguage: "de",
    displayName: "Founder",
    password: "founder-secret",
  });
  const project = kernel.createProjectRoot({
    companyId: "c13",
    workspaceId: "w13",
    label: "Main product",
    rootPath: "/srv/main-product",
    source: "server_existing",
    programmingLanguage: "typescript",
    framework: "nextjs",
    gitInitialized: true,
  });
  const channel = kernel.createChannel({
    companyId: "c13",
    workspaceId: "w13",
    kind: "general",
    name: "General",
    boundProjectId: project.projectId,
  });
  const childChannel = kernel.createChannel({
    companyId: "c13",
    workspaceId: "w13",
    kind: "project",
    name: "Landing page",
    boundProjectId: project.projectId,
    parentChannelId: channel.channelId,
  });
  const activatedChannel = kernel.activateChannel({
    companyId: "c13",
    workspaceId: "w13",
    channelId: childChannel.channelId,
  });
  assert.equal(activatedChannel.channel.channelId, childChannel.channelId);
  assert.equal(activatedChannel.project.projectId, project.projectId);
  const engine = kernel.upsertEngineConnection({
    companyId: "c13",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
    accountLabel: "founder@openai",
  });
  const installedSkill = kernel.installSkillPackage({
    companyId: "c13",
    packageId: "official_customer_intake",
    source: "official",
    status: "installed",
    approvedAt: "2026-04-01T00:00:00.000Z",
    installedAt: "2026-04-01T00:01:00.000Z",
  });
  const revision = kernel.createStagedRevision({
    companyId: "c13",
    workspaceId: "w13",
    channelId: channel.channelId,
    projectId: project.projectId,
    scope: "application",
    summary: "Add onboarding panel",
    rootPath: "/srv/main-product",
    status: "staged",
  });
  const recovery = kernel.upsertRecoveryState({
    companyId: "c13",
    status: "rollback_available",
    activeRevisionId: revision.revisionId,
    rollbackRevisionId: revision.revisionId,
    recoveryPageEnabled: true,
  });
  const ownerSession = kernel.loginOwner({
    companyId: "c13",
    email: "founder@example.com",
    password: "founder-secret",
  });
  const setup = kernel.getSetupProgress({
    companyId: "c13",
    workspaceId: "w13",
  });

  const reloaded = new ChipKernel({ dataDir: tempDir });
  assert.equal(reloaded.getOwnerProfile("c13")?.ownerId, owner.ownerId);
  assert.equal(Boolean(reloaded.authenticateOwnerSession(ownerSession.session.sessionId)), true);
  assert.equal(reloaded.listProjectRoots("c13").length, 1);
  assert.equal(reloaded.listProjectRoots("c13")[0]?.projectId, project.projectId);
  assert.equal(reloaded.listChannels("c13").length, 2);
  assert.equal(reloaded.listChannels("c13")[0]?.channelId, channel.channelId);
  assert.equal(reloaded.listChannels("c13")[1]?.parentChannelId, channel.channelId);
  assert.equal(
    reloaded.exportCompanyData("c13").workspaceChannelPreferences[0]?.lastActiveChannelId,
    childChannel.channelId
  );
  assert.equal(reloaded.exportCompanyData("c13").setupPlans.length, 1);
  assert.equal(reloaded.exportCompanyData("c13").setupSteps.length, setup.steps.length);
  assert.equal(reloaded.getPrimaryEngineConnection("c13")?.engineId, engine.engineId);
  assert.equal(reloaded.listSkillInstallations("c13")[0]?.installationId, installedSkill.installationId);
  assert.equal(reloaded.listStagedRevisions("c13").length, 1);
  assert.equal(reloaded.listStagedRevisions("c13")[0]?.revisionId, revision.revisionId);
  assert.equal(reloaded.getRecoveryState("c13")?.status, recovery.status);
});

test("ChipKernel can log the owner in with email and password and issue an opaque owner session", () => {
  const kernel = new ChipKernel({ persist: false });
  const owner = kernel.upsertOwnerProfile({
    companyId: "c131",
    email: "founder@example.com",
    preferredLanguage: "en",
    password: "founder-secret",
  });

  const session = kernel.loginOwner({
    companyId: "c131",
    email: "founder@example.com",
    password: "founder-secret",
  });

  assert.equal(session.owner.ownerId, owner.ownerId);
  assert.equal(session.credential.companyId, "c131");
  assert.equal(session.credential.role, "company_admin");
  assert.match(session.session.sessionId, /^session_/);
  assert.ok(session.session.sessionId.length >= "session_".length + 24);
  assert.equal(Boolean(kernel.authenticateOwnerSession(session.session.sessionId)), true);
  const revoked = kernel.revokeOwnerSession(session.session.sessionId, "logout");
  assert.equal(revoked?.session.status, "revoked");
  assert.equal(kernel.authenticateOwnerSession(session.session.sessionId), null);
  assert.throws(
    () =>
      kernel.loginOwner({
        companyId: "c131",
        email: "founder@example.com",
        password: "wrong-secret",
      }),
    /Invalid owner email or password/
  );
});

test("ChipKernel can issue and consume a one-time installer handoff token for the owner", () => {
  const kernel = new ChipKernel({ persist: false });
  const owner = kernel.upsertOwnerProfile({
    companyId: "c131handoff",
    email: "founder@example.com",
    preferredLanguage: "en",
    password: "founder-secret",
  });

  const issued = kernel.issueOwnerHandoffToken({
    companyId: "c131handoff",
    email: "founder@example.com",
    password: "founder-secret",
  });

  assert.equal(issued.owner.ownerId, owner.ownerId);
  assert.match(issued.token.handoffTokenId, /^handoff_/);
  assert.ok(issued.token.handoffTokenId.length >= "handoff_".length + 24);
  assert.equal(issued.token.status, "active");

  const exchanged = kernel.exchangeOwnerHandoffToken(issued.token.handoffTokenId);
  assert.equal(exchanged.owner.ownerId, owner.ownerId);
  assert.match(exchanged.session.sessionId, /^session_/);
  assert.ok(exchanged.session.sessionId.length >= "session_".length + 24);
  assert.equal(Boolean(kernel.authenticateOwnerSession(exchanged.session.sessionId)), true);
  assert.throws(
    () => kernel.exchangeOwnerHandoffToken(issued.token.handoffTokenId),
    /invalid or expired/i
  );
});

test("ChipKernel can verify an API-key primary engine connection and persist it as connected", async () => {
  const kernel = new ChipKernel({
    persist: false,
    fetchImpl: (async () =>
      new Response(
        JSON.stringify({
          output_text: "ENGINE_OK",
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )) as typeof fetch,
  });

  const verified = await kernel.verifyEngineConnection({
    companyId: "c131a",
    installerFlavor: "codex",
    authMode: "api_key",
    accountLabel: "founder@openai",
    apiKey: "openai-secret",
  });

  assert.equal(verified.engine.status, "connected");
  assert.equal(verified.engine.authMode, "api_key");
  assert.equal(verified.engine.accountLabel, "founder@openai");
  assert.equal(verified.verification.vendor, "openai");
});

test("ChipKernel records primary engine transitions in operational history", async () => {
  let shouldFail = false;
  const kernel = new ChipKernel({
    persist: false,
    fetchImpl: (async () => {
      if (shouldFail) {
        return new Response(JSON.stringify({ error: { message: "ENGINE_DOWN" } }), {
          status: 401,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          output_text: "ENGINE_OK",
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }) as typeof fetch,
  });

  const verified = await kernel.verifyEngineConnection({
    companyId: "c131engine",
    installerFlavor: "codex",
    authMode: "api_key",
    accountLabel: "founder@openai",
    apiKey: "openai-secret",
  });

  const stableHistory = kernel.pageMemory({
    companyId: "c131engine",
    relationshipId: verified.engine.engineId,
    tags: ["engine"],
    statusFacet: "stable",
    limit: 10,
  });
  assert.equal(stableHistory.nodes[0]?.title, "Primary engine connected for founder@openai");
  assert.equal(stableHistory.nodes[0]?.tags.includes("connected"), true);

  shouldFail = true;
  await assert.rejects(
    kernel.verifyEngineConnection({
      companyId: "c131engine",
      engineId: verified.engine.engineId,
      installerFlavor: "codex",
      authMode: "api_key",
      accountLabel: "founder@openai",
      apiKey: "bad-secret",
    }),
    /ENGINE_DOWN/
  );

  const attentionHistory = kernel.pageMemory({
    companyId: "c131engine",
    relationshipId: verified.engine.engineId,
    tags: ["engine"],
    statusFacet: "attention",
    limit: 10,
  });
  assert.equal(attentionHistory.nodes[0]?.title, "Primary engine disconnected for founder@openai");
  assert.equal(attentionHistory.nodes[0]?.tags.includes("disconnected"), true);
});

test("ChipKernel records local engine bring-up and recovery distinctly in operational history", () => {
  const kernel = new ChipKernel({ persist: false });

  const first = kernel.upsertEngineConnection({
    companyId: "c131localengine",
    installerFlavor: "codex",
    kind: "local_small",
    authMode: "account_login",
    status: "installing",
    accountLabel: "Local fast runtime",
  });
  kernel.upsertEngineConnection({
    companyId: "c131localengine",
    engineId: first.engineId,
    installerFlavor: "codex",
    kind: "local_small",
    authMode: "account_login",
    status: "connected",
    accountLabel: "Local fast runtime",
  });
  kernel.upsertEngineConnection({
    companyId: "c131localengine",
    engineId: first.engineId,
    installerFlavor: "codex",
    kind: "local_small",
    authMode: "account_login",
    status: "degraded",
    accountLabel: "Local fast runtime",
    failureReason: "probe_failed",
  });
  kernel.upsertEngineConnection({
    companyId: "c131localengine",
    engineId: first.engineId,
    installerFlavor: "codex",
    kind: "local_small",
    authMode: "account_login",
    status: "connected",
    accountLabel: "Local fast runtime",
  });

  const history = kernel.pageMemory({
    companyId: "c131localengine",
    relationshipId: first.engineId,
    tags: ["engine", "local_small"],
    limit: 10,
  });

  assert.equal(
    history.nodes.some(
      (entry) =>
        entry.title === "Local fast model recovered for Local fast runtime" &&
        entry.tags.includes("recovery") &&
        entry.tags.includes("local_small")
    ),
    true
  );
  assert.equal(
    history.nodes.some(
      (entry) =>
        entry.title === "Local fast model ready for Local fast runtime" &&
        entry.tags.includes("bringup")
    ),
    true
  );
});

test("ChipKernel automatically completes queued official skill installs and fails unsupported custom installs", () => {
  const kernel = new ChipKernel({ persist: false });
  const official = kernel.installSkillPackage({
    companyId: "c13skills",
    packageId: "official_customer_intake",
    source: "official",
    status: "installing",
  });
  const custom = kernel.installSkillPackage({
    companyId: "c13skills",
    packageId: "custom_untrusted_skill",
    source: "custom",
    title: "Custom untrusted skill",
    summary: "Custom package",
    status: "installing",
  });

  const result = kernel.runAutomaticSkillInstallCycle(5);

  assert.equal(result.scannedInstallations, 2);
  assert.equal(result.completedCount, 1);
  assert.equal(result.failedCount, 1);
  assert.equal(kernel.getSkillInstallation(official.installationId)?.status, "installed");
  assert.equal(kernel.getSkillInstallation(custom.installationId)?.status, "failed");
  assert.match(
    kernel.getSkillInstallation(custom.installationId)?.failureReason || "",
    /dedicated installer path/i
  );
  const skillMemory = kernel.getMemory("c13skills").nodes;
  assert.equal(
    skillMemory.some(
      (entry) =>
        entry.domain === "skill" &&
        entry.relationshipId === official.installationId &&
        entry.tags.includes("installed")
    ),
    true
  );
  assert.equal(
    skillMemory.some(
      (entry) =>
        entry.domain === "skill" &&
        entry.relationshipId === custom.installationId &&
        entry.tags.includes("failed")
    ),
    true
  );
  assert.deepEqual(kernel.getSkillInstallation(official.installationId)?.capabilityTypes, ["skill_package"]);
  assert.equal(kernel.getSkillInstallation(official.installationId)?.trustZone, "official_package");
  assert.equal(kernel.getSkillInstallation(official.installationId)?.runtime, "worker");
  assert.equal(kernel.getSkillInstallation(custom.installationId)?.trustZone, "custom_package");
  assert.equal(kernel.getSkillInstallation(custom.installationId)?.runtime, "worker");
});

test("ChipKernel registry surfaces protected core packages and capability slots", () => {
  const kernel = new ChipKernel({ persist: false });

  const registry = kernel.getRegistry();

  assert.equal(
    registry.protectedCorePackages.some((entry) => entry.packageId === "chip_memory_core" && entry.slot === "memory_engine"),
    true
  );
  assert.equal(
    registry.capabilitySlots.some(
      (entry) => entry.slot === "approval_engine" && entry.defaultPackageId === "chip_approval_core"
    ),
    true
  );
  assert.equal(
    registry.officialSkillPackages.some((entry) => entry.packageId === "official_customer_intake"),
    true
  );
});

test("ChipKernel surfaces adapter-required OpenClaw installs with a specific founder-readable failure", () => {
  const kernel = new ChipKernel({ persist: false });
  const imported = kernel.installSkillPackage({
    companyId: "c13openclawcycle",
    packageId: "openclaw_crm_sync",
    source: "custom",
    title: "CRM Sync",
    summary: "Imported OpenClaw skill metadata.",
    status: "installing",
    externalMetadata: {
      ecosystem: "openclaw",
      sourceReference: "https://example.com/skills/crm-sync",
      manifestFormat: "hybrid",
      runtimeStatus: "adapter_required",
      sourceDigest: "sha256:test",
      importedAt: "2026-04-07T00:00:00.000Z",
    },
  });

  const result = kernel.runAutomaticSkillInstallCycle(5);

  assert.equal(result.scannedInstallations, 1);
  assert.equal(result.completedCount, 0);
  assert.equal(result.failedCount, 1);
  assert.match(
    kernel.getSkillInstallation(imported.installationId)?.failureReason || "",
    /openclaw skills require a dedicated chipos adapter/i
  );
  const skillMemory = kernel.getMemory("c13openclawcycle").nodes;
  assert.equal(
    skillMemory.some(
      (entry) =>
        entry.domain === "skill" &&
        entry.relationshipId === imported.installationId &&
        entry.tags.includes("openclaw") &&
        entry.tags.includes("failed")
    ),
    true
  );
});

test("ChipKernel can import an OpenClaw-compatible skill into the governed custom lifecycle", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "chipos-openclaw-kernel-"));
  fs.writeFileSync(
    path.join(tempDir, "SKILL.md"),
    [
      "---",
      "name: CRM Sync",
      "description: Sync CRM updates into governed workflows.",
      "---",
      "",
      "# CRM Sync",
      "",
      "Bring CRM updates into ChipOS review flows.",
      "",
    ].join("\n"),
    "utf8"
  );

  const kernel = new ChipKernel({ persist: false });
  const installation = await kernel.importOpenClawSkill({
    companyId: "c13openclaw",
    reference: tempDir,
  });

  assert.equal(installation.source, "custom");
  assert.equal(installation.status, "pending_approval");
  assert.equal(installation.packageId, "openclaw_crm_sync");
  assert.equal(installation.externalMetadata?.ecosystem, "openclaw");
  assert.equal(installation.externalMetadata?.runtimeStatus, "adapter_required");
  assert.match(installation.summary, /dedicated ChipOS adapter review/i);
});

test("ChipKernel can review and promote an imported OpenClaw skill into an installed governed capability", () => {
  const kernel = new ChipKernel({ persist: false });
  const installation = kernel.installSkillPackage({
    companyId: "c13openclawreview",
    packageId: "openclaw_browser_intake",
    source: "custom",
    title: "Browser Intake",
    summary: "Browser workflow for intake forms.",
    status: "pending_approval",
    externalMetadata: {
      ecosystem: "openclaw",
      sourceReference: "https://example.com/skills/browser-intake",
      manifestFormat: "hybrid",
      runtimeStatus: "adapter_required",
      adapterReviewStatus: "pending",
      sourceDigest: "sha256:test",
      importedAt: "2026-04-07T00:00:00.000Z",
      entrypoint: "dist/index.js",
      documentationPath: "https://example.com/skills/browser-intake/SKILL.md",
      requiredPermissions: ["browser:use"],
    },
  });

  const reviewed = kernel.reviewImportedSkillAdapter({
    companyId: "c13openclawreview",
    installationId: installation.installationId,
  });

  assert.equal(reviewed.status, "installed");
  assert.equal(reviewed.externalMetadata?.runtimeStatus, "compatible_metadata_only");
  assert.equal(reviewed.externalMetadata?.adapterReviewStatus, "compatible");
  assert.equal(reviewed.externalMetadata?.mappedAppId, "browser");
  assert.equal(reviewed.externalMetadata?.mappedLane, "workflow_tool");
  assert.equal(reviewed.externalMetadata?.mappedSkillId, "browser_open_site");
});

test("ChipKernel blocks imported OpenClaw adapter review when metadata requests unsupported permissions", () => {
  const kernel = new ChipKernel({ persist: false });
  const installation = kernel.installSkillPackage({
    companyId: "c13openclawblocked",
    packageId: "openclaw_secret_sync",
    source: "custom",
    title: "Secret Sync",
    summary: "Sync secrets through a private connector.",
    status: "pending_approval",
    externalMetadata: {
      ecosystem: "openclaw",
      sourceReference: "https://example.com/skills/secret-sync",
      manifestFormat: "hybrid",
      runtimeStatus: "adapter_required",
      adapterReviewStatus: "pending",
      sourceDigest: "sha256:test",
      importedAt: "2026-04-07T00:00:00.000Z",
      entrypoint: "dist/index.js",
      requiredPermissions: ["secrets:use"],
    },
  });

  const reviewed = kernel.reviewImportedSkillAdapter({
    companyId: "c13openclawblocked",
    installationId: installation.installationId,
  });

  assert.equal(reviewed.status, "failed");
  assert.equal(reviewed.externalMetadata?.adapterReviewStatus, "blocked");
  assert.equal(reviewed.externalMetadata?.runtimeStatus, "adapter_required");
  assert.match(reviewed.failureReason || "", /unknown permission requirements/i);
});

test("ChipKernel surfaces imported skill adapter review state in onboarding and chat guidance", () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertEngineConnection({
    companyId: "c13openclawguidance",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });
  const project = kernel.createProjectRoot({
    companyId: "c13openclawguidance",
    workspaceId: "w13openclawguidance",
    label: "Company app",
    rootPath: "/srv/company-app",
    source: "server_existing",
    gitInitialized: true,
  });
  const activated = kernel.activateProject({
    companyId: "c13openclawguidance",
    workspaceId: "w13openclawguidance",
    projectId: project.projectId,
  });
  const installation = kernel.installSkillPackage({
    companyId: "c13openclawguidance",
    packageId: "openclaw_browser_intake",
    source: "custom",
    title: "Browser Intake",
    summary: "Browser workflow for intake forms.",
    status: "pending_approval",
    externalMetadata: {
      ecosystem: "openclaw",
      sourceReference: "https://example.com/skills/browser-intake",
      manifestFormat: "hybrid",
      runtimeStatus: "adapter_required",
      adapterReviewStatus: "pending",
      sourceDigest: "sha256:test",
      importedAt: "2026-04-07T00:00:00.000Z",
      entrypoint: "dist/index.js",
      documentationPath: "https://example.com/skills/browser-intake/SKILL.md",
      requiredPermissions: ["browser:use"],
    },
  });

  const onboardingPending = kernel.getOnboardingSnapshot({
    companyId: "c13openclawguidance",
    workspaceId: "w13openclawguidance",
  });
  assert.equal(
    onboardingPending.nextActions.some(
      (entry) => entry.kind === "review_imported_skills" && entry.installationId === installation.installationId
    ),
    true
  );
  const guidancePending = kernel.getChatSessionGuidance({
    companyId: "c13openclawguidance",
    workspaceId: "w13openclawguidance",
    channelId: activated.channel.channelId,
  });
  assert.equal(
    guidancePending.warnings.some((entry) => /waiting for ChipOS adapter review/i.test(entry)),
    true
  );

  kernel.updateSkillInstallation({
    companyId: "c13openclawguidance",
    installationId: installation.installationId,
    status: "failed",
    failureReason: "Adapter review blocked this import.",
    externalMetadata: {
      ...installation.externalMetadata!,
      runtimeStatus: "adapter_required",
      adapterReviewStatus: "blocked",
      adapterReviewSummary: "Unsupported permission requirements.",
    },
  });

  const onboardingBlocked = kernel.getOnboardingSnapshot({
    companyId: "c13openclawguidance",
    workspaceId: "w13openclawguidance",
  });
  assert.equal(
    onboardingBlocked.nextActions.some(
      (entry) => entry.kind === "review_imported_skills" && entry.installationId === installation.installationId
    ),
    true
  );
  const guidanceBlocked = kernel.getChatSessionGuidance({
    companyId: "c13openclawguidance",
    workspaceId: "w13openclawguidance",
    channelId: activated.channel.channelId,
  });
  assert.equal(
    guidanceBlocked.warnings.some((entry) => /blocked by adapter review and needs attention/i.test(entry)),
    true
  );
});

test("ChipKernel can route a capability request to an installed imported custom skill after adapter review", async () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertEngineConnection({
    companyId: "c13openclawuse",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });
  const installation = kernel.installSkillPackage({
    companyId: "c13openclawuse",
    packageId: "openclaw_browser_intake",
    source: "custom",
    title: "Browser Intake",
    summary: "Browser workflow for intake forms.",
    status: "pending_approval",
    externalMetadata: {
      ecosystem: "openclaw",
      sourceReference: "https://example.com/skills/browser-intake",
      manifestFormat: "hybrid",
      runtimeStatus: "adapter_required",
      adapterReviewStatus: "pending",
      sourceDigest: "sha256:test",
      importedAt: "2026-04-07T00:00:00.000Z",
      entrypoint: "dist/index.js",
      documentationPath: "https://example.com/skills/browser-intake/SKILL.md",
      requiredPermissions: ["browser:use"],
    },
  });
  kernel.reviewImportedSkillAdapter({
    companyId: "c13openclawuse",
    installationId: installation.installationId,
  });

  const task = await kernel.handleTask({
    company: { companyId: "c13openclawuse", name: "ChipOS Labs", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w13openclawuse", companyId: "c13openclawuse", name: "Core" },
    actor: { actorId: "a13openclawuse", workspaceId: "w13openclawuse", name: "Founder", role: "founder", isOwner: true },
    input: {
      text: "Use Browser Intake to handle this browser form workflow.",
      dataClassification: "internal",
    },
  });

  assert.equal(task.plan.executionPath, "use_installed_capability");
  assert.equal(task.plan.preferredSkillId, "openclaw_browser_intake");
  assert.equal(task.plan.app.appId, "browser");
  assert.equal(task.plan.skill.skillId, "browser_open_site");
  assert.equal(task.plan.lane, "workflow_tool");
  assert.equal(task.result?.appId, "browser");
  assert.equal(task.result?.skillId, "browser_open_site");
});

test("ChipKernel does not auto-select an imported skill when the request does not name it", async () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertEngineConnection({
    companyId: "c13openclawplain",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });
  const installation = kernel.installSkillPackage({
    companyId: "c13openclawplain",
    packageId: "openclaw_browser_intake",
    source: "custom",
    title: "Browser Intake",
    summary: "Browser workflow for intake forms.",
    status: "pending_approval",
    externalMetadata: {
      ecosystem: "openclaw",
      sourceReference: "https://example.com/skills/browser-intake",
      manifestFormat: "hybrid",
      runtimeStatus: "adapter_required",
      adapterReviewStatus: "pending",
      sourceDigest: "sha256:test",
      importedAt: "2026-04-07T00:00:00.000Z",
      entrypoint: "dist/index.js",
      documentationPath: "https://example.com/skills/browser-intake/SKILL.md",
      requiredPermissions: ["browser:use"],
    },
  });
  kernel.reviewImportedSkillAdapter({
    companyId: "c13openclawplain",
    installationId: installation.installationId,
  });

  const task = await kernel.handleTask({
    company: { companyId: "c13openclawplain", name: "ChipOS Labs", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w13openclawplain", companyId: "c13openclawplain", name: "Core" },
    actor: { actorId: "a13openclawplain", workspaceId: "w13openclawplain", name: "Founder", role: "founder", isOwner: true },
    input: {
      text: "Handle this browser form workflow.",
      dataClassification: "internal",
    },
  });

  assert.equal(task.plan.app.appId, "browser");
  assert.equal(task.plan.skill.skillId, "browser_open_site");
  assert.notEqual(task.plan.preferredSkillId, "openclaw_browser_intake");
});

test("ChipKernel can verify an account-login primary engine connection through the installed gateway", async () => {
  const previousGateway = process.env.CHIPOS_CODEX_ACCOUNT_GATEWAY_COMMAND;
  process.env.CHIPOS_CODEX_ACCOUNT_GATEWAY_COMMAND = "codex-gateway";
  try {
    const kernel = new ChipKernel({
      persist: false,
      engineGatewayRunner: async (input) => {
        assert.equal(input.action, "verify");
        assert.equal(input.command, "codex-gateway");
        return {
          connected: true,
          accountLabel: "founder@openai",
          model: "codex-gateway-model",
          output: "ACCOUNT_OK",
        };
      },
    });

    const verified = await kernel.verifyEngineConnection({
      companyId: "c131aa",
      installerFlavor: "codex",
      authMode: "account_login",
      accountLabel: "founder@openai",
    });

    assert.equal(verified.engine.status, "connected");
    assert.equal(verified.engine.authMode, "account_login");
    assert.equal(verified.engine.accountLabel, "founder@openai");
    assert.equal(verified.verification.vendor, "openai");
    assert.equal(verified.verification.model, "codex-gateway-model");
  } finally {
    if (previousGateway !== undefined) process.env.CHIPOS_CODEX_ACCOUNT_GATEWAY_COMMAND = previousGateway;
    else delete process.env.CHIPOS_CODEX_ACCOUNT_GATEWAY_COMMAND;
  }
});

test("ChipKernel uses a verified API-key primary engine for task execution", async () => {
  const kernel = new ChipKernel({
    persist: false,
    fetchImpl: (async () =>
      new Response(
        JSON.stringify({
          output_text: "MANAGED_ENGINE_OK",
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )) as typeof fetch,
  });

  await kernel.verifyEngineConnection({
    companyId: "c131b",
    installerFlavor: "codex",
    authMode: "api_key",
    accountLabel: "founder@openai",
    apiKey: "openai-secret",
  });

  const task = await kernel.handleTask({
    company: { companyId: "c131b", name: "Managed Engine Co", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w131b", companyId: "c131b", name: "Main" },
    actor: { actorId: "a131b", workspaceId: "w131b", name: "Founder", role: "owner", isOwner: true },
    input: { text: "Review the active code flow and suggest the next change.", dataClassification: "internal" },
  });

  assert.equal(task.status, "completed");
  assert.match(String(task.result?.provider || ""), /^managed-engine-/);
  assert.equal(task.result?.output, "MANAGED_ENGINE_OK");
});

test("ChipKernel uses a verified account-login primary engine for task execution", async () => {
  const previousGateway = process.env.CHIPOS_CODEX_ACCOUNT_GATEWAY_COMMAND;
  process.env.CHIPOS_CODEX_ACCOUNT_GATEWAY_COMMAND = "codex-gateway";
  try {
    const kernel = new ChipKernel({
      persist: false,
      engineGatewayRunner: async (input) => {
        if (input.action === "verify") {
          return {
            connected: true,
            accountLabel: "founder@openai",
            model: "codex-gateway-model",
            output: "ACCOUNT_OK",
          };
        }
        assert.equal(input.action, "execute");
        assert.match(String(input.backendSessionId || ""), /^codex_session_/);
        assert.equal(input.handoffSummary?.includes("Recent visible messages:"), true);
        assert.equal(input.request?.prompt, "Review the active code flow and suggest the next change.");
        assert.match(String(input.request?.workerSessionId || ""), /^worker_/);
        assert.match(String(input.request?.backendSessionId || ""), /^codex_session_/);
        assert.equal(input.request?.previousWorkerSessionId, undefined);
        assert.match(String(input.request?.handoffSummary || ""), /Project:/);
        return {
          model: "codex-gateway-model",
          summary: "Gateway executed the founder request.",
          output: "ACCOUNT_LOGIN_ENGINE_OK",
          backendSessionId: "codex_remote_thread_1",
        };
      },
    });
    const project = kernel.createProjectRoot({
      companyId: "c131c",
      workspaceId: "w131c",
      label: "Company app",
      rootPath: "/srv/company-app",
      source: "server_existing",
      gitInitialized: true,
    });
    const channel = kernel.createChannel({
      companyId: "c131c",
      workspaceId: "w131c",
      kind: "general",
      name: "General",
      boundProjectId: project.projectId,
    });

    await kernel.verifyEngineConnection({
      companyId: "c131c",
      installerFlavor: "codex",
      authMode: "account_login",
      accountLabel: "founder@openai",
    });

    const task = await kernel.handleTask({
      company: { companyId: "c131c", name: "Managed Gateway Co", primaryJurisdiction: "US" },
      workspace: { workspaceId: "w131c", companyId: "c131c", name: "Main" },
      actor: { actorId: "a131c", workspaceId: "w131c", name: "Founder", role: "owner", isOwner: true },
      channelId: channel.channelId,
      input: { text: "Review the active code flow and suggest the next change.", dataClassification: "internal" },
    });

    assert.equal(task.status, "completed");
    assert.match(String(task.result?.provider || ""), /^managed-account-/);
    assert.equal(task.result?.output, "ACCOUNT_LOGIN_ENGINE_OK");
    assert.equal(task.result?.backendSessionId, "codex_remote_thread_1");
    assert.equal(kernel.listWorkerSessions("c131c", channel.channelId)[0]?.backendSessionId, "codex_remote_thread_1");
  } finally {
    if (previousGateway !== undefined) process.env.CHIPOS_CODEX_ACCOUNT_GATEWAY_COMMAND = previousGateway;
    else delete process.env.CHIPOS_CODEX_ACCOUNT_GATEWAY_COMMAND;
  }
});

test("ChipKernel persists owner secrets and owner sessions outside the main kernel snapshot", () => {
  const tempDir = path.join(
    os.tmpdir(),
    `chipos-owner-auth-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  const previousSecret = process.env.CHIPOS_STATE_SECRET;
  const previousRequireEncrypted = process.env.CHIPOS_REQUIRE_ENCRYPTED_STATE;
  delete process.env.CHIPOS_STATE_SECRET;
  delete process.env.CHIPOS_REQUIRE_ENCRYPTED_STATE;
  try {
    const kernel = new ChipKernel({ dataDir: tempDir });
    kernel.upsertOwnerProfile({
      companyId: "c132",
      email: "founder@example.com",
      preferredLanguage: "en",
      password: "founder-secret",
    });
    kernel.loginOwner({
      companyId: "c132",
      email: "founder@example.com",
      password: "founder-secret",
    });

    const mainSnapshot = fs.readFileSync(path.join(tempDir, "chipos-state.json"), "utf8");
    const ownerAuthSnapshot = fs.readFileSync(path.join(tempDir, "chipos-owner-auth.json"), "utf8");

    assert.equal(mainSnapshot.includes('"ownerSecrets"'), false);
    assert.equal(mainSnapshot.includes('"ownerSessions"'), false);
    assert.equal(ownerAuthSnapshot.includes('"ownerSecrets"'), true);
    assert.equal(ownerAuthSnapshot.includes('"ownerSessions"'), true);
  } finally {
    if (previousSecret !== undefined) process.env.CHIPOS_STATE_SECRET = previousSecret;
    else delete process.env.CHIPOS_STATE_SECRET;
    if (previousRequireEncrypted !== undefined) process.env.CHIPOS_REQUIRE_ENCRYPTED_STATE = previousRequireEncrypted;
    else delete process.env.CHIPOS_REQUIRE_ENCRYPTED_STATE;
  }
});

test("ChipKernel persists engine API-key secrets outside the main kernel snapshot", async () => {
  const tempDir = path.join(
    os.tmpdir(),
    `chipos-engine-auth-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  const previousSecret = process.env.CHIPOS_STATE_SECRET;
  const previousRequireEncrypted = process.env.CHIPOS_REQUIRE_ENCRYPTED_STATE;
  delete process.env.CHIPOS_STATE_SECRET;
  delete process.env.CHIPOS_REQUIRE_ENCRYPTED_STATE;
  try {
    const kernel = new ChipKernel({
      dataDir: tempDir,
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({
            output_text: "ENGINE_OK",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        )) as typeof fetch,
    });
    await kernel.verifyEngineConnection({
      companyId: "c132b",
      installerFlavor: "codex",
      authMode: "api_key",
      accountLabel: "founder@openai",
      apiKey: "openai-secret",
    });

    const mainSnapshot = fs.readFileSync(path.join(tempDir, "chipos-state.json"), "utf8");
    const engineAuthSnapshot = fs.readFileSync(path.join(tempDir, "chipos-engine-auth.json"), "utf8");

    assert.equal(mainSnapshot.includes('"engineSecrets"'), false);
    assert.equal(engineAuthSnapshot.includes('"engineSecrets"'), true);
  } finally {
    if (previousSecret !== undefined) process.env.CHIPOS_STATE_SECRET = previousSecret;
    else delete process.env.CHIPOS_STATE_SECRET;
    if (previousRequireEncrypted !== undefined) process.env.CHIPOS_REQUIRE_ENCRYPTED_STATE = previousRequireEncrypted;
    else delete process.env.CHIPOS_REQUIRE_ENCRYPTED_STATE;
  }
});

test("ChipKernel resolves project from channel binding and keeps primary-engine mode when connected", async () => {
  const kernel = new ChipKernel({ persist: false });
  const project = kernel.createProjectRoot({
    companyId: "c14",
    workspaceId: "w14",
    label: "Main",
    rootPath: "/srv/main",
    source: "server_existing",
    gitInitialized: true,
  });
  const channel = kernel.createChannel({
    companyId: "c14",
    workspaceId: "w14",
    kind: "general",
    name: "General",
    boundProjectId: project.projectId,
  });
  kernel.upsertEngineConnection({
    companyId: "c14",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });

  const task = await kernel.handleTask({
    company: { companyId: "c14", name: "ChannelCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w14", companyId: "c14", name: "Main" },
    actor: { actorId: "a14", workspaceId: "w14", name: "Owner", role: "owner", isOwner: true },
    channelId: channel.channelId,
    input: {
      text: "Summarize this public onboarding update.",
      dataClassification: "public",
    },
  });

  assert.equal(task.request.channelId, channel.channelId);
  assert.equal(task.request.projectId, project.projectId);
  assert.equal(task.plan.operatingMode, "primary_engine");
  assert.equal(task.plan.executionPath, "use_installed_capability");
  assert.equal(task.plan.changeScope, "application");
  assert.equal(task.result?.operatingMode, "primary_engine");
});

test("ChipKernel falls back to local mode when the primary engine is disconnected", async () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertEngineConnection({
    companyId: "c15",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "disconnected",
    failureReason: "token_expired",
  });

  const task = await kernel.handleTask({
    company: { companyId: "c15", name: "FallbackCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w15", companyId: "c15", name: "Main" },
    actor: { actorId: "a15", workspaceId: "w15", name: "Owner", role: "owner", isOwner: true },
    input: {
      text: "Fix the bug in the repo and implement the onboarding flow.",
      dataClassification: "confidential",
    },
  });

  assert.equal(task.plan.operatingMode, "local_fallback");
  assert.equal(task.plan.lane, "local_model");
  assert.equal(task.plan.policyDecision.providerClass, "local");
  assert.equal(task.result?.operatingMode, "local_fallback");
});

test("ChipKernel records durable channel messages and worker session state for founder chat", async () => {
  const kernel = new ChipKernel({ persist: false });
  const project = kernel.createProjectRoot({
    companyId: "c15a",
    workspaceId: "w15a",
    label: "Company app",
    rootPath: "/srv/company-app",
    source: "server_existing",
    gitInitialized: true,
  });
  const channel = kernel.createChannel({
    companyId: "c15a",
    workspaceId: "w15a",
    kind: "general",
    name: "General",
    boundProjectId: project.projectId,
  });
  kernel.upsertEngineConnection({
    companyId: "c15a",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });

  const task = await kernel.handleTask({
    company: { companyId: "c15a", name: "ChatCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w15a", companyId: "c15a", name: "Main" },
    actor: { actorId: "a15a", workspaceId: "w15a", name: "Founder", role: "owner", isOwner: true },
    channelId: channel.channelId,
    input: {
      text: "Summarize this public onboarding update.",
      dataClassification: "public",
    },
  });

  const messages = kernel.listChannelMessages({
    companyId: "c15a",
    workspaceId: "w15a",
    channelId: channel.channelId,
  });
  const workerSessions = kernel.listWorkerSessions("c15a", channel.channelId);

  assert.equal(task.workerSessionId ? true : false, true);
  assert.equal(messages.length, 2);
  assert.equal(messages[0]?.role, "user");
  assert.equal(messages[0]?.body, "Summarize this public onboarding update.");
  assert.equal(messages[1]?.role, "assistant");
  assert.equal(messages[1]?.taskId, task.taskId);
  assert.equal(messages[0]?.workerSessionId, task.workerSessionId);
  assert.equal(workerSessions.length, 1);
  assert.equal(workerSessions[0]?.status, "active");
  assert.equal(workerSessions[0]?.backend, "codex");
  assert.match(String(workerSessions[0]?.backendSessionId || ""), /^codex_session_/);
});

test("ChipKernel pages channel messages backward from the latest visible history", async () => {
  const kernel = new ChipKernel({
    persist: false,
    workerSessionMessageLimit: 20,
    workerSessionTaskLimit: 20,
  });
  const project = kernel.createProjectRoot({
    companyId: "c15aa",
    workspaceId: "w15aa",
    label: "Company app",
    rootPath: "/srv/company-app",
    source: "server_existing",
    gitInitialized: true,
  });
  const channel = kernel.createChannel({
    companyId: "c15aa",
    workspaceId: "w15aa",
    kind: "general",
    name: "General",
    boundProjectId: project.projectId,
  });
  kernel.upsertEngineConnection({
    companyId: "c15aa",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });

  for (const prompt of ["First update.", "Second update.", "Third update."]) {
    await kernel.handleTask({
      company: { companyId: "c15aa", name: "MessageCo", primaryJurisdiction: "US" },
      workspace: { workspaceId: "w15aa", companyId: "c15aa", name: "Main" },
      actor: { actorId: "a15aa", workspaceId: "w15aa", name: "Founder", role: "owner", isOwner: true },
      channelId: channel.channelId,
      input: {
        text: prompt,
        dataClassification: "public",
      },
    });
  }

  const latestPage = kernel.pageChannelMessages({
    companyId: "c15aa",
    workspaceId: "w15aa",
    channelId: channel.channelId,
    projectId: project.projectId,
    limit: 2,
  });
  assert.equal(latestPage.messages.length, 2);
  assert.equal(latestPage.messages[0]?.body, "Third update.");
  assert.equal(latestPage.messages[1]?.role, "assistant");
  assert.equal(latestPage.hasMore, true);
  assert.equal(Boolean(latestPage.nextCursor), true);

  const previousPage = kernel.pageChannelMessages({
    companyId: "c15aa",
    workspaceId: "w15aa",
    channelId: channel.channelId,
    projectId: project.projectId,
    limit: 2,
    beforeMessageId: latestPage.nextCursor,
  });
  assert.equal(previousPage.messages.length, 2);
  assert.equal(previousPage.messages[0]?.body, "Second update.");
  assert.equal(previousPage.messages[1]?.role, "assistant");
});

test("ChipKernel rotates worker sessions when execution falls back from cloud to local", async () => {
  const kernel = new ChipKernel({ persist: false });
  const project = kernel.createProjectRoot({
    companyId: "c15b",
    workspaceId: "w15b",
    label: "Company app",
    rootPath: "/srv/company-app",
    source: "server_existing",
    gitInitialized: true,
  });
  const channel = kernel.createChannel({
    companyId: "c15b",
    workspaceId: "w15b",
    kind: "general",
    name: "General",
    boundProjectId: project.projectId,
  });
  const engine = kernel.upsertEngineConnection({
    companyId: "c15b",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });

  const firstTask = await kernel.handleTask({
    company: { companyId: "c15b", name: "RotateCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w15b", companyId: "c15b", name: "Main" },
    actor: { actorId: "a15b", workspaceId: "w15b", name: "Founder", role: "owner", isOwner: true },
    channelId: channel.channelId,
    input: {
      text: "Summarize this public onboarding update.",
      dataClassification: "public",
    },
  });
  kernel.upsertEngineConnection({
    ...engine,
    status: "disconnected",
    failureReason: "expired_login",
  });

  const secondTask = await kernel.handleTask({
    company: { companyId: "c15b", name: "RotateCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w15b", companyId: "c15b", name: "Main" },
    actor: { actorId: "a15b", workspaceId: "w15b", name: "Founder", role: "owner", isOwner: true },
    channelId: channel.channelId,
    input: {
      text: "Fix the bug in the repo and implement the onboarding flow.",
      dataClassification: "confidential",
    },
  });

  const workerSessions = kernel.listWorkerSessions("c15b", channel.channelId);
  assert.equal(workerSessions.length, 2);
  assert.equal(workerSessions[0]?.status, "active");
  assert.equal(workerSessions[0]?.backend, "local_model");
  assert.equal(workerSessions[0]?.previousWorkerSessionId, workerSessions[1]?.workerSessionId);
  assert.equal(workerSessions[1]?.status, "rotated");
  assert.equal(workerSessions[1]?.backend, "codex");
  assert.notEqual(firstTask.workerSessionId, secondTask.workerSessionId);
});

test("ChipKernel pages worker sessions backward from the active channel session", async () => {
  const kernel = new ChipKernel({
    persist: false,
    workerSessionMessageLimit: 20,
    workerSessionTaskLimit: 1,
  });
  const project = kernel.createProjectRoot({
    companyId: "c15bb",
    workspaceId: "w15bb",
    label: "Company app",
    rootPath: "/srv/company-app",
    source: "server_existing",
    gitInitialized: true,
  });
  const channel = kernel.createChannel({
    companyId: "c15bb",
    workspaceId: "w15bb",
    kind: "general",
    name: "General",
    boundProjectId: project.projectId,
  });
  kernel.upsertEngineConnection({
    companyId: "c15bb",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });

  for (const prompt of ["First task.", "Second task.", "Third task."]) {
    await kernel.handleTask({
      company: { companyId: "c15bb", name: "SessionCo", primaryJurisdiction: "US" },
      workspace: { workspaceId: "w15bb", companyId: "c15bb", name: "Main" },
      actor: { actorId: "a15bb", workspaceId: "w15bb", name: "Founder", role: "owner", isOwner: true },
      channelId: channel.channelId,
      input: {
        text: prompt,
        dataClassification: "public",
      },
    });
  }

  const latestPage = kernel.pageWorkerSessions({
    companyId: "c15bb",
    channelId: channel.channelId,
    limit: 1,
  });
  assert.equal(latestPage.workerSessions.length, 1);
  assert.equal(latestPage.workerSessions[0]?.status, "active");
  assert.equal(latestPage.hasMore, true);
  assert.equal(Boolean(latestPage.nextCursor), true);

  const previousPage = kernel.pageWorkerSessions({
    companyId: "c15bb",
    channelId: channel.channelId,
    limit: 1,
    beforeWorkerSessionId: latestPage.nextCursor,
  });
  assert.equal(previousPage.workerSessions.length, 1);
  assert.equal(previousPage.workerSessions[0]?.status, "rotated");
});

test("ChipKernel pages recent tasks backward from the active channel history", async () => {
  const kernel = new ChipKernel({
    persist: false,
    workerSessionMessageLimit: 20,
    workerSessionTaskLimit: 20,
  });
  const project = kernel.createProjectRoot({
    companyId: "c15bbt",
    workspaceId: "w15bbt",
    label: "Company app",
    rootPath: "/srv/company-app",
    source: "server_existing",
    gitInitialized: true,
  });
  const channel = kernel.createChannel({
    companyId: "c15bbt",
    workspaceId: "w15bbt",
    kind: "general",
    name: "General",
    boundProjectId: project.projectId,
  });
  kernel.upsertEngineConnection({
    companyId: "c15bbt",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });

  for (const prompt of ["First task page.", "Second task page.", "Third task page."]) {
    await kernel.handleTask({
      company: { companyId: "c15bbt", name: "PageTaskCo", primaryJurisdiction: "US" },
      workspace: { workspaceId: "w15bbt", companyId: "c15bbt", name: "Main" },
      actor: { actorId: "a15bbt", workspaceId: "w15bbt", name: "Founder", role: "owner", isOwner: true },
      channelId: channel.channelId,
      input: {
        text: prompt,
        dataClassification: "public",
      },
    });
  }

  const latestPage = kernel.pageTasks({
    companyId: "c15bbt",
    workspaceId: "w15bbt",
    channelId: channel.channelId,
    projectId: project.projectId,
    limit: 2,
  });
  assert.equal(latestPage.tasks.length, 2);
  assert.equal(latestPage.tasks[0]?.request.input.text, "Third task page.");
  assert.equal(latestPage.tasks[1]?.request.input.text, "Second task page.");
  assert.equal(latestPage.hasMore, true);
  assert.equal(Boolean(latestPage.nextCursor), true);

  const previousPage = kernel.pageTasks({
    companyId: "c15bbt",
    workspaceId: "w15bbt",
    channelId: channel.channelId,
    projectId: project.projectId,
    limit: 2,
    beforeTaskId: latestPage.nextCursor,
  });
  assert.equal(previousPage.tasks.length, 1);
  assert.equal(previousPage.tasks[0]?.request.input.text, "First task page.");
  assert.equal(previousPage.hasMore, false);
});

test("ChipKernel exposes worker session detail with related lineage, messages, and tasks", async () => {
  const kernel = new ChipKernel({
    persist: false,
    workerSessionMessageLimit: 20,
    workerSessionTaskLimit: 1,
  });
  const project = kernel.createProjectRoot({
    companyId: "c15bc",
    workspaceId: "w15bc",
    label: "Company app",
    rootPath: "/srv/company-app",
    source: "server_existing",
    gitInitialized: true,
  });
  const channel = kernel.createChannel({
    companyId: "c15bc",
    workspaceId: "w15bc",
    kind: "general",
    name: "General",
    boundProjectId: project.projectId,
  });
  kernel.upsertEngineConnection({
    companyId: "c15bc",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });

  await kernel.handleTask({
    company: { companyId: "c15bc", name: "DetailCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w15bc", companyId: "c15bc", name: "Main" },
    actor: { actorId: "a15bc", workspaceId: "w15bc", name: "Founder", role: "owner", isOwner: true },
    channelId: channel.channelId,
    input: {
      text: "First task for detail inspection.",
      dataClassification: "public",
    },
  });

  const secondTask = await kernel.handleTask({
    company: { companyId: "c15bc", name: "DetailCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w15bc", companyId: "c15bc", name: "Main" },
    actor: { actorId: "a15bc", workspaceId: "w15bc", name: "Founder", role: "owner", isOwner: true },
    channelId: channel.channelId,
    input: {
      text: "Second task for detail inspection.",
      dataClassification: "public",
    },
  });

  const activeSession = kernel.listWorkerSessions("c15bc", channel.channelId)[0]!;
  const detail = kernel.getWorkerSessionDetail({
    companyId: "c15bc",
    channelId: channel.channelId,
    workerSessionId: activeSession.workerSessionId,
    messageLimit: 4,
    taskLimit: 4,
  });

  assert.equal(detail.workerSession.workerSessionId, activeSession.workerSessionId);
  assert.equal(detail.channel?.channelId, channel.channelId);
  assert.equal(detail.project?.projectId, project.projectId);
  assert.equal(detail.previousSession?.status, "rotated");
  assert.equal(detail.messages.length, 2);
  assert.equal(detail.messages[0]?.body, "Second task for detail inspection.");
  assert.equal(detail.tasks.length, 1);
  assert.equal(detail.tasks[0]?.taskId, secondTask.taskId);
  assert.equal(detail.nextSessions.length, 0);
});

test("ChipKernel exposes founder task detail with messages, audit events, and worker context", async () => {
  const kernel = new ChipKernel({
    persist: false,
    workerSessionMessageLimit: 20,
    workerSessionTaskLimit: 20,
  });
  const project = kernel.createProjectRoot({
    companyId: "c15bd",
    workspaceId: "w15bd",
    label: "Company app",
    rootPath: "/srv/company-app",
    source: "server_existing",
    gitInitialized: true,
  });
  const channel = kernel.createChannel({
    companyId: "c15bd",
    workspaceId: "w15bd",
    kind: "general",
    name: "General",
    boundProjectId: project.projectId,
  });
  kernel.upsertEngineConnection({
    companyId: "c15bd",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });

  const task = await kernel.handleTask({
    company: { companyId: "c15bd", name: "TaskDetailCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w15bd", companyId: "c15bd", name: "Main" },
    actor: { actorId: "a15bd", workspaceId: "w15bd", name: "Founder", role: "owner", isOwner: true },
    channelId: channel.channelId,
    input: {
      text: "Inspect this founder task in detail.",
      dataClassification: "public",
    },
  });

  const detail = kernel.getTaskDetail({
    companyId: "c15bd",
    taskId: task.taskId,
    messageLimit: 4,
    auditLimit: 4,
  });

  assert.equal(detail.task.taskId, task.taskId);
  assert.equal(detail.channel?.channelId, channel.channelId);
  assert.equal(detail.project?.projectId, project.projectId);
  assert.equal(detail.workerSession?.workerSessionId, task.workerSessionId);
  assert.equal(detail.messages.length, 2);
  assert.equal(detail.messages[0]?.body, "Inspect this founder task in detail.");
  assert.equal(detail.messages[1]?.body, task.result?.summary);
  assert.equal(detail.auditEvents.length > 0, true);
  assert.equal(detail.auditEvents[0]?.targetId, task.taskId);
});

test("ChipKernel rotates worker sessions when a channel backend context gets too long", async () => {
  const kernel = new ChipKernel({
    persist: false,
    workerSessionMessageLimit: 2,
    workerSessionTaskLimit: 1,
  });
  const project = kernel.createProjectRoot({
    companyId: "c15c",
    workspaceId: "w15c",
    label: "Company app",
    rootPath: "/srv/company-app",
    source: "server_existing",
    gitInitialized: true,
  });
  const channel = kernel.createChannel({
    companyId: "c15c",
    workspaceId: "w15c",
    kind: "general",
    name: "General",
    boundProjectId: project.projectId,
  });
  kernel.upsertEngineConnection({
    companyId: "c15c",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });

  const firstTask = await kernel.handleTask({
    company: { companyId: "c15c", name: "ThreadCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w15c", companyId: "c15c", name: "Main" },
    actor: { actorId: "a15c", workspaceId: "w15c", name: "Founder", role: "owner", isOwner: true },
    channelId: channel.channelId,
    input: {
      text: "Summarize this public onboarding update.",
      dataClassification: "public",
    },
  });

  const secondTask = await kernel.handleTask({
    company: { companyId: "c15c", name: "ThreadCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w15c", companyId: "c15c", name: "Main" },
    actor: { actorId: "a15c", workspaceId: "w15c", name: "Founder", role: "owner", isOwner: true },
    channelId: channel.channelId,
    input: {
      text: "Continue the same onboarding workstream with the next safe change.",
      dataClassification: "public",
    },
  });

  const workerSessions = kernel.listWorkerSessions("c15c", channel.channelId);
  assert.equal(workerSessions.length, 2);
  assert.equal(workerSessions[0]?.status, "active");
  assert.equal(workerSessions[0]?.backend, "codex");
  assert.equal(workerSessions[0]?.rolloverCount, 1);
  assert.equal(workerSessions[0]?.previousWorkerSessionId, workerSessions[1]?.workerSessionId);
  assert.notEqual(workerSessions[0]?.backendSessionId, workerSessions[1]?.backendSessionId);
  assert.match(String(workerSessions[0]?.handoffSummary || ""), /Recent visible messages:/);
  assert.match(String(workerSessions[0]?.handoffSummary || ""), /Summarize this public onboarding update\./);
  assert.equal(workerSessions[1]?.status, "rotated");
  assert.equal(workerSessions[1]?.closeReason, "rotated");
  assert.notEqual(firstTask.workerSessionId, secondTask.workerSessionId);
});

test("ChipKernel rotates worker sessions when approximate context tokens exceed the threshold", async () => {
  const kernel = new ChipKernel({
    persist: false,
    workerSessionMessageLimit: 20,
    workerSessionTaskLimit: 20,
    workerSessionApproxTokenLimit: 60,
    workerSessionNoiseTokenLimit: 1_000,
  });
  const project = kernel.createProjectRoot({
    companyId: "c15d",
    workspaceId: "w15d",
    label: "Company app",
    rootPath: "/srv/company-app",
    source: "server_existing",
    gitInitialized: true,
  });
  const channel = kernel.createChannel({
    companyId: "c15d",
    workspaceId: "w15d",
    kind: "general",
    name: "General",
    boundProjectId: project.projectId,
  });
  kernel.upsertEngineConnection({
    companyId: "c15d",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });

  await kernel.handleTask({
    company: { companyId: "c15d", name: "TokenCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w15d", companyId: "c15d", name: "Main" },
    actor: { actorId: "a15d", workspaceId: "w15d", name: "Founder", role: "owner", isOwner: true },
    channelId: channel.channelId,
    input: {
      text: "A".repeat(220),
      dataClassification: "public",
    },
  });

  const secondTask = await kernel.handleTask({
    company: { companyId: "c15d", name: "TokenCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w15d", companyId: "c15d", name: "Main" },
    actor: { actorId: "a15d", workspaceId: "w15d", name: "Founder", role: "owner", isOwner: true },
    channelId: channel.channelId,
    input: {
      text: "Continue the same workstream.",
      dataClassification: "public",
    },
  });

  const workerSessions = kernel.listWorkerSessions("c15d", channel.channelId);
  assert.equal(workerSessions.length, 2);
  assert.equal(workerSessions[0]?.status, "active");
  assert.equal(workerSessions[1]?.status, "rotated");
  assert.equal(workerSessions[0]?.workerSessionId, secondTask.workerSessionId);
  assert.notEqual(workerSessions[1]?.workerSessionId, secondTask.workerSessionId);
});

test("ChipKernel rotates worker sessions when non-user context noise grows too high", async () => {
  const kernel = new ChipKernel({
    persist: false,
    workerSessionMessageLimit: 20,
    workerSessionTaskLimit: 20,
    workerSessionApproxTokenLimit: 2_000,
    workerSessionNoiseTokenLimit: 40,
  });
  const project = kernel.createProjectRoot({
    companyId: "c15e",
    workspaceId: "w15e",
    label: "Company app",
    rootPath: "/srv/company-app",
    source: "server_existing",
    gitInitialized: true,
  });
  const channel = kernel.createChannel({
    companyId: "c15e",
    workspaceId: "w15e",
    kind: "general",
    name: "General",
    boundProjectId: project.projectId,
  });
  kernel.upsertEngineConnection({
    companyId: "c15e",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });

  await kernel.handleTask({
    company: { companyId: "c15e", name: "NoiseCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w15e", companyId: "c15e", name: "Main" },
    actor: { actorId: "a15e", workspaceId: "w15e", name: "Founder", role: "owner", isOwner: true },
    channelId: channel.channelId,
    input: {
      text: "ok",
      dataClassification: "public",
    },
  });

  const secondTask = await kernel.handleTask({
    company: { companyId: "c15e", name: "NoiseCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w15e", companyId: "c15e", name: "Main" },
    actor: { actorId: "a15e", workspaceId: "w15e", name: "Founder", role: "owner", isOwner: true },
    channelId: channel.channelId,
    input: {
      text: "Keep going.",
      dataClassification: "public",
    },
  });

  const workerSessions = kernel.listWorkerSessions("c15e", channel.channelId);
  assert.equal(workerSessions.length, 2);
  assert.equal(workerSessions[0]?.status, "active");
  assert.equal(workerSessions[1]?.status, "rotated");
  assert.equal(workerSessions[0]?.workerSessionId, secondTask.workerSessionId);
  assert.notEqual(workerSessions[1]?.workerSessionId, secondTask.workerSessionId);
});

test("ChipKernel plans official skill installation before self-modification for capability-extension requests", async () => {
  const kernel = new ChipKernel({ persist: false });

  const task = await kernel.handleTask({
    company: { companyId: "c16", name: "WorkflowCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w16", companyId: "c16", name: "Main" },
    actor: { actorId: "a16", workspaceId: "w16", name: "Owner", role: "owner", isOwner: true },
    input: {
      text: "Install a customer intake workflow inside ChipOS.",
      dataClassification: "internal",
    },
  });

  assert.equal(task.plan.executionPath, "install_official_skill");
  assert.equal(task.plan.approvalRequired, true);
  assert.equal(task.plan.reasonCode, "official_skill_available_review_required");
  assert.equal(task.status, "awaiting_approval");
  assert.match(task.result?.summary || "", /official skill/i);
});

test("ChipKernel reuses an installed skill capability before suggesting another install", async () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.installSkillPackage({
    companyId: "c17",
    packageId: "official_customer_intake",
    source: "official",
    status: "installed",
    approvedAt: "2026-04-01T00:00:00.000Z",
    installedAt: "2026-04-01T00:01:00.000Z",
  });

  const task = await kernel.handleTask({
    company: { companyId: "c17", name: "WorkflowCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w17", companyId: "c17", name: "Main" },
    actor: { actorId: "a17", workspaceId: "w17", name: "Owner", role: "owner", isOwner: true },
    input: {
      text: "Add a customer intake workflow inside ChipOS.",
      dataClassification: "internal",
    },
  });

  assert.equal(task.plan.executionPath, "use_installed_capability");
  assert.equal(task.plan.preferredSkillId, "official_customer_intake");
  assert.equal(task.plan.approvalRequired, false);
  assert.equal(task.status, "completed");
});

test("ChipKernel recalls promoted playbooks and recent experiences before a repeated task runs", async () => {
  const kernel = new ChipKernel({ persist: false });
  const baseInput = {
    company: { companyId: "c17memory", name: "WorkflowCo", primaryJurisdiction: "US" as const },
    workspace: { workspaceId: "w17memory", companyId: "c17memory", name: "Main" },
    actor: { actorId: "a17memory", workspaceId: "w17memory", name: "Owner", role: "owner", isOwner: true },
  };

  for (let index = 0; index < 3; index += 1) {
    await kernel.handleTask({
      ...baseInput,
      input: {
        text: "Summarize this workflow again.",
        dataClassification: "internal",
      },
    });
  }

  const repeated = await kernel.handleTask({
    ...baseInput,
    input: {
      text: "Summarize this workflow again with the known pattern.",
      dataClassification: "internal",
    },
  });

  assert.ok((repeated.retrieval.experiences || []).length >= 1);
  assert.ok((repeated.retrieval.playbooks || []).length >= 1);
  assert.equal(
    (repeated.retrieval.recallNotes || []).some((entry) => /Promoted playbook/i.test(entry)),
    true
  );
});

test("ChipKernel builds a localized onboarding snapshot and activates the General channel for a project", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "chipos-onboarding-"));
  const discoveredRoot = path.join(root, "found-app");
  fs.mkdirSync(discoveredRoot, { recursive: true });
  fs.writeFileSync(path.join(discoveredRoot, "package.json"), JSON.stringify({ name: "found-app" }));

  const kernel = new ChipKernel({ persist: false });
  kernel.upsertOwnerProfile({
    companyId: "c18",
    email: "founder@example.com",
    preferredLanguage: "de",
    displayName: "Founder",
  });
  kernel.upsertEngineConnection({
    companyId: "c18",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "disconnected",
    failureReason: "expired_login",
  });

  const onboardingBefore = kernel.getOnboardingSnapshot({
    companyId: "c18",
    workspaceId: "w18",
    roots: [root],
    maxDepth: 2,
    limit: 10,
  });
  assert.match(onboardingBefore.message, /ChipOS laeuft/i);
  assert.match(onboardingBefore.message, /Hintergrund-Setup/i);
  assert.match(onboardingBefore.message, /bevorzugt lokal/i);
  assert.equal(onboardingBefore.discoveredProjects.some((entry) => entry.rootPath === discoveredRoot), true);
  assert.equal(onboardingBefore.hasMoreDiscoveredProjects, false);
  assert.equal(onboardingBefore.setup?.status, "failed");
  assert.equal(onboardingBefore.nextActions.some((entry) => entry.kind === "connect_engine"), true);
  assert.equal(onboardingBefore.nextActions.some((entry) => entry.kind === "review_setup"), false);
  assert.equal(onboardingBefore.nextActions.some((entry) => entry.kind === "create_project"), true);
  assert.equal(onboardingBefore.nextActions.some((entry) => entry.rootPath === discoveredRoot), true);

  const project = kernel.createProjectRoot({
    companyId: "c18",
    workspaceId: "w18",
    label: "Found app",
    rootPath: discoveredRoot,
    source: "server_existing",
    gitInitialized: false,
  });
  const activated = kernel.activateProject({
    companyId: "c18",
    workspaceId: "w18",
    projectId: project.projectId,
  });
  assert.equal(activated.channel.kind, "general");
  assert.equal(activated.channel.boundProjectId, project.projectId);

  const onboardingAfter = kernel.getOnboardingSnapshot({
    companyId: "c18",
    workspaceId: "w18",
    roots: [root],
    maxDepth: 2,
    limit: 10,
  });
  assert.equal(onboardingAfter.activeChannel?.channelId, activated.channel.channelId);
  assert.equal(onboardingAfter.hasMoreDiscoveredProjects, false);
  assert.equal(onboardingAfter.setup?.status, "failed");
  assert.equal(onboardingAfter.nextActions.some((entry) => entry.kind === "review_setup"), false);
  assert.equal(onboardingAfter.nextActions.some((entry) => entry.kind === "continue_chat"), true);
});

test("ChipKernel surfaces failed primary-engine health directly in setup readiness", () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertOwnerProfile({
    companyId: "c18engine",
    email: "founder@example.com",
    preferredLanguage: "en",
    password: "founder-secret",
  });
  kernel.upsertEngineConnection({
    companyId: "c18engine",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "disconnected",
    failureReason: "Incorrect API key provided.",
  });
  const project = kernel.createProjectRoot({
    companyId: "c18engine",
    workspaceId: "w18engine",
    label: "Company app",
    rootPath: "/srv/company-app-engine",
    source: "server_existing",
    gitInitialized: true,
  });
  kernel.activateProject({
    companyId: "c18engine",
    workspaceId: "w18engine",
    projectId: project.projectId,
  });

  const setup = kernel.getSetupProgress({
    companyId: "c18engine",
    workspaceId: "w18engine",
  });
  const primaryEngineStep = setup.steps.find((step) => step.kind === "confirm_primary_engine_health");
  assert.equal(primaryEngineStep?.status, "failed");
  assert.equal(primaryEngineStep?.readiness, "blocked");
  assert.equal(primaryEngineStep?.errorSummary, "Incorrect API key provided.");
  assert.equal(primaryEngineStep?.lastTaskSummary, "Incorrect API key provided.");
  assert.equal(primaryEngineStep?.recommendedAction?.kind, "connect_engine");
  assert.equal(primaryEngineStep?.artifacts?.primaryEngineProbe?.verificationStatus, "reconnect_required");
  assert.equal(primaryEngineStep?.artifacts?.primaryEngineProbe?.detail, "Incorrect API key provided.");
  assert.equal(
    primaryEngineStep?.artifacts?.primaryEngineProbe?.enginePathPrompt,
    "Choose how ChipOS should think and run."
  );
  assert.equal(
    primaryEngineStep?.artifacts?.primaryEngineProbe?.enginePathChoices.some(
      (choice) =>
        choice.pathId === "codex_cli" &&
        choice.authMode === "account_login" &&
        choice.title === "Use Codex CLI"
    ),
    true
  );
  assert.equal(
    primaryEngineStep?.artifacts?.primaryEngineProbe?.enginePathChoices.some(
      (choice) => choice.pathId === "api_key" && choice.status === "advanced"
    ),
    true
  );
  assert.equal(
    primaryEngineStep?.artifacts?.primaryEngineProbe?.nextAction?.kind,
    "connect_engine"
  );
  assert.equal(setup.installReadiness.missing.some((entry) => /primary engine/i.test(entry)), true);
  assert.equal(setup.installReadiness.primaryEngine.verificationStatus, "reconnect_required");
  assert.equal(setup.installReadiness.primaryEngine.detail, "Incorrect API key provided.");
  assert.equal(setup.installReadiness.transition.targetStatus, "fully_ready");
  assert.equal(setup.installReadiness.transition.nextAction?.kind, "connect_engine");
  assert.equal(setup.installReadiness.milestones.engineConnected.state, "blocked");
  assert.equal(setup.installReadiness.milestones.localRuntimeComplete.state, "blocked");
  assert.equal(setup.plan.status, "failed");
});

test("ChipKernel advances from reconnect_required to engine-connected after a successful primary-engine verify", async () => {
  const kernel = new ChipKernel({
    persist: false,
    fetchImpl: (async () =>
      new Response(
        JSON.stringify({
          output_text: "ENGINE_OK",
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )) as typeof fetch,
  });
  kernel.upsertOwnerProfile({
    companyId: "c18engineok",
    email: "founder@example.com",
    preferredLanguage: "en",
    password: "founder-secret",
  });
  const disconnected = kernel.upsertEngineConnection({
    companyId: "c18engineok",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "api_key",
    status: "disconnected",
    accountLabel: "founder@openai",
    failureReason: "Incorrect API key provided.",
  });
  const project = kernel.createProjectRoot({
    companyId: "c18engineok",
    workspaceId: "w18engineok",
    label: "Company app",
    rootPath: "/srv/company-app-engine-ok",
    source: "server_existing",
    gitInitialized: true,
  });
  kernel.activateProject({
    companyId: "c18engineok",
    workspaceId: "w18engineok",
    projectId: project.projectId,
  });

  const before = kernel.getSetupProgress({
    companyId: "c18engineok",
    workspaceId: "w18engineok",
  });
  assert.equal(before.installReadiness.primaryEngine.verificationStatus, "reconnect_required");
  assert.equal(before.installReadiness.milestones.engineConnected.state, "blocked");

  await kernel.verifyEngineConnection({
    companyId: "c18engineok",
    engineId: disconnected.engineId,
    installerFlavor: "codex",
    authMode: "api_key",
    accountLabel: "founder@openai",
    apiKey: "openai-secret",
  });

  const after = kernel.getSetupProgress({
    companyId: "c18engineok",
    workspaceId: "w18engineok",
  });
  const primaryEngineStep = after.steps.find((step) => step.kind === "confirm_primary_engine_health");
  assert.equal(primaryEngineStep?.status, "completed");
  assert.equal(after.plan.status, "running");
  assert.equal(after.installReadiness.status, "engine_connected");
  assert.equal(after.installReadiness.primaryEngine.verificationStatus, "connected");
  assert.equal(after.installReadiness.milestones.engineConnected.state, "completed");
  assert.equal(after.installReadiness.milestones.localRuntimeComplete.state, "blocked");
  assert.equal(after.installReadiness.transition.nextAction?.kind, "finish_local_setup");
});

test("ChipKernel surfaces local readiness guidance when prefer_local is configured but no local model is connected", () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertOwnerProfile({
    companyId: "c18local",
    email: "founder@example.com",
    preferredLanguage: "en",
  });
  kernel.upsertEngineConnection({
    companyId: "c18local",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });
  const project = kernel.createProjectRoot({
    companyId: "c18local",
    workspaceId: "w18local",
    label: "Company app",
    rootPath: "/srv/company-app-local-readiness",
    source: "server_existing",
    gitInitialized: true,
  });
  const activated = kernel.activateProject({
    companyId: "c18local",
    workspaceId: "w18local",
    projectId: project.projectId,
  });

  const onboarding = kernel.getOnboardingSnapshot({
    companyId: "c18local",
    workspaceId: "w18local",
  });
  const guidance = kernel.getChatSessionGuidance({
    companyId: "c18local",
    workspaceId: "w18local",
    channelId: activated.channel.channelId,
  });

  assert.match(onboarding.message, /Execution bias prefers local\./);
  assert.match(onboarding.message, /Local fast is not installed yet; local strong is not installed yet\./);
  assert.equal(onboarding.nextActions.some((entry) => entry.kind === "finish_local_setup"), true);
  assert.equal(
    guidance.warnings.some((entry) => /Execution bias prefers local, but local runtime and models are not installed yet\./i.test(entry)),
    true
  );
  assert.equal(guidance.nextActions.some((entry) => entry.kind === "finish_local_setup"), true);
  assert.equal(
    guidance.suggestedPrompts.some((entry) => /what still has to be installed so prefer local can actually take effect on this server/i.test(entry)),
    true
  );
});

test("ChipKernel surfaces repair_local_path when prefer_local is configured but the local lane degraded", () => {
  const previousLocalVendor = process.env.CHIPOS_LOCAL_VENDOR;
  const previousLocalSmall = process.env.CHIPOS_LOCAL_SMALL_MODEL;
  delete process.env.CHIPOS_LOCAL_STRONG_MODEL;
  process.env.CHIPOS_LOCAL_VENDOR = "ollama";
  process.env.CHIPOS_LOCAL_SMALL_MODEL = "qwen3:8b";

  try {
    const kernel = new ChipKernel({ persist: false });
    kernel.upsertOwnerProfile({
      companyId: "c18repair",
      email: "founder@example.com",
      preferredLanguage: "en",
    });
    kernel.upsertEngineConnection({
      companyId: "c18repair",
      installerFlavor: "codex",
      kind: "codex",
      authMode: "account_login",
      status: "connected",
    });
    kernel.upsertEngineConnection({
      companyId: "c18repair",
      installerFlavor: "codex",
      kind: "local_small",
      authMode: "account_login",
      status: "degraded",
      accountLabel: "Local fast runtime",
      failureReason: "model_health_probe_failed",
    });
    const project = kernel.createProjectRoot({
      companyId: "c18repair",
      workspaceId: "w18repair",
      label: "Company app",
      rootPath: "/srv/company-app-local-repair",
      source: "server_existing",
      gitInitialized: true,
    });
    const activated = kernel.activateProject({
      companyId: "c18repair",
      workspaceId: "w18repair",
      projectId: project.projectId,
    });

    const onboarding = kernel.getOnboardingSnapshot({
      companyId: "c18repair",
      workspaceId: "w18repair",
    });
    const guidance = kernel.getChatSessionGuidance({
      companyId: "c18repair",
      workspaceId: "w18repair",
      channelId: activated.channel.channelId,
    });

    assert.match(onboarding.message, /Local fast is degraded/i);
    assert.equal(onboarding.nextActions.some((entry) => entry.kind === "repair_local_path"), true);
    assert.equal(
      guidance.warnings.some((entry) => /local path is degraded or disconnected/i.test(entry)),
      true
    );
    assert.equal(guidance.nextActions.some((entry) => entry.kind === "repair_local_path"), true);
    assert.equal(
      guidance.suggestedPrompts.some((entry) => /which local runtime or model degraded and how to recover it safely/i.test(entry)),
      true
    );
  } finally {
    if (previousLocalVendor === undefined) delete process.env.CHIPOS_LOCAL_VENDOR;
    else process.env.CHIPOS_LOCAL_VENDOR = previousLocalVendor;
    if (previousLocalSmall === undefined) delete process.env.CHIPOS_LOCAL_SMALL_MODEL;
    else process.env.CHIPOS_LOCAL_SMALL_MODEL = previousLocalSmall;
  }
});

test("ChipKernel keeps Codex or Claude as the primary engine even after local models are updated", () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertEngineConnection({
    companyId: "c18primary",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "disconnected",
    failureReason: "expired_login",
  });
  kernel.upsertEngineConnection({
    companyId: "c18primary",
    installerFlavor: "codex",
    kind: "local_small",
    authMode: "account_login",
    status: "connected",
    accountLabel: "Local fast runtime",
  });
  kernel.upsertEngineConnection({
    companyId: "c18primary",
    installerFlavor: "codex",
    kind: "local_strong",
    authMode: "account_login",
    status: "installing",
    accountLabel: "Local strong runtime",
  });

  const primaryEngine = kernel.getPrimaryEngineConnection("c18primary");

  assert.equal(primaryEngine?.kind, "codex");
  assert.equal(primaryEngine?.status, "disconnected");
});

test("ChipKernel builds a unified chat bootstrap and guidance for the active General channel", async () => {
  const discoveryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "chipos-kernel-chat-bootstrap-"));
  const projectRoot = path.join(discoveryRoot, "company-app");
  fs.mkdirSync(projectRoot, { recursive: true });
  fs.writeFileSync(path.join(projectRoot, "package.json"), JSON.stringify({ name: "company-app" }), "utf8");
  const previousDiscoveryRoots = process.env.CHIPOS_PROJECT_DISCOVERY_ROOTS;
  process.env.CHIPOS_PROJECT_DISCOVERY_ROOTS = discoveryRoot;
  try {
    const kernel = new ChipKernel({ persist: false });
    kernel.upsertOwnerProfile({
      companyId: "c181",
      email: "founder@example.com",
      preferredLanguage: "vi",
    });
    kernel.upsertEngineConnection({
      companyId: "c181",
      installerFlavor: "codex",
      kind: "codex",
      authMode: "account_login",
      status: "disconnected",
      failureReason: "expired_login",
    });
    kernel.upsertEngineConnection({
      companyId: "c181",
      installerFlavor: "codex",
      kind: "local_small",
      authMode: "account_login",
      status: "connected",
      accountLabel: "Local fast runtime",
    });
    kernel.upsertEngineConnection({
      companyId: "c181",
      installerFlavor: "codex",
      kind: "local_strong",
      authMode: "account_login",
      status: "installing",
      accountLabel: "Local strong runtime",
    });
    const project = kernel.createProjectRoot({
      companyId: "c181",
      workspaceId: "w181",
      label: "Company app",
      rootPath: projectRoot,
      source: "server_existing",
      gitInitialized: true,
    });
    const activated = kernel.activateProject({
      companyId: "c181",
      workspaceId: "w181",
      projectId: project.projectId,
    });
    kernel.upsertRecoveryState({
      companyId: "c181",
      status: "rollback_available",
      activeRevisionId: "rev_live",
      rollbackRevisionId: "rev_live",
      recoveryPageEnabled: true,
    });
    const firstTask = await kernel.handleTask({
      company: { companyId: "c181", name: "CompanyCo", primaryJurisdiction: "US" },
      workspace: { workspaceId: "w181", companyId: "c181", name: "Main" },
      actor: { actorId: "a181", workspaceId: "w181", name: "Owner", role: "owner", isOwner: true },
      channelId: activated.channel.channelId,
      input: {
        text: "Summarize the current company app state.",
        dataClassification: "internal",
      },
    });
    const secondTask = await kernel.handleTask({
      company: { companyId: "c181", name: "CompanyCo", primaryJurisdiction: "US" },
      workspace: { workspaceId: "w181", companyId: "c181", name: "Main" },
      actor: { actorId: "a181", workspaceId: "w181", name: "Owner", role: "owner", isOwner: true },
      channelId: activated.channel.channelId,
      input: {
        text: "Tell me the next safe improvement for ChipOS.",
        dataClassification: "internal",
      },
    });

    const bootstrap = kernel.getChatSessionBootstrap({
      companyId: "c181",
      workspaceId: "w181",
    });
    const guidance = kernel.getChatSessionGuidance({
      companyId: "c181",
      workspaceId: "w181",
    });

    assert.equal(bootstrap.ready, true);
    assert.equal(bootstrap.channel?.channelId, activated.channel.channelId);
    assert.equal(bootstrap.project?.projectId, project.projectId);
    assert.equal(bootstrap.operatingMode, "local_fallback");
    assert.equal(bootstrap.engines.some((entry) => entry.kind === "local_small" && entry.status === "connected"), true);
    assert.equal(bootstrap.engines.some((entry) => entry.kind === "local_strong" && entry.status === "installing"), true);
    assert.equal(bootstrap.workerSession ? true : false, true);
    assert.equal(bootstrap.workerSession?.backend, "local_model");
    assert.equal(bootstrap.messages.length, 4);
    assert.equal(bootstrap.hasOlderMessages, false);
    assert.equal(bootstrap.messages[0]?.role, "user");
    assert.equal(bootstrap.messages[1]?.role, "assistant");
    assert.equal(bootstrap.recentTasks.length, 2);
    assert.equal(bootstrap.hasOlderTasks, false);
    assert.equal(bootstrap.recentTasks[0]?.taskId, secondTask.taskId);
    assert.equal(bootstrap.recentTasks[1]?.taskId, firstTask.taskId);
    assert.equal(guidance.warnings.some((entry) => /local fallback/i.test(entry)), true);
    assert.equal(guidance.setup?.status, "failed");
    assert.equal(guidance.suggestedPrompts.some((entry) => entry.includes("Company app")), true);
    assert.equal(guidance.suggestedPrompts.some((entry) => /background setup|buoc background/i.test(entry)), true);
    assert.equal(guidance.nextActions.some((entry) => entry.kind === "review_setup"), false);
    assert.equal(guidance.nextActions.some((entry) => entry.kind === "continue_chat"), true);
    assert.equal(guidance.hasMoreDiscoveredProjects, false);
  } finally {
    if (previousDiscoveryRoots === undefined) delete process.env.CHIPOS_PROJECT_DISCOVERY_ROOTS;
    else process.env.CHIPOS_PROJECT_DISCOVERY_ROOTS = previousDiscoveryRoots;
    fs.rmSync(discoveryRoot, { recursive: true, force: true });
  }
});

test("ChipKernel surfaces frontier next actions in onboarding and guidance", async () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertOwnerProfile({
    companyId: "c181f",
    email: "founder@example.com",
    preferredLanguage: "en",
  });
  kernel.upsertEngineConnection({
    companyId: "c181f",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });
  const project = kernel.createProjectRoot({
    companyId: "c181f",
    workspaceId: "w181f",
    label: "Crawler",
    rootPath: "/srv/crawler",
    source: "server_existing",
    gitInitialized: true,
  });
  const activated = kernel.activateProject({
    companyId: "c181f",
    workspaceId: "w181f",
    projectId: project.projectId,
  });
  const frontier = kernel.createFrontierObjective({
    companyId: "c181f",
    workspaceId: "w181f",
    kind: "crawl",
    title: "SEA chamber crawl",
    objective: "Crawl the chamber directory in bounded shards.",
    shardStrategy: "alphabet_range",
  });
  const planned = kernel.planFrontierShards({
    companyId: "c181f",
    frontierId: frontier.frontierId,
    shards: [
      {
        label: "A-C",
        objective: "Inspect the A-C slice only.",
        coverageKey: "alphabet:A-C",
      },
    ],
  });

  const onboardingBeforeRun = kernel.getOnboardingSnapshot({
    companyId: "c181f",
    workspaceId: "w181f",
  });
  const guidanceBeforeRun = kernel.getChatSessionGuidance({
    companyId: "c181f",
    workspaceId: "w181f",
    channelId: activated.channel.channelId,
  });
  assert.equal(onboardingBeforeRun.nextActions.some((entry) => entry.kind === "run_frontier"), true);
  assert.equal(guidanceBeforeRun.nextActions.some((entry) => entry.kind === "run_frontier"), true);
  assert.equal(
    onboardingBeforeRun.nextActions.some(
      (entry) => entry.kind === "run_frontier" && entry.frontierId === frontier.frontierId
    ),
    true
  );

  await kernel.dispatchNextFrontierExecution({
    companyId: "c181f",
    frontierId: frontier.frontierId,
    channelId: activated.channel.channelId,
  });
  const merged = kernel.mergeCompletedFrontierShard({
    companyId: "c181f",
    frontierId: frontier.frontierId,
    shardId: planned.shards[0]!.shardId,
  });

  const onboardingAfterMerge = kernel.getOnboardingSnapshot({
    companyId: "c181f",
    workspaceId: "w181f",
  });
  const guidanceAfterMerge = kernel.getChatSessionGuidance({
    companyId: "c181f",
    workspaceId: "w181f",
    channelId: activated.channel.channelId,
  });
  assert.equal(
    onboardingAfterMerge.nextActions.some(
      (entry) =>
        entry.kind === "review_frontier" &&
        entry.frontierId === frontier.frontierId &&
        entry.frontierShardId === merged.shard.shardId
    ),
    true
  );
  assert.equal(
    guidanceAfterMerge.nextActions.some(
      (entry) =>
        entry.kind === "review_frontier" &&
        entry.frontierId === frontier.frontierId &&
        entry.frontierShardId === merged.shard.shardId
    ),
    true
  );
});

test("ChipKernel surfaces retry_frontier when a frontier shard has failed", () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertOwnerProfile({
    companyId: "c181fr",
    email: "founder@example.com",
    preferredLanguage: "en",
  });
  kernel.upsertEngineConnection({
    companyId: "c181fr",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });
  const project = kernel.createProjectRoot({
    companyId: "c181fr",
    workspaceId: "w181fr",
    label: "Crawler",
    rootPath: "/srv/crawler-retry",
    source: "server_existing",
    gitInitialized: true,
  });
  const activated = kernel.activateProject({
    companyId: "c181fr",
    workspaceId: "w181fr",
    projectId: project.projectId,
  });
  const frontier = kernel.createFrontierObjective({
    companyId: "c181fr",
    workspaceId: "w181fr",
    kind: "crawl",
    title: "SEA retry crawl",
    objective: "Retry failed bounded shards when needed.",
    shardStrategy: "alphabet_range",
  });
  const planned = kernel.planFrontierShards({
    companyId: "c181fr",
    frontierId: frontier.frontierId,
    shards: [
      {
        label: "G-I",
        objective: "Inspect the G-I slice only.",
        coverageKey: "alphabet:G-I",
      },
    ],
  });

  kernel.recordFrontierShardOutcome({
    companyId: "c181fr",
    frontierId: frontier.frontierId,
    shardId: planned.shards[0]!.shardId,
    status: "failed",
    summary: "Frontier shard G-I failed.",
  });

  const onboarding = kernel.getOnboardingSnapshot({
    companyId: "c181fr",
    workspaceId: "w181fr",
  });
  const guidance = kernel.getChatSessionGuidance({
    companyId: "c181fr",
    workspaceId: "w181fr",
    channelId: activated.channel.channelId,
  });
  assert.equal(
    onboarding.nextActions.some(
      (entry) =>
        entry.kind === "retry_frontier" &&
        entry.frontierId === frontier.frontierId &&
        entry.frontierShardId === planned.shards[0]!.shardId
    ),
    true
  );
  assert.equal(
    guidance.nextActions.some(
      (entry) =>
        entry.kind === "retry_frontier" &&
        entry.frontierId === frontier.frontierId &&
        entry.frontierShardId === planned.shards[0]!.shardId
    ),
    true
  );
});

test("ChipKernel surfaces resume_frontier when bounded frontier work is paused", () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertOwnerProfile({
    companyId: "c181frp",
    email: "founder@example.com",
    preferredLanguage: "en",
  });
  kernel.upsertEngineConnection({
    companyId: "c181frp",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "connected",
  });
  const project = kernel.createProjectRoot({
    companyId: "c181frp",
    workspaceId: "w181frp",
    label: "Crawler",
    rootPath: "/srv/crawler-paused",
    source: "server_existing",
    gitInitialized: true,
  });
  const activated = kernel.activateProject({
    companyId: "c181frp",
    workspaceId: "w181frp",
    projectId: project.projectId,
  });
  const frontier = kernel.createFrontierObjective({
    companyId: "c181frp",
    workspaceId: "w181frp",
    kind: "crawl",
    title: "Paused frontier",
    objective: "Pause bounded frontier work and surface resume guidance.",
    shardStrategy: "manual",
  });
  kernel.planFrontierShards({
    companyId: "c181frp",
    frontierId: frontier.frontierId,
    shards: [
      {
        label: "Seed batch",
        objective: "Inspect the first bounded shard only.",
      },
    ],
  });
  kernel.pauseFrontierObjective({
    companyId: "c181frp",
    frontierId: frontier.frontierId,
  });

  const onboarding = kernel.getOnboardingSnapshot({
    companyId: "c181frp",
    workspaceId: "w181frp",
  });
  const guidance = kernel.getChatSessionGuidance({
    companyId: "c181frp",
    workspaceId: "w181frp",
    channelId: activated.channel.channelId,
  });

  assert.equal(
    onboarding.nextActions.some(
      (entry) => entry.kind === "resume_frontier" && entry.frontierId === frontier.frontierId
    ),
    true
  );
  assert.equal(
    guidance.nextActions.some(
      (entry) => entry.kind === "resume_frontier" && entry.frontierId === frontier.frontierId
    ),
    true
  );
});

test("ChipKernel can open a child workstream channel beneath the General root", async () => {
  const kernel = new ChipKernel({ persist: false });
  const project = kernel.createProjectRoot({
    companyId: "c181w",
    workspaceId: "w181w",
    label: "Company app",
    rootPath: "/srv/company-app",
    source: "server_existing",
    gitInitialized: true,
  });
  const activated = kernel.activateProject({
    companyId: "c181w",
    workspaceId: "w181w",
    projectId: project.projectId,
  });
  const workstream = kernel.createChannel({
    companyId: "c181w",
    workspaceId: "w181w",
    kind: "project",
    name: "Landing page",
    boundProjectId: project.projectId,
    parentChannelId: activated.channel.channelId,
  });

  const bootstrap = kernel.getChatSessionBootstrap({
    companyId: "c181w",
    workspaceId: "w181w",
    channelId: workstream.channelId,
  });

  assert.equal(bootstrap.channel?.channelId, workstream.channelId);
  assert.equal(bootstrap.channel?.parentChannelId, activated.channel.channelId);
  assert.equal(bootstrap.project?.projectId, project.projectId);
  assert.equal(bootstrap.installReadiness.status, "awaiting_owner");
});

test("ChipKernel reopens onboarding in the last activated child workstream for a workspace", () => {
  const kernel = new ChipKernel({ persist: false });
  const project = kernel.createProjectRoot({
    companyId: "c181x",
    workspaceId: "w181x",
    label: "Company app",
    rootPath: "/srv/company-app",
    source: "server_existing",
    gitInitialized: true,
  });
  const activated = kernel.activateProject({
    companyId: "c181x",
    workspaceId: "w181x",
    projectId: project.projectId,
  });
  const workstream = kernel.createChannel({
    companyId: "c181x",
    workspaceId: "w181x",
    kind: "project",
    name: "Landing page",
    boundProjectId: project.projectId,
    parentChannelId: activated.channel.channelId,
  });

  const activatedChannel = kernel.activateChannel({
    companyId: "c181x",
    workspaceId: "w181x",
    channelId: workstream.channelId,
  });
  assert.equal(activatedChannel.channel.channelId, workstream.channelId);
  assert.equal(activatedChannel.project.projectId, project.projectId);

  const onboarding = kernel.getOnboardingSnapshot({
    companyId: "c181x",
    workspaceId: "w181x",
  });

  assert.equal(onboarding.activeChannel?.channelId, workstream.channelId);
  assert.equal(kernel.exportCompanyData("c181x").workspaceChannelPreferences[0]?.lastActiveChannelId, workstream.channelId);
});

test("ChipKernel creates a background setup progress snapshot for post-bootstrap expansion", () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertOwnerProfile({
    companyId: "c181s",
    email: "founder@example.com",
    preferredLanguage: "en",
    password: "founder-secret",
  });

  const setup = kernel.getSetupProgress({
    companyId: "c181s",
    workspaceId: "w181s",
  });

  assert.equal(setup.plan.phase, "background_expansion");
  assert.equal(setup.plan.status, "running");
  assert.equal(setup.founderCanChat, true);
  assert.equal(setup.installReadiness.status, "bootstrap_incomplete");
  assert.equal(setup.installReadiness.ownerClaimed, true);
  assert.equal(setup.installReadiness.handoffReady, false);
  assert.equal(setup.steps.length >= 8, true);
  assert.equal(setup.stageSummary.bootstrapCoreTotal > 0, true);
  assert.equal(setup.stageSummary.selfExpansionTotal > 0, true);
  assert.equal(setup.stageSummary.currentStage, "bootstrap_core");
  assert.equal(
    setup.steps.some((step) => step.kind === "confirm_core_service_health" && step.status === "completed"),
    true
  );
  assert.equal(
    setup.steps.some(
      (step) =>
        step.kind === "confirm_core_service_health" &&
        step.stage === "bootstrap_core"
    ),
    true
  );
  assert.equal(
    setup.steps.some((step) => step.kind === "confirm_owner_session_flow" && step.status === "completed"),
    true
  );
  assert.equal(
    setup.steps.some((step) => step.kind === "confirm_primary_engine_health" && step.status === "pending"),
    true
  );
  assert.equal(
    setup.steps.some(
      (step) =>
        step.kind === "confirm_primary_engine_health" &&
        step.readiness === "blocked" &&
        /Connect the primary engine first/i.test(step.readinessReason || "") &&
        step.recommendedAction?.kind === "connect_engine"
    ),
    true
  );
  assert.equal(setup.installReadiness.primaryEngine.verificationStatus, "missing");
  assert.equal(setup.installReadiness.transition.nextAction?.kind, "connect_engine");
  assert.equal(setup.steps.some((step) => step.actionable), false);
  assert.equal(
    setup.steps.some(
      (step) =>
        step.kind === "prepare_starter_skills" &&
        step.stage === "self_expansion" &&
        step.status === "pending" &&
        step.readiness === "waiting"
    ),
    true
  );
  assert.equal(
    setup.steps.some(
      (step) =>
        step.kind === "run_environment_health_checks" &&
        step.status === "pending" &&
        step.readiness === "waiting"
    ),
    true
  );
  assert.equal(setup.plan.percentComplete > 0, true);
});

test("ChipKernel can update setup steps and advance expansion progress", () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertOwnerProfile({
    companyId: "c181t",
    email: "founder@example.com",
    preferredLanguage: "en",
    password: "founder-secret",
  });

  const first = kernel.getSetupProgress({
    companyId: "c181t",
    workspaceId: "w181t",
  });
  const strongModelStep = first.steps.find((step) => step.kind === "install_local_strong_model");
  assert.ok(strongModelStep);

  const updated = kernel.updateSetupStep({
    companyId: "c181t",
    workspaceId: "w181t",
    setupStepId: strongModelStep.setupStepId,
    status: "completed",
  });

  const completedStep = updated.steps.find((step) => step.setupStepId === strongModelStep.setupStepId);
  assert.equal(completedStep?.status, "completed");
  assert.equal(updated.plan.percentComplete > first.plan.percentComplete, true);
});

test("ChipKernel does not auto-complete local runtime and model setup steps from config alone", () => {
  const previousLocalVendor = process.env.CHIPOS_LOCAL_VENDOR;
  const previousLocalSmall = process.env.CHIPOS_LOCAL_SMALL_MODEL;
  const previousLocalStrong = process.env.CHIPOS_LOCAL_STRONG_MODEL;
  process.env.CHIPOS_LOCAL_VENDOR = "ollama";
  process.env.CHIPOS_LOCAL_SMALL_MODEL = "qwen3:8b";
  process.env.CHIPOS_LOCAL_STRONG_MODEL = "qwen3:32b";

  try {
    const kernel = new ChipKernel({ persist: false });
    kernel.upsertOwnerProfile({
      companyId: "c181v",
      email: "founder@example.com",
      preferredLanguage: "en",
      password: "founder-secret",
    });

    const setup = kernel.getSetupProgress({
      companyId: "c181v",
      workspaceId: "w181v",
    });

    assert.equal(
      setup.steps.some((step) => step.kind === "install_local_runtime" && step.status === "completed"),
      false
    );
    assert.equal(
      setup.steps.some((step) => step.kind === "install_local_small_model" && step.status === "completed"),
      false
    );
    assert.equal(
      setup.steps.some((step) => step.kind === "install_local_strong_model" && step.status === "completed"),
      false
    );
    assert.equal(
      setup.steps.some(
        (step) =>
          step.kind === "run_environment_health_checks" &&
          step.status === "pending" &&
          step.readiness === "waiting"
      ),
      true
    );
  } finally {
    if (previousLocalVendor === undefined) delete process.env.CHIPOS_LOCAL_VENDOR;
    else process.env.CHIPOS_LOCAL_VENDOR = previousLocalVendor;
    if (previousLocalSmall === undefined) delete process.env.CHIPOS_LOCAL_SMALL_MODEL;
    else process.env.CHIPOS_LOCAL_SMALL_MODEL = previousLocalSmall;
    if (previousLocalStrong === undefined) delete process.env.CHIPOS_LOCAL_STRONG_MODEL;
    else process.env.CHIPOS_LOCAL_STRONG_MODEL = previousLocalStrong;
  }
});

test("ChipKernel can safely verify the local strong-model path through built-in bring-up logic", async () => {
  const previousLocalVendor = process.env.CHIPOS_LOCAL_VENDOR;
  const previousLocalSmall = process.env.CHIPOS_LOCAL_SMALL_MODEL;
  const previousLocalStrong = process.env.CHIPOS_LOCAL_STRONG_MODEL;
  const previousLocalProviderReady = process.env.CHIPOS_LOCAL_PROVIDER_READY;
  const previousPath = process.env.PATH;
  const gitOnlyPath = createGitOnlyPath();
  process.env.CHIPOS_LOCAL_VENDOR = "ollama";
  process.env.CHIPOS_LOCAL_SMALL_MODEL = "qwen3:8b";
  process.env.CHIPOS_LOCAL_STRONG_MODEL = "qwen3:30b";
  process.env.CHIPOS_LOCAL_PROVIDER_READY = "1";
  process.env.PATH = gitOnlyPath;

  try {
    const kernel = new ChipKernel({ persist: false });
    kernel.upsertOwnerProfile({
      companyId: "c181vx",
      email: "founder@example.com",
      preferredLanguage: "en",
      password: "founder-secret",
    });
    kernel.upsertEngineConnection({
      companyId: "c181vx",
      installerFlavor: "codex",
      kind: "codex",
      authMode: "account_login",
      status: "connected",
    });
    kernel.upsertEngineConnection({
      companyId: "c181vx",
      installerFlavor: "codex",
      kind: "local_small",
      authMode: "account_login",
      status: "connected",
      accountLabel: "Local fast runtime",
    });
    const project = kernel.createProjectRoot({
      companyId: "c181vx",
      workspaceId: "w181vx",
      label: "Company app",
      rootPath: "/srv/company-app",
      source: "server_existing",
      gitInitialized: true,
    });
    const activated = kernel.activateProject({
      companyId: "c181vx",
      workspaceId: "w181vx",
      projectId: project.projectId,
    });

    const setup = await advanceSetupToStep(kernel, {
      companyId: "c181vx",
      workspaceId: "w181vx",
      channelId: activated.channel.channelId,
      targetKind: "install_local_strong_model",
    });
    assert.equal(setup.nextExecution?.kind, "install_local_strong_model");

    const dispatched = await kernel.dispatchNextSetupExecution({
      companyId: "c181vx",
      workspaceId: "w181vx",
      channelId: activated.channel.channelId,
      automatic: true,
    });

    const completedStep = dispatched.snapshot.steps.find(
      (step) => step.setupStepId === dispatched.execution.setupStepId
    );
    assert.equal(dispatched.execution.kind, "install_local_strong_model");
    assert.equal(dispatched.task, null);
    assert.equal(dispatched.execution.executionMode, "builtin");
    assert.equal(dispatched.execution.requestedAppId, "code");
    assert.equal(completedStep?.status, "pending");
    assert.equal(completedStep?.lastTaskId, undefined);
    assert.equal(completedStep?.lastTaskStatus, undefined);
    assert.match(String(completedStep?.lastTaskSummary || ""), /runtime is not reachable/i);
    assert.equal(completedStep?.artifacts?.localModelProbe?.runtimeReachable, false);
    assert.equal(completedStep?.artifacts?.localModelProbe?.installed, false);
    assert.equal(completedStep?.artifacts?.localModelProbe?.configuredModel, "qwen3:30b");
    const setupMemory = kernel.getMemory("c181vx").nodes;
    assert.equal(
      setupMemory.some(
        (entry) =>
          entry.domain === "workflow" &&
          entry.workspaceId === "w181vx" &&
          entry.relationshipId === dispatched.execution.setupStepId &&
          entry.tags.includes("setup") &&
          entry.tags.includes("checked") &&
          entry.tags.includes("install_local_strong_model") &&
          entry.tags.includes("bringup")
      ),
      true
    );
  } finally {
    if (previousLocalVendor === undefined) delete process.env.CHIPOS_LOCAL_VENDOR;
    else process.env.CHIPOS_LOCAL_VENDOR = previousLocalVendor;
    if (previousLocalSmall === undefined) delete process.env.CHIPOS_LOCAL_SMALL_MODEL;
    else process.env.CHIPOS_LOCAL_SMALL_MODEL = previousLocalSmall;
    if (previousLocalStrong === undefined) delete process.env.CHIPOS_LOCAL_STRONG_MODEL;
    else process.env.CHIPOS_LOCAL_STRONG_MODEL = previousLocalStrong;
    if (previousLocalProviderReady === undefined) delete process.env.CHIPOS_LOCAL_PROVIDER_READY;
    else process.env.CHIPOS_LOCAL_PROVIDER_READY = previousLocalProviderReady;
    if (previousPath === undefined) delete process.env.PATH;
    else process.env.PATH = previousPath;
    fs.rmSync(gitOnlyPath, { recursive: true, force: true });
  }
});

test("ChipKernel dispatches built-in setup steps once the task-backed prerequisites are done", async () => {
  const previousLocalVendor = process.env.CHIPOS_LOCAL_VENDOR;
  const previousLocalSmall = process.env.CHIPOS_LOCAL_SMALL_MODEL;
  const previousLocalStrong = process.env.CHIPOS_LOCAL_STRONG_MODEL;
  const previousLocalProviderReady = process.env.CHIPOS_LOCAL_PROVIDER_READY;
  process.env.CHIPOS_LOCAL_VENDOR = "ollama";
  process.env.CHIPOS_LOCAL_SMALL_MODEL = "qwen3:8b";
  process.env.CHIPOS_LOCAL_STRONG_MODEL = "qwen3:30b";
  process.env.CHIPOS_LOCAL_PROVIDER_READY = "1";

  try {
    const kernel = new ChipKernel({ persist: false });
    kernel.upsertOwnerProfile({
      companyId: "c181builtin",
      email: "founder@example.com",
      preferredLanguage: "en",
      password: "founder-secret",
    });
    kernel.upsertEngineConnection({
      companyId: "c181builtin",
      installerFlavor: "codex",
      kind: "codex",
      authMode: "account_login",
      status: "connected",
    });
    kernel.upsertEngineConnection({
      companyId: "c181builtin",
      installerFlavor: "codex",
      kind: "local_small",
      authMode: "account_login",
      status: "connected",
      accountLabel: "Local fast runtime",
    });
    kernel.upsertEngineConnection({
      companyId: "c181builtin",
      installerFlavor: "codex",
      kind: "local_strong",
      authMode: "account_login",
      status: "connected",
      accountLabel: "Local strong runtime",
    });
    const project = kernel.createProjectRoot({
      companyId: "c181builtin",
      workspaceId: "w181builtin",
      label: "Company app",
      rootPath: "/srv/company-app",
      source: "server_existing",
      gitInitialized: true,
    });
    const activated = kernel.activateProject({
      companyId: "c181builtin",
      workspaceId: "w181builtin",
      projectId: project.projectId,
    });

    const setup = kernel.getSetupProgress({
      companyId: "c181builtin",
      workspaceId: "w181builtin",
    });
    assert.equal(setup.installReadiness.status, "local_runtime_complete");
    assert.equal(setup.installReadiness.milestones.engineConnected.state, "completed");
    assert.equal(setup.installReadiness.milestones.localRuntimeComplete.state, "completed");
    assert.equal(setup.installReadiness.transition.nextAction?.kind, "review_setup");
    assert.equal(setup.nextExecution?.kind, "scan_safe_project_roots");
    assert.equal(setup.nextExecution?.executionMode, "builtin");

    const dispatched = await kernel.dispatchNextSetupExecution({
      companyId: "c181builtin",
      workspaceId: "w181builtin",
      channelId: activated.channel.channelId,
      automatic: true,
    });

    const completedStep = dispatched.snapshot.steps.find(
      (step) => step.setupStepId === dispatched.execution.setupStepId
    );
    assert.equal(dispatched.execution.executionMode, "builtin");
    assert.equal(dispatched.task, null);
    assert.equal(completedStep?.status, "completed");
    assert.equal(completedStep?.lastTaskId, undefined);
    assert.equal(completedStep?.lastTaskStatus, undefined);
    assert.match(String(completedStep?.lastTaskSummary || ""), /Scanned the safe project roots/);
    assert.ok(completedStep?.artifacts?.discoveredProjects);
    assert.equal(Array.isArray(completedStep?.artifacts?.discoveredProjects), true);
    assert.equal(dispatched.snapshot.nextExecution?.kind, "prepare_starter_skills");
    const setupMemory = kernel.getMemory("c181builtin").nodes;
    assert.equal(
      setupMemory.some(
        (entry) =>
          entry.domain === "workflow" &&
          entry.workspaceId === "w181builtin" &&
          entry.relationshipId === dispatched.execution.setupStepId &&
          entry.tags.includes("setup") &&
          entry.tags.includes("completed")
      ),
      true
    );
  } finally {
    if (previousLocalVendor === undefined) delete process.env.CHIPOS_LOCAL_VENDOR;
    else process.env.CHIPOS_LOCAL_VENDOR = previousLocalVendor;
    if (previousLocalSmall === undefined) delete process.env.CHIPOS_LOCAL_SMALL_MODEL;
    else process.env.CHIPOS_LOCAL_SMALL_MODEL = previousLocalSmall;
    if (previousLocalStrong === undefined) delete process.env.CHIPOS_LOCAL_STRONG_MODEL;
    else process.env.CHIPOS_LOCAL_STRONG_MODEL = previousLocalStrong;
    if (previousLocalProviderReady === undefined) delete process.env.CHIPOS_LOCAL_PROVIDER_READY;
    else process.env.CHIPOS_LOCAL_PROVIDER_READY = previousLocalProviderReady;
  }
});

test("ChipKernel reuses setup artifacts in onboarding and guidance after built-in setup steps complete", async () => {
  const previousLocalVendor = process.env.CHIPOS_LOCAL_VENDOR;
  const previousLocalSmall = process.env.CHIPOS_LOCAL_SMALL_MODEL;
  const previousLocalStrong = process.env.CHIPOS_LOCAL_STRONG_MODEL;
  const previousLocalProviderReady = process.env.CHIPOS_LOCAL_PROVIDER_READY;
  const previousDiscoveryRoots = process.env.CHIPOS_PROJECT_DISCOVERY_ROOTS;
  const previousPath = process.env.PATH;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "chipos-setup-artifacts-"));
  const discoveredRoot = path.join(root, "artifact-app");
  fs.mkdirSync(discoveredRoot, { recursive: true });
  fs.writeFileSync(path.join(discoveredRoot, "package.json"), JSON.stringify({ name: "artifact-app" }));
  process.env.CHIPOS_LOCAL_VENDOR = "ollama";
  process.env.CHIPOS_LOCAL_SMALL_MODEL = "qwen3:8b";
  process.env.CHIPOS_LOCAL_STRONG_MODEL = "qwen3:30b";
  process.env.CHIPOS_LOCAL_PROVIDER_READY = "1";
  process.env.CHIPOS_PROJECT_DISCOVERY_ROOTS = root;

  try {
    const kernel = new ChipKernel({ persist: false });
    kernel.upsertOwnerProfile({
      companyId: "c181artifact",
      email: "founder@example.com",
      preferredLanguage: "en",
      password: "founder-secret",
    });
    kernel.upsertEngineConnection({
      companyId: "c181artifact",
      installerFlavor: "codex",
      kind: "codex",
      authMode: "account_login",
      status: "connected",
    });
    kernel.upsertEngineConnection({
      companyId: "c181artifact",
      installerFlavor: "codex",
      kind: "local_small",
      authMode: "account_login",
      status: "connected",
      accountLabel: "Local fast runtime",
    });
    kernel.upsertEngineConnection({
      companyId: "c181artifact",
      installerFlavor: "codex",
      kind: "local_strong",
      authMode: "account_login",
      status: "connected",
      accountLabel: "Local strong runtime",
    });
    const project = kernel.createProjectRoot({
      companyId: "c181artifact",
      workspaceId: "w181artifact",
      label: "Company app",
      rootPath: "/srv/company-app",
      source: "server_existing",
      gitInitialized: true,
    });
    const activated = kernel.activateProject({
      companyId: "c181artifact",
      workspaceId: "w181artifact",
      projectId: project.projectId,
    });

    const firstBuiltIn = await kernel.dispatchNextSetupExecution({
      companyId: "c181artifact",
      workspaceId: "w181artifact",
      channelId: activated.channel.channelId,
      automatic: true,
    });
    assert.equal(firstBuiltIn.execution.kind, "scan_safe_project_roots");

    const secondBuiltIn = await kernel.dispatchNextSetupExecution({
      companyId: "c181artifact",
      workspaceId: "w181artifact",
      channelId: activated.channel.channelId,
      automatic: true,
    });
    assert.equal(secondBuiltIn.execution.kind, "prepare_starter_skills");

    delete process.env.CHIPOS_LOCAL_VENDOR;
    delete process.env.CHIPOS_LOCAL_SMALL_MODEL;
    delete process.env.CHIPOS_LOCAL_STRONG_MODEL;
    delete process.env.CHIPOS_PROJECT_DISCOVERY_ROOTS;
    process.env.PATH = "";

    const thirdBuiltIn = await kernel.dispatchNextSetupExecution({
      companyId: "c181artifact",
      workspaceId: "w181artifact",
      channelId: activated.channel.channelId,
      automatic: true,
    });
    assert.equal(thirdBuiltIn.execution.kind, "run_environment_health_checks");

    const onboarding = kernel.getOnboardingSnapshot({
      companyId: "c181artifact",
      workspaceId: "w181artifact",
    });
    assert.equal(onboarding.discoveredProjects.some((entry) => entry.rootPath === discoveredRoot), true);
    assert.equal(onboarding.nextActions.some((entry) => entry.kind === "review_starter_skills"), true);

    const guidance = kernel.getChatSessionGuidance({
      companyId: "c181artifact",
      workspaceId: "w181artifact",
      channelId: activated.channel.channelId,
    });
    assert.equal(guidance.warnings.some((entry) => /local runtime is not ready yet/i.test(entry)), false);
    assert.equal(
      guidance.suggestedPrompts.some((entry) => /starter skills chipos has already prepared/i.test(entry)),
      true
    );

    const preparedSkills =
      kernel.getSetupProgress({
      companyId: "c181artifact",
      workspaceId: "w181artifact",
      }).steps.find((step) => step.kind === "prepare_starter_skills")?.artifacts?.starterSkills || [];
    const preparedSkill = preparedSkills[0];
    assert.equal(preparedSkill ? true : false, true);

    const firstInstall = kernel.installSkillPackage({
      companyId: "c181artifact",
      packageId: preparedSkill?.packageId || "website_copy",
      source: "official",
      status: "installing",
    });
    const secondInstall = kernel.installSkillPackage({
      companyId: "c181artifact",
      packageId: preparedSkill?.packageId || "website_copy",
      source: "official",
      status: "installing",
    });
    assert.equal(firstInstall.installationId, secondInstall.installationId);
    for (const skill of preparedSkills.slice(1)) {
      kernel.installSkillPackage({
        companyId: "c181artifact",
        packageId: skill.packageId,
        source: "official",
        status: "installing",
      });
    }

    const onboardingAfterInstall = kernel.getOnboardingSnapshot({
      companyId: "c181artifact",
      workspaceId: "w181artifact",
    });
    assert.equal(onboardingAfterInstall.nextActions.some((entry) => entry.kind === "review_starter_skills"), false);

    const guidanceAfterInstall = kernel.getChatSessionGuidance({
      companyId: "c181artifact",
      workspaceId: "w181artifact",
      channelId: activated.channel.channelId,
    });
    assert.equal(
      guidanceAfterInstall.suggestedPrompts.some((entry) => /starter skills chipos has already prepared/i.test(entry)),
      false
    );

    kernel.updateSkillInstallation({
      companyId: "c181artifact",
      installationId: firstInstall.installationId,
      status: "failed",
      failureReason: "Install runner hit a temporary package error.",
    });

    const onboardingAfterFailedInstall = kernel.getOnboardingSnapshot({
      companyId: "c181artifact",
      workspaceId: "w181artifact",
    });
    assert.equal(onboardingAfterFailedInstall.nextActions.some((entry) => entry.kind === "retry_starter_skill"), true);
    assert.equal(
      onboardingAfterFailedInstall.nextActions.some(
        (entry) => entry.kind === "retry_starter_skill" && entry.packageId === preparedSkill?.packageId
      ),
      true
    );

    const guidanceAfterFailedInstall = kernel.getChatSessionGuidance({
      companyId: "c181artifact",
      workspaceId: "w181artifact",
      channelId: activated.channel.channelId,
    });
    assert.equal(
      guidanceAfterFailedInstall.warnings.some((entry) => /starter skill install failed/i.test(entry)),
      true
    );
    assert.equal(
      guidanceAfterFailedInstall.suggestedPrompts.some((entry) => /starter skill install failed/i.test(entry)),
      true
    );
  } finally {
    if (previousLocalVendor === undefined) delete process.env.CHIPOS_LOCAL_VENDOR;
    else process.env.CHIPOS_LOCAL_VENDOR = previousLocalVendor;
    if (previousLocalSmall === undefined) delete process.env.CHIPOS_LOCAL_SMALL_MODEL;
    else process.env.CHIPOS_LOCAL_SMALL_MODEL = previousLocalSmall;
    if (previousLocalStrong === undefined) delete process.env.CHIPOS_LOCAL_STRONG_MODEL;
    else process.env.CHIPOS_LOCAL_STRONG_MODEL = previousLocalStrong;
    if (previousLocalProviderReady === undefined) delete process.env.CHIPOS_LOCAL_PROVIDER_READY;
    else process.env.CHIPOS_LOCAL_PROVIDER_READY = previousLocalProviderReady;
    if (previousDiscoveryRoots === undefined) delete process.env.CHIPOS_PROJECT_DISCOVERY_ROOTS;
    else process.env.CHIPOS_PROJECT_DISCOVERY_ROOTS = previousDiscoveryRoots;
    if (previousPath === undefined) delete process.env.PATH;
    else process.env.PATH = previousPath;
  }
});

test("ChipKernel does not offer duplicate setup dispatch while a step is already running", () => {
  const previousLocalVendor = process.env.CHIPOS_LOCAL_VENDOR;
  const previousLocalSmall = process.env.CHIPOS_LOCAL_SMALL_MODEL;
  delete process.env.CHIPOS_LOCAL_STRONG_MODEL;
  process.env.CHIPOS_LOCAL_VENDOR = "ollama";
  process.env.CHIPOS_LOCAL_SMALL_MODEL = "qwen3:8b";

  try {
    const kernel = new ChipKernel({ persist: false });
    kernel.upsertOwnerProfile({
      companyId: "c181vdup",
      email: "founder@example.com",
      preferredLanguage: "en",
      password: "founder-secret",
    });
    kernel.upsertEngineConnection({
      companyId: "c181vdup",
      installerFlavor: "codex",
      kind: "codex",
      authMode: "account_login",
      status: "connected",
    });
    const project = kernel.createProjectRoot({
      companyId: "c181vdup",
      workspaceId: "w181vdup",
      label: "Company app",
      rootPath: "/srv/company-app",
      source: "server_existing",
      gitInitialized: true,
    });
    kernel.activateProject({
      companyId: "c181vdup",
      workspaceId: "w181vdup",
      projectId: project.projectId,
    });

    const first = kernel.getSetupProgress({
      companyId: "c181vdup",
      workspaceId: "w181vdup",
    });
    const runningStep = first.steps.find((step) => step.setupStepId === first.nextExecution?.setupStepId);
    assert.ok(runningStep);

    (kernel as any).instance.upsertSetupStep({
      ...runningStep,
      status: "running",
    });

    const refreshed = kernel.getSetupProgress({
      companyId: "c181vdup",
      workspaceId: "w181vdup",
    });

    const updatedRunningStep = refreshed.steps.find((step) => step.setupStepId === runningStep.setupStepId);
    assert.equal(updatedRunningStep?.status, "running");
    assert.equal(updatedRunningStep?.actionable, false);
    assert.equal(refreshed.nextExecution, null);
  } finally {
    if (previousLocalVendor === undefined) delete process.env.CHIPOS_LOCAL_VENDOR;
    else process.env.CHIPOS_LOCAL_VENDOR = previousLocalVendor;
    if (previousLocalSmall === undefined) delete process.env.CHIPOS_LOCAL_SMALL_MODEL;
    else process.env.CHIPOS_LOCAL_SMALL_MODEL = previousLocalSmall;
  }
});

test("ChipKernel marks approval-waiting setup tasks as the blocking reason", async () => {
  const previousLocalVendor = process.env.CHIPOS_LOCAL_VENDOR;
  const previousLocalSmall = process.env.CHIPOS_LOCAL_SMALL_MODEL;
  const previousLocalStrong = process.env.CHIPOS_LOCAL_STRONG_MODEL;
  const previousLocalProviderReady = process.env.CHIPOS_LOCAL_PROVIDER_READY;
  process.env.CHIPOS_LOCAL_VENDOR = "ollama";
  process.env.CHIPOS_LOCAL_SMALL_MODEL = "qwen3:8b";
  process.env.CHIPOS_LOCAL_PROVIDER_READY = "1";
  delete process.env.CHIPOS_LOCAL_STRONG_MODEL;

  try {
    const kernel = new ChipKernel({ persist: false });
    kernel.upsertOwnerProfile({
      companyId: "c181vy",
      email: "founder@example.com",
      preferredLanguage: "en",
      password: "founder-secret",
    });
    kernel.upsertEngineConnection({
      companyId: "c181vy",
      installerFlavor: "codex",
      kind: "codex",
      authMode: "account_login",
      status: "connected",
    });
    kernel.upsertEngineConnection({
      companyId: "c181vy",
      installerFlavor: "codex",
      kind: "local_small",
      authMode: "account_login",
      status: "connected",
      accountLabel: "Local fast runtime",
    });
    const project = kernel.createProjectRoot({
      companyId: "c181vy",
      workspaceId: "w181vy",
      label: "Company app",
      rootPath: "/srv/company-app",
      source: "server_existing",
      gitInitialized: true,
    });
    const activated = kernel.activateProject({
      companyId: "c181vy",
      workspaceId: "w181vy",
      projectId: project.projectId,
    });

    const setup = kernel.getSetupProgress({
      companyId: "c181vy",
      workspaceId: "w181vy",
    });
    assert.equal(setup.nextExecution?.kind, "install_local_strong_model");

    const blockingTask = await kernel.handleTask({
      company: { companyId: "c181vy", name: "c181vy" },
      workspace: { workspaceId: "w181vy", companyId: "c181vy", name: "w181vy" },
      actor: { actorId: "reviewer_1", workspaceId: "w181vy", name: "Reviewer", role: "operator", isOwner: false },
      channelId: activated.channel.channelId,
      projectId: project.projectId,
      input: {
        text: "Send this email to all customers and publish the update.",
        dataClassification: "confidential",
      },
    });

    assert.equal(blockingTask.status, "awaiting_approval");
    const targetStep = setup.steps.find((step) => step.setupStepId === setup.nextExecution?.setupStepId);
    assert.ok(targetStep);
    (kernel as any).instance.upsertSetupStep({
      ...targetStep,
      status: "pending",
      lastTaskId: blockingTask.taskId,
      lastTaskStatus: blockingTask.status,
      lastTaskSummary: blockingTask.result?.summary,
    });

    const refreshed = kernel.getSetupProgress({
      companyId: "c181vy",
      workspaceId: "w181vy",
    });

    const waitingStep = refreshed.steps.find(
      (step) => step.setupStepId === setup.nextExecution?.setupStepId
    );
    assert.equal(waitingStep?.status, "pending");
    assert.equal(waitingStep?.readiness, "blocked");
    assert.equal(waitingStep?.lastTaskStatus, "awaiting_approval");
    assert.equal(waitingStep?.lastTaskRelation, "blocking");
    assert.equal(waitingStep?.recommendedAction?.kind, "inspect_task");
    assert.equal(waitingStep?.recommendedAction?.taskId, blockingTask.taskId);
    assert.equal(refreshed.glyphState.consent.state, "pending");
    assert.equal(refreshed.glyphState.movement.state, "blocked");
    assert.equal(refreshed.glyphState.becoming.stage, "lawful_choice");
    assert.equal(refreshed.glyphState.laws.noMovementWithoutConsent, true);

    (kernel as any).tasks.set(blockingTask.taskId, {
      ...blockingTask,
      status: "completed",
      updatedAt: "2026-04-02T00:00:00.000Z",
      result: blockingTask.result
        ? {
            ...blockingTask.result,
            success: true,
            summary: "Owner review cleared and the setup task can continue.",
          }
        : undefined,
    });

    const cleared = kernel.getSetupProgress({
      companyId: "c181vy",
      workspaceId: "w181vy",
    });
    const clearedStep = cleared.steps.find((step) => step.setupStepId === setup.nextExecution?.setupStepId);
    assert.equal(clearedStep?.status, "completed");
    assert.equal(clearedStep?.lastTaskStatus, "completed");
    assert.equal(clearedStep?.lastTaskRelation, "history");
    assert.equal(clearedStep?.recommendedAction, undefined);
  } finally {
    if (previousLocalVendor === undefined) delete process.env.CHIPOS_LOCAL_VENDOR;
    else process.env.CHIPOS_LOCAL_VENDOR = previousLocalVendor;
    if (previousLocalSmall === undefined) delete process.env.CHIPOS_LOCAL_SMALL_MODEL;
    else process.env.CHIPOS_LOCAL_SMALL_MODEL = previousLocalSmall;
    if (previousLocalStrong === undefined) delete process.env.CHIPOS_LOCAL_STRONG_MODEL;
    else process.env.CHIPOS_LOCAL_STRONG_MODEL = previousLocalStrong;
    if (previousLocalProviderReady === undefined) delete process.env.CHIPOS_LOCAL_PROVIDER_READY;
    else process.env.CHIPOS_LOCAL_PROVIDER_READY = previousLocalProviderReady;
  }
});

test("ChipKernel can pause setup and surface resume guidance", () => {
  const previousLocalVendor = process.env.CHIPOS_LOCAL_VENDOR;
  const previousLocalSmall = process.env.CHIPOS_LOCAL_SMALL_MODEL;
  const previousLocalProviderReady = process.env.CHIPOS_LOCAL_PROVIDER_READY;
  delete process.env.CHIPOS_LOCAL_STRONG_MODEL;
  process.env.CHIPOS_LOCAL_VENDOR = "ollama";
  process.env.CHIPOS_LOCAL_SMALL_MODEL = "qwen3:8b";
  process.env.CHIPOS_LOCAL_PROVIDER_READY = "1";

  try {
    const kernel = new ChipKernel({ persist: false });
    kernel.upsertOwnerProfile({
      companyId: "c181vp",
      email: "founder@example.com",
      preferredLanguage: "en",
      password: "founder-secret",
    });
    kernel.upsertEngineConnection({
      companyId: "c181vp",
      installerFlavor: "codex",
      kind: "codex",
      authMode: "account_login",
      status: "connected",
    });
    kernel.upsertEngineConnection({
      companyId: "c181vp",
      installerFlavor: "codex",
      kind: "local_small",
      authMode: "account_login",
      status: "connected",
      accountLabel: "Local fast runtime",
    });
    const project = kernel.createProjectRoot({
      companyId: "c181vp",
      workspaceId: "w181vp",
      label: "Company app",
      rootPath: "/srv/company-app",
      source: "server_existing",
      gitInitialized: true,
    });
    kernel.activateProject({
      companyId: "c181vp",
      workspaceId: "w181vp",
      projectId: project.projectId,
    });

    const paused = kernel.pauseSetup({
      companyId: "c181vp",
      workspaceId: "w181vp",
    });
    assert.equal(paused.plan.status, "paused");
    assert.equal(paused.nextExecution?.kind, "install_local_strong_model");
    assert.equal(paused.glyphState.movement.state, "paused");
    assert.equal(paused.glyphState.becoming.stage, "approximation");
    assert.equal(paused.glyphState.protectedBase.state, "active");
    assert.equal(paused.glyphState.companyLayer.state, "expanding");
    const setupMemory = kernel.pageMemory({
      companyId: "c181vp",
      workspaceId: "w181vp",
      relationshipId: paused.currentStep?.setupStepId,
      tags: ["setup"],
    });
    assert.equal(setupMemory.nodes[0]?.glyphs.some((entry) => entry.glyphId === "residue"), true);
    assert.equal(setupMemory.nodes[0]?.glyphs.some((entry) => entry.glyphId === "return"), true);
    assert.equal(setupMemory.nodes[0]?.glyphs.some((entry) => entry.glyphId === "movement"), true);

    const guidance = kernel.getChatSessionGuidance({
      companyId: "c181vp",
      workspaceId: "w181vp",
    });
    assert.equal(guidance.setup?.status, "paused");
    assert.equal(guidance.message.includes("Protected base is active."), true);
    assert.equal(guidance.message.includes("Company layer is expanding."), true);
    assert.equal(guidance.nextActions.some((entry) => entry.kind === "resume_setup"), true);
    assert.equal(guidance.warnings.some((entry) => /background setup is paused/i.test(entry)), true);
  } finally {
    if (previousLocalVendor === undefined) delete process.env.CHIPOS_LOCAL_VENDOR;
    else process.env.CHIPOS_LOCAL_VENDOR = previousLocalVendor;
    if (previousLocalSmall === undefined) delete process.env.CHIPOS_LOCAL_SMALL_MODEL;
    else process.env.CHIPOS_LOCAL_SMALL_MODEL = previousLocalSmall;
    if (previousLocalProviderReady === undefined) delete process.env.CHIPOS_LOCAL_PROVIDER_READY;
    else process.env.CHIPOS_LOCAL_PROVIDER_READY = previousLocalProviderReady;
  }
});

test("ChipKernel records recovery-required notes as returned memory with an explicit consent boundary", () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertRecoveryState({
    companyId: "c181recover",
    status: "recovery_required",
    recoveryPageEnabled: true,
  });

  const recoveryMemory = kernel.pageMemory({
    companyId: "c181recover",
    tags: ["recovery"],
  });

  assert.equal(recoveryMemory.nodes[0]?.title, "Recovery required");
  assert.equal(recoveryMemory.nodes[0]?.glyphs.some((entry) => entry.glyphId === "residue"), true);
  assert.equal(recoveryMemory.nodes[0]?.glyphs.some((entry) => entry.glyphId === "return"), true);
  assert.equal(recoveryMemory.nodes[0]?.glyphs.some((entry) => entry.glyphId === "consent"), true);
});

test("ChipKernel can resume failed background setup steps", () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertOwnerProfile({
    companyId: "c181u",
    email: "founder@example.com",
    preferredLanguage: "en",
    password: "founder-secret",
  });

  const first = kernel.getSetupProgress({
    companyId: "c181u",
    workspaceId: "w181u",
  });
  const strongModelStep = first.steps.find((step) => step.kind === "install_local_strong_model");
  assert.ok(strongModelStep);

  const failed = kernel.updateSetupStep({
    companyId: "c181u",
    workspaceId: "w181u",
    setupStepId: strongModelStep.setupStepId,
    status: "failed",
    errorSummary: "Runtime package download failed.",
  });
  assert.equal(failed.plan.status, "failed");
  assert.equal(failed.plan.lastErrorSummary, "Runtime package download failed.");

  const resumed = kernel.resumeSetup({
    companyId: "c181u",
    workspaceId: "w181u",
  });
  const resumedStep = resumed.steps.find((step) => step.setupStepId === strongModelStep.setupStepId);
  assert.equal(resumed.plan.status, "running");
  assert.equal(resumed.plan.lastErrorSummary, undefined);
  assert.equal(resumedStep?.status, "pending");
  assert.equal(resumedStep?.retryCount, 1);
  const history = kernel.pageMemory({
    companyId: "c181u",
    relationshipId: strongModelStep.setupStepId,
    tags: ["setup", "install_local_strong_model"],
    limit: 10,
  });
  assert.equal(
    history.nodes.some(
      (entry) =>
        entry.title === "Background setup resumed" &&
        entry.tags.includes("resumed") &&
        entry.tags.includes("recovery")
    ),
    true
  );
});

test("ChipKernel does not mark readiness as handoff-ready when the session project is only a fallback", () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertOwnerProfile({
    companyId: "c181r",
    email: "founder@example.com",
    preferredLanguage: "en",
    password: "founder-secret",
  });
  const project = kernel.createProjectRoot({
    companyId: "c181r",
    workspaceId: "w181r",
    label: "Loose project",
    rootPath: "/srv/loose-project",
    source: "server_existing",
    gitInitialized: true,
  });

  const bootstrap = kernel.getChatSessionBootstrap({
    companyId: "c181r",
    workspaceId: "w181r",
  });

  assert.equal(bootstrap.project?.projectId, project.projectId);
  assert.equal(bootstrap.channel, null);
  assert.equal(bootstrap.installReadiness.status, "bootstrap_incomplete");
  assert.equal(bootstrap.installReadiness.handoffReady, false);
  assert.equal(bootstrap.ready, false);
});

test("ChipKernel localizes readiness summaries through setup and onboarding", () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertOwnerProfile({
    companyId: "c181de",
    email: "gruender@example.com",
    preferredLanguage: "de",
    password: "gruender-secret",
  });
  const project = kernel.createProjectRoot({
    companyId: "c181de",
    workspaceId: "w181de",
    label: "Firmen-App",
    rootPath: "/srv/firmen-app",
    source: "server_existing",
    gitInitialized: true,
  });
  kernel.activateProject({
    companyId: "c181de",
    workspaceId: "w181de",
    projectId: project.projectId,
  });

  const setup = kernel.getSetupProgress({
    companyId: "c181de",
    workspaceId: "w181de",
  });
  const onboarding = kernel.getOnboardingSnapshot({
    companyId: "c181de",
    workspaceId: "w181de",
  });

  assert.match(setup.installReadiness.title, /Fallback nutzbar|Bootstrap unvollstaendig|Owner-Handoff ausstehend/);
  assert.match(setup.installReadiness.summary, /Founder-Workspace|Fallback|primaere Engine|Hintergrund-Setup/);
  assert.equal(/founder workspace|background setup|primary engine/i.test(setup.installReadiness.summary), false);
  assert.equal(onboarding.setup?.installReadiness.summary, setup.installReadiness.summary);
  assert.match(onboarding.message, /Founder-Workspace|Hintergrund-Setup/);
});

test("ChipKernel tags retried local setup execution as recovery in workflow memory", async () => {
  const previousLocalVendor = process.env.CHIPOS_LOCAL_VENDOR;
  const previousLocalSmall = process.env.CHIPOS_LOCAL_SMALL_MODEL;
  const previousLocalStrong = process.env.CHIPOS_LOCAL_STRONG_MODEL;
  const previousPath = process.env.PATH;
  const gitOnlyPath = createGitOnlyPath();
  process.env.CHIPOS_LOCAL_VENDOR = "ollama";
  process.env.CHIPOS_LOCAL_SMALL_MODEL = "qwen3:8b";
  process.env.CHIPOS_LOCAL_STRONG_MODEL = "qwen3:30b";
  process.env.PATH = gitOnlyPath;

  try {
    const kernel = new ChipKernel({ persist: false });
    kernel.upsertOwnerProfile({
      companyId: "c181recover",
      email: "founder@example.com",
      preferredLanguage: "en",
      password: "founder-secret",
    });
    kernel.upsertEngineConnection({
      companyId: "c181recover",
      installerFlavor: "codex",
      kind: "codex",
      authMode: "account_login",
      status: "connected",
    });
    const project = kernel.createProjectRoot({
      companyId: "c181recover",
      workspaceId: "w181recover",
      label: "Company app",
      rootPath: "/srv/company-app",
      source: "server_existing",
      gitInitialized: true,
    });
    const activated = kernel.activateProject({
      companyId: "c181recover",
      workspaceId: "w181recover",
      projectId: project.projectId,
    });

    const initial = await advanceSetupToStep(kernel, {
      companyId: "c181recover",
      workspaceId: "w181recover",
      channelId: activated.channel.channelId,
      targetKind: "install_local_runtime",
    });
    const runtimeStep = initial.steps.find((step) => step.kind === "install_local_runtime");
    assert.ok(runtimeStep);

    kernel.updateSetupStep({
      companyId: "c181recover",
      workspaceId: "w181recover",
      setupStepId: runtimeStep.setupStepId,
      status: "failed",
      errorSummary: "Runtime mirror timed out while checking the local runtime.",
    });
    const cycle = await kernel.runAutomaticSetupCycle();
    assert.equal(cycle.entries.some((entry) => entry.status === "retried"), true);
    assert.equal(cycle.entries.some((entry) => entry.status === "dispatched"), true);

    const history = kernel.pageMemory({
      companyId: "c181recover",
      relationshipId: runtimeStep.setupStepId,
      tags: ["setup", "install_local_runtime"],
      limit: 10,
    });
    assert.equal(
      history.nodes.some(
        (entry) =>
          entry.relationshipId === runtimeStep.setupStepId &&
          entry.tags.includes("checked") &&
          entry.tags.includes("recovery")
      ),
      true
    );
  } finally {
    if (previousLocalVendor === undefined) delete process.env.CHIPOS_LOCAL_VENDOR;
    else process.env.CHIPOS_LOCAL_VENDOR = previousLocalVendor;
    if (previousLocalSmall === undefined) delete process.env.CHIPOS_LOCAL_SMALL_MODEL;
    else process.env.CHIPOS_LOCAL_SMALL_MODEL = previousLocalSmall;
    if (previousLocalStrong === undefined) delete process.env.CHIPOS_LOCAL_STRONG_MODEL;
    else process.env.CHIPOS_LOCAL_STRONG_MODEL = previousLocalStrong;
    if (previousPath === undefined) delete process.env.PATH;
    else process.env.PATH = previousPath;
    fs.rmSync(gitOnlyPath, { recursive: true, force: true });
  }
});

test("ChipKernel can automatically retry a transient setup failure within the retry budget", async () => {
  const previousLocalVendor = process.env.CHIPOS_LOCAL_VENDOR;
  const previousLocalSmall = process.env.CHIPOS_LOCAL_SMALL_MODEL;
  const previousLocalStrong = process.env.CHIPOS_LOCAL_STRONG_MODEL;
  const previousPath = process.env.PATH;
  const gitOnlyPath = createGitOnlyPath();
  process.env.CHIPOS_LOCAL_VENDOR = "ollama";
  process.env.CHIPOS_LOCAL_SMALL_MODEL = "qwen3:8b";
  process.env.CHIPOS_LOCAL_STRONG_MODEL = "qwen3:30b";
  process.env.PATH = gitOnlyPath;

  try {
    const kernel = new ChipKernel({ persist: false, automaticSetupRetryLimit: 2 });
    kernel.upsertOwnerProfile({
      companyId: "c181retry",
      email: "founder@example.com",
      preferredLanguage: "en",
      password: "founder-secret",
    });
    kernel.upsertEngineConnection({
      companyId: "c181retry",
      installerFlavor: "codex",
      kind: "codex",
      authMode: "account_login",
      status: "connected",
    });
    const project = kernel.createProjectRoot({
      companyId: "c181retry",
      workspaceId: "w181retry",
      label: "Company app",
      rootPath: "/srv/company-app",
      source: "server_existing",
      gitInitialized: true,
    });
    const activated = kernel.activateProject({
      companyId: "c181retry",
      workspaceId: "w181retry",
      projectId: project.projectId,
    });

    const first = await advanceSetupToStep(kernel, {
      companyId: "c181retry",
      workspaceId: "w181retry",
      channelId: activated.channel.channelId,
      targetKind: "install_local_runtime",
    });
    const targetStep = first.steps.find((step) => step.kind === "install_local_runtime");
    assert.ok(targetStep);

    kernel.updateSetupStep({
      companyId: "c181retry",
      workspaceId: "w181retry",
      setupStepId: targetStep.setupStepId,
      status: "failed",
      errorSummary: "Runtime mirror timed out while checking the local runtime.",
    });

    const failedSnapshot = kernel.getSetupProgress({
      companyId: "c181retry",
      workspaceId: "w181retry",
    });
    const failedStep = failedSnapshot.steps.find((step) => step.setupStepId === targetStep.setupStepId);
    assert.equal(failedSnapshot.plan.status, "failed");
    assert.equal(failedStep?.autoRetryEligible, true);
    assert.equal(failedStep?.autoRetryRemaining, 2);
    assert.equal(failedStep?.needsFounderAttention, false);

    const cycle = await kernel.runAutomaticSetupCycle();
    assert.equal(cycle.dispatchedCount, 1);
    assert.equal(cycle.entries.some((entry) => entry.status === "retried"), true);
    assert.equal(cycle.entries.some((entry) => entry.status === "dispatched"), true);

    const settled = kernel.getSetupProgress({
      companyId: "c181retry",
      workspaceId: "w181retry",
    });
    const settledStep = settled.steps.find((step) => step.setupStepId === targetStep.setupStepId);
    assert.equal(settledStep?.status, "pending");
    assert.equal(settledStep?.retryCount, 1);
    assert.equal(settledStep?.lastTaskStatus, undefined);
    assert.equal(settledStep?.autoRetryEligible, false);
    assert.equal(settledStep?.autoRetryRemaining, 0);
    assert.equal(settledStep?.needsFounderAttention, false);
    assert.match(String(settledStep?.lastTaskSummary || ""), /did not auto-install/i);
  } finally {
    if (previousLocalVendor === undefined) delete process.env.CHIPOS_LOCAL_VENDOR;
    else process.env.CHIPOS_LOCAL_VENDOR = previousLocalVendor;
    if (previousLocalSmall === undefined) delete process.env.CHIPOS_LOCAL_SMALL_MODEL;
    else process.env.CHIPOS_LOCAL_SMALL_MODEL = previousLocalSmall;
    if (previousLocalStrong === undefined) delete process.env.CHIPOS_LOCAL_STRONG_MODEL;
    else process.env.CHIPOS_LOCAL_STRONG_MODEL = previousLocalStrong;
    if (previousPath === undefined) delete process.env.PATH;
    else process.env.PATH = previousPath;
    fs.rmSync(gitOnlyPath, { recursive: true, force: true });
  }
});

test("ChipKernel does not automatically retry founder-blocking setup failures", async () => {
  const kernel = new ChipKernel({ persist: false, automaticSetupRetryLimit: 2 });
  kernel.upsertOwnerProfile({
    companyId: "c181retryblock",
    email: "founder@example.com",
    preferredLanguage: "en",
    password: "founder-secret",
  });
  kernel.upsertEngineConnection({
    companyId: "c181retryblock",
    installerFlavor: "codex",
    kind: "codex",
    authMode: "account_login",
    status: "disconnected",
    failureReason: "Primary engine is disconnected and founder action is required.",
  });
  const project = kernel.createProjectRoot({
    companyId: "c181retryblock",
    workspaceId: "w181retryblock",
    label: "Company app",
    rootPath: "/srv/company-app",
    source: "server_existing",
    gitInitialized: true,
  });
  kernel.activateProject({
    companyId: "c181retryblock",
    workspaceId: "w181retryblock",
    projectId: project.projectId,
  });

  const first = kernel.getSetupProgress({
    companyId: "c181retryblock",
    workspaceId: "w181retryblock",
  });
  const engineStep = first.steps.find((step) => step.kind === "confirm_primary_engine_health");
  assert.ok(engineStep);
  assert.equal(first.plan.status, "failed");
  assert.equal(engineStep.status, "failed");

  const cycle = await kernel.runAutomaticSetupCycle();
  assert.equal(cycle.dispatchedCount, 0);
  assert.equal(cycle.entries.some((entry) => entry.status === "retried"), false);

  const settled = kernel.getSetupProgress({
    companyId: "c181retryblock",
    workspaceId: "w181retryblock",
  });
  const settledStep = settled.steps.find((step) => step.setupStepId === engineStep.setupStepId);
  assert.equal(settled.plan.status, "failed");
  assert.equal(settledStep?.status, "failed");
  assert.equal(settledStep?.retryCount, 0);
  assert.equal(settledStep?.autoRetryEligible, false);
  assert.equal(settledStep?.needsFounderAttention, true);
});

test("ChipKernel surfaces failed setup state in chat guidance", () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertOwnerProfile({
    companyId: "c181ux",
    email: "founder@example.com",
    preferredLanguage: "en",
    password: "founder-secret",
  });
  const project = kernel.createProjectRoot({
    companyId: "c181ux",
    workspaceId: "w181ux",
    label: "Company app",
    rootPath: "/srv/company-app",
    source: "server_existing",
    gitInitialized: true,
  });
  kernel.activateProject({
    companyId: "c181ux",
    workspaceId: "w181ux",
    projectId: project.projectId,
  });

  const first = kernel.getSetupProgress({
    companyId: "c181ux",
    workspaceId: "w181ux",
  });
  const strongModelStep = first.steps.find((step) => step.kind === "install_local_strong_model");
  assert.ok(strongModelStep);

  kernel.updateSetupStep({
    companyId: "c181ux",
    workspaceId: "w181ux",
    setupStepId: strongModelStep.setupStepId,
    status: "failed",
    errorSummary: "Runtime package download failed.",
  });

  const guidance = kernel.getChatSessionGuidance({
    companyId: "c181ux",
    workspaceId: "w181ux",
  });
  assert.equal(guidance.setup?.status, "failed");
  assert.equal(guidance.nextActions.some((entry) => entry.kind === "resume_setup"), true);
  assert.equal(guidance.warnings.some((entry) => /background setup has failed/i.test(entry)), true);
  assert.equal(guidance.message.includes("Background setup needs attention"), true);
});

test("ChipKernel marks when more discovered projects exist beyond the onboarding snapshot", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "chipos-onboarding-discovery-"));
  const firstRoot = path.join(root, "first-app");
  const secondRoot = path.join(root, "second-app");
  fs.mkdirSync(firstRoot, { recursive: true });
  fs.mkdirSync(secondRoot, { recursive: true });
  fs.writeFileSync(path.join(firstRoot, "package.json"), JSON.stringify({ name: "first-app" }));
  fs.writeFileSync(path.join(secondRoot, "package.json"), JSON.stringify({ name: "second-app" }));

  const kernel = new ChipKernel({ persist: false });
  const onboarding = kernel.getOnboardingSnapshot({
    companyId: "c18b",
    workspaceId: "w18b",
    roots: [root],
    maxDepth: 2,
    limit: 1,
  });

  assert.equal(onboarding.discoveredProjects.length, 1);
  assert.equal(onboarding.hasMoreDiscoveredProjects, true);
});

test("ChipKernel marks when older bootstrap history is available", async () => {
  const kernel = new ChipKernel({ persist: false });
  const project = kernel.createProjectRoot({
    companyId: "c181b",
    workspaceId: "w181b",
    label: "Company app",
    rootPath: "/srv/company-app",
    source: "server_existing",
    gitInitialized: true,
  });
  const activated = kernel.activateProject({
    companyId: "c181b",
    workspaceId: "w181b",
    projectId: project.projectId,
  });

  await kernel.handleTask({
    company: { companyId: "c181b", name: "CompanyCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w181b", companyId: "c181b", name: "Main" },
    actor: { actorId: "a181b", workspaceId: "w181b", name: "Owner", role: "owner", isOwner: true },
    channelId: activated.channel.channelId,
    input: {
      text: "First bootstrap history task.",
      dataClassification: "internal",
    },
  });
  await kernel.handleTask({
    company: { companyId: "c181b", name: "CompanyCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w181b", companyId: "c181b", name: "Main" },
    actor: { actorId: "a181b", workspaceId: "w181b", name: "Owner", role: "owner", isOwner: true },
    channelId: activated.channel.channelId,
    input: {
      text: "Second bootstrap history task.",
      dataClassification: "internal",
    },
  });

  const bootstrap = kernel.getChatSessionBootstrap({
    companyId: "c181b",
    workspaceId: "w181b",
    limit: 2,
    taskLimit: 1,
  });

  assert.equal(bootstrap.messages.length, 2);
  assert.equal(bootstrap.hasOlderMessages, true);
  assert.equal(bootstrap.recentTasks.length, 1);
  assert.equal(bootstrap.hasOlderTasks, true);
});

test("ChipKernel can return a session-only bootstrap without channel history", async () => {
  const kernel = new ChipKernel({ persist: false });
  const project = kernel.createProjectRoot({
    companyId: "c181c",
    workspaceId: "w181c",
    label: "Company app",
    rootPath: "/srv/company-app",
    source: "server_existing",
    gitInitialized: true,
  });
  const activated = kernel.activateProject({
    companyId: "c181c",
    workspaceId: "w181c",
    projectId: project.projectId,
  });

  await kernel.handleTask({
    company: { companyId: "c181c", name: "CompanyCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w181c", companyId: "c181c", name: "Main" },
    actor: { actorId: "a181c", workspaceId: "w181c", name: "Owner", role: "owner", isOwner: true },
    channelId: activated.channel.channelId,
    input: {
      text: "Keep this history out of a session-only bootstrap.",
      dataClassification: "internal",
    },
  });

  const bootstrap = kernel.getChatSessionBootstrap({
    companyId: "c181c",
    workspaceId: "w181c",
    includeHistory: false,
  });

  assert.equal(bootstrap.ready, false);
  assert.equal(bootstrap.installReadiness.status, "awaiting_owner");
  assert.equal(bootstrap.channel?.channelId, activated.channel.channelId);
  assert.equal(bootstrap.project?.projectId, project.projectId);
  assert.equal(bootstrap.messages.length, 0);
  assert.equal(bootstrap.hasOlderMessages, false);
  assert.equal(bootstrap.recentTasks.length, 0);
  assert.equal(bootstrap.hasOlderTasks, false);
});

test("ChipKernel seeds a workspace setup plan when a project is activated", () => {
  const kernel = new ChipKernel({ persist: false });
  kernel.upsertOwnerProfile({
    companyId: "c181seed",
    email: "founder@example.com",
    preferredLanguage: "de",
  });
  const project = kernel.createProjectRoot({
    companyId: "c181seed",
    workspaceId: "w181seed",
    label: "Company app",
    rootPath: "/srv/company-app",
    source: "server_existing",
    gitInitialized: true,
  });

  kernel.activateProject({
    companyId: "c181seed",
    workspaceId: "w181seed",
    projectId: project.projectId,
  });

  const exported = kernel.exportCompanyData("c181seed");
  assert.equal(exported.setupPlans.length, 1);
  assert.equal(exported.setupPlans[0]?.workspaceId, "w181seed");
  assert.equal(exported.setupPlans[0]?.phase, "background_expansion");
  assert.equal(exported.setupSteps.length >= 8, true);
});

test("ChipKernel adopts a discovered server project into tracked state and activates the General channel", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "chipos-adopt-"));
  const discoveredRoot = path.join(root, "adopt-me");
  fs.mkdirSync(discoveredRoot, { recursive: true });
  fs.writeFileSync(path.join(discoveredRoot, "pyproject.toml"), "[project]\nname='adopt-me'\n");

  const previousRoots = process.env.CHIPOS_PROJECT_DISCOVERY_ROOTS;
  process.env.CHIPOS_PROJECT_DISCOVERY_ROOTS = root;
  try {
    const kernel = new ChipKernel({ persist: false });
    const adopted = kernel.adoptDiscoveredProject({
      companyId: "c19",
      workspaceId: "w19",
      rootPath: discoveredRoot,
    });

    assert.equal(adopted.project.rootPath, discoveredRoot);
    assert.equal(adopted.project.programmingLanguage, "python");
    assert.equal(adopted.channel.kind, "general");
    assert.equal(adopted.channel.boundProjectId, adopted.project.projectId);
  } finally {
    if (previousRoots === undefined) {
      delete process.env.CHIPOS_PROJECT_DISCOVERY_ROOTS;
    } else {
      process.env.CHIPOS_PROJECT_DISCOVERY_ROOTS = previousRoots;
    }
  }
});

test("ChipKernel prepares, validates, promotes, and rolls back staged revisions against a project root", () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "chipos-revision-flow-"));
  const liveRoot = path.join(tempDir, "app");
  fs.mkdirSync(liveRoot, { recursive: true });
  fs.writeFileSync(path.join(liveRoot, "index.txt"), "v1");

  const kernel = new ChipKernel({ persist: false, dataDir: tempDir });
  const project = kernel.createProjectRoot({
    companyId: "c18",
    workspaceId: "w18",
    label: "ChipOS app",
    rootPath: liveRoot,
    source: "server_existing",
    gitInitialized: true,
  });
  const revision = kernel.createStagedRevision({
    companyId: "c18",
    workspaceId: "w18",
    projectId: project.projectId,
    scope: "application",
    summary: "Update onboarding copy",
    rootPath: liveRoot,
    status: "staged",
  });

  const prepared = kernel.prepareStagedRevision("c18", revision.revisionId);
  assert.equal(typeof prepared.stagingRootPath, "string");
  assert.equal(fs.existsSync(path.join(prepared.stagingRootPath || "", "index.txt")), true);

  fs.writeFileSync(path.join(prepared.stagingRootPath || "", "index.txt"), "v2");
  const validated = kernel.validateStagedRevision("c18", revision.revisionId);
  assert.equal(validated.status, "validated");
  assert.equal(typeof validated.validatedAt, "string");

  const promoted = kernel.promoteStagedRevision("c18", revision.revisionId);
  assert.equal(promoted.status, "promoted");
  assert.equal(fs.readFileSync(path.join(liveRoot, "index.txt"), "utf8"), "v2");
  assert.equal(fs.existsSync(path.join(promoted.backupRootPath || "", "index.txt")), true);
  assert.equal(kernel.getRecoveryState("c18")?.status, "rollback_available");
  assert.equal(
    kernel
      .getMemory("c18")
      .nodes.some(
        (entry) =>
          entry.tags.includes("recovery") &&
          entry.tags.includes("rollback_available") &&
          entry.relationshipId === promoted.revisionId
      ),
    true
  );

  const rolledBack = kernel.rollbackToRevision("c18", revision.revisionId);
  assert.equal(rolledBack.status, "rolled_back");
  assert.equal(fs.readFileSync(path.join(liveRoot, "index.txt"), "utf8"), "v1");
  assert.equal(kernel.getRecoveryState("c18")?.status, "healthy");
  assert.equal(
    kernel
      .getMemory("c18")
      .nodes.some(
        (entry) =>
          entry.tags.includes("recovery") &&
          entry.tags.includes("healthy")
      ),
    true
  );
});

test("ChipKernel discovers likely projects and skips project roots already tracked by the company", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "chipos-kernel-discovery-"));
  const existing = path.join(root, "existing-app");
  const discovered = path.join(root, "new-worker");

  fs.mkdirSync(path.join(existing, ".git"), { recursive: true });
  fs.writeFileSync(path.join(existing, "package.json"), JSON.stringify({ name: "existing-app" }));

  fs.mkdirSync(discovered, { recursive: true });
  fs.writeFileSync(path.join(discovered, "pyproject.toml"), "[project]\nname='new-worker'\n");

  const previousDiscoveryRoots = process.env.CHIPOS_PROJECT_DISCOVERY_ROOTS;
  process.env.CHIPOS_PROJECT_DISCOVERY_ROOTS = root;
  try {
    const kernel = new ChipKernel({ persist: false });
    kernel.createProjectRoot({
      companyId: "c21",
      workspaceId: "w21",
      label: "Existing app",
      rootPath: existing,
      source: "server_existing",
      gitInitialized: true,
    });

    const candidates = kernel.discoverProjectCandidates({
      companyId: "c21",
      workspaceId: "w21",
      roots: [path.join(root, "caller-supplied-override")],
      maxDepth: 2,
      limit: 10,
    });

    assert.equal(candidates.some((entry) => entry.rootPath === existing), false);
    assert.equal(candidates.some((entry) => entry.rootPath === discovered), true);
    assert.equal(candidates.find((entry) => entry.rootPath === discovered)?.programmingLanguage, "python");
  } finally {
    if (previousDiscoveryRoots === undefined) delete process.env.CHIPOS_PROJECT_DISCOVERY_ROOTS;
    else process.env.CHIPOS_PROJECT_DISCOVERY_ROOTS = previousDiscoveryRoots;
  }
});
