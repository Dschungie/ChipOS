import crypto from "node:crypto";
import type {
  Channel,
  ChannelMessage,
  EngineConnection,
  FrontierCoverage,
  FrontierObjective,
  FrontierShard,
  OwnerHandoffToken,
  OwnerProfile,
  OwnerSession,
  OwnerSecret,
  ProjectRoot,
  RecoveryState,
  SetupPlan,
  SetupStep,
  SkillInstallation,
  StagedRevision,
  WorkspaceChannelPreference,
  WorkerSession,
} from "./contracts.js";

function normalizeFrontierShard(shard: FrontierShard): FrontierShard {
  return {
    ...shard,
    reviewNote: typeof shard.reviewNote === "string" && shard.reviewNote.trim() ? shard.reviewNote.trim() : undefined,
    mergeIssues: Array.isArray(shard.mergeIssues) ? shard.mergeIssues : [],
    structuredResult: shard.structuredResult
      ? {
          ...shard.structuredResult,
          validationIssues: Array.isArray(shard.structuredResult.validationIssues)
            ? shard.structuredResult.validationIssues
            : [],
          records: Array.isArray(shard.structuredResult.records) ? shard.structuredResult.records : [],
        }
      : undefined,
  };
}

function normalizeFrontierCoverage(coverage: FrontierCoverage): FrontierCoverage {
  return {
    ...coverage,
    structuredMergeCount: Number.isFinite(coverage.structuredMergeCount) ? coverage.structuredMergeCount : 0,
    heuristicMergeCount: Number.isFinite(coverage.heuristicMergeCount) ? coverage.heuristicMergeCount : 0,
  };
}

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(16).toString("hex")}`;
}

function makeBackendSessionId(backend: WorkerSession["backend"]): string {
  return `${backend}_session_${crypto.randomBytes(16).toString("hex")}`;
}

function workerSessionStatusRank(status: WorkerSession["status"]): number {
  if (status === "active") return 0;
  if (status === "rotated") return 1;
  return 2;
}

export interface InstanceStateSnapshot {
  owners?: Record<string, OwnerProfile>;
  ownerSecrets?: Record<string, OwnerSecret>;
  ownerSessions?: Record<string, OwnerSession>;
  ownerHandoffTokens?: Record<string, OwnerHandoffToken>;
  projects?: Record<string, ProjectRoot>;
  channels?: Record<string, Channel>;
  workspaceChannelPreferences?: Record<string, WorkspaceChannelPreference>;
  setupPlans?: Record<string, SetupPlan>;
  setupSteps?: Record<string, SetupStep>;
  frontiers?: Record<string, FrontierObjective>;
  frontierShards?: Record<string, FrontierShard>;
  frontierCoverage?: Record<string, FrontierCoverage>;
  channelMessages?: Record<string, ChannelMessage>;
  workerSessions?: Record<string, WorkerSession>;
  engines?: Record<string, EngineConnection>;
  skills?: Record<string, SkillInstallation>;
  stagedRevisions?: Record<string, StagedRevision>;
  recoveryStates?: Record<string, RecoveryState>;
}

export class InstanceStateStore {
  private readonly owners = new Map<string, OwnerProfile>();
  private readonly ownerSecrets = new Map<string, OwnerSecret>();
  private readonly ownerSessions = new Map<string, OwnerSession>();
  private readonly ownerHandoffTokens = new Map<string, OwnerHandoffToken>();
  private readonly projects = new Map<string, ProjectRoot>();
  private readonly channels = new Map<string, Channel>();
  private readonly workspaceChannelPreferences = new Map<string, WorkspaceChannelPreference>();
  private readonly setupPlans = new Map<string, SetupPlan>();
  private readonly setupSteps = new Map<string, SetupStep>();
  private readonly frontiers = new Map<string, FrontierObjective>();
  private readonly frontierShards = new Map<string, FrontierShard>();
  private readonly frontierCoverage = new Map<string, FrontierCoverage>();
  private readonly channelMessages = new Map<string, ChannelMessage>();
  private readonly workerSessions = new Map<string, WorkerSession>();
  private readonly engines = new Map<string, EngineConnection>();
  private readonly skills = new Map<string, SkillInstallation>();
  private readonly stagedRevisions = new Map<string, StagedRevision>();
  private readonly recoveryStates = new Map<string, RecoveryState>();

  loadSnapshot(snapshot: InstanceStateSnapshot = {}): void {
    this.owners.clear();
    this.ownerSecrets.clear();
    this.ownerSessions.clear();
    this.ownerHandoffTokens.clear();
    this.projects.clear();
    this.channels.clear();
    this.workspaceChannelPreferences.clear();
    this.setupPlans.clear();
    this.setupSteps.clear();
    this.frontiers.clear();
    this.frontierShards.clear();
    this.frontierCoverage.clear();
    this.channelMessages.clear();
    this.workerSessions.clear();
    this.engines.clear();
    this.skills.clear();
    this.stagedRevisions.clear();
    this.recoveryStates.clear();

    for (const [key, value] of Object.entries(snapshot.owners || {})) this.owners.set(key, value);
    for (const [key, value] of Object.entries(snapshot.ownerSecrets || {})) this.ownerSecrets.set(key, value);
    for (const [key, value] of Object.entries(snapshot.ownerSessions || {})) this.ownerSessions.set(key, value);
    for (const [key, value] of Object.entries(snapshot.ownerHandoffTokens || {})) {
      this.ownerHandoffTokens.set(key, value);
    }
    for (const [key, value] of Object.entries(snapshot.projects || {})) this.projects.set(key, value);
    for (const [key, value] of Object.entries(snapshot.channels || {})) this.channels.set(key, value);
    for (const [key, value] of Object.entries(snapshot.workspaceChannelPreferences || {})) {
      this.workspaceChannelPreferences.set(key, value);
    }
    for (const [key, value] of Object.entries(snapshot.setupPlans || {})) this.setupPlans.set(key, value);
    for (const [key, value] of Object.entries(snapshot.setupSteps || {})) this.setupSteps.set(key, value);
    for (const [key, value] of Object.entries(snapshot.frontiers || {})) this.frontiers.set(key, value);
    for (const [key, value] of Object.entries(snapshot.frontierShards || {})) {
      this.frontierShards.set(key, normalizeFrontierShard(value));
    }
    for (const [key, value] of Object.entries(snapshot.frontierCoverage || {})) {
      this.frontierCoverage.set(key, normalizeFrontierCoverage(value));
    }
    for (const [key, value] of Object.entries(snapshot.channelMessages || {})) this.channelMessages.set(key, value);
    for (const [key, value] of Object.entries(snapshot.workerSessions || {})) this.workerSessions.set(key, value);
    for (const [key, value] of Object.entries(snapshot.engines || {})) this.engines.set(key, value);
    for (const [key, value] of Object.entries(snapshot.skills || {})) this.skills.set(key, value);
    for (const [key, value] of Object.entries(snapshot.stagedRevisions || {})) this.stagedRevisions.set(key, value);
    for (const [key, value] of Object.entries(snapshot.recoveryStates || {})) this.recoveryStates.set(key, value);
  }

  exportSnapshot(): Required<InstanceStateSnapshot> {
    return {
      owners: Object.fromEntries(this.owners.entries()),
      ownerSecrets: Object.fromEntries(this.ownerSecrets.entries()),
      ownerSessions: Object.fromEntries(this.ownerSessions.entries()),
      ownerHandoffTokens: Object.fromEntries(this.ownerHandoffTokens.entries()),
      projects: Object.fromEntries(this.projects.entries()),
      channels: Object.fromEntries(this.channels.entries()),
      workspaceChannelPreferences: Object.fromEntries(this.workspaceChannelPreferences.entries()),
      setupPlans: Object.fromEntries(this.setupPlans.entries()),
      setupSteps: Object.fromEntries(this.setupSteps.entries()),
      frontiers: Object.fromEntries(this.frontiers.entries()),
      frontierShards: Object.fromEntries(this.frontierShards.entries()),
      frontierCoverage: Object.fromEntries(this.frontierCoverage.entries()),
      channelMessages: Object.fromEntries(this.channelMessages.entries()),
      workerSessions: Object.fromEntries(this.workerSessions.entries()),
      engines: Object.fromEntries(this.engines.entries()),
      skills: Object.fromEntries(this.skills.entries()),
      stagedRevisions: Object.fromEntries(this.stagedRevisions.entries()),
      recoveryStates: Object.fromEntries(this.recoveryStates.entries()),
    };
  }

  upsertOwnerProfile(input: {
    companyId: string;
    email: string;
    preferredLanguage: OwnerProfile["preferredLanguage"];
    displayName?: string;
  }): OwnerProfile {
    const existing = [...this.owners.values()].find((entry) => entry.companyId === input.companyId);
    const timestamp = nowIso();
    const owner: OwnerProfile = existing
      ? {
          ...existing,
          email: input.email,
          preferredLanguage: input.preferredLanguage,
          displayName: input.displayName ?? existing.displayName,
          updatedAt: timestamp,
        }
      : {
          ownerId: makeId("owner"),
          companyId: input.companyId,
          email: input.email,
          displayName: input.displayName,
          preferredLanguage: input.preferredLanguage,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
    this.owners.set(owner.ownerId, owner);
    return owner;
  }

  upsertOwnerSecret(input: {
    companyId: string;
    ownerId: string;
    email: string;
    passwordHash: string;
  }): OwnerSecret {
    const existing = [...this.ownerSecrets.values()].find((entry) => entry.companyId === input.companyId);
    const timestamp = nowIso();
    const secret: OwnerSecret = existing
      ? {
          ...existing,
          ownerId: input.ownerId,
          email: input.email,
          passwordHash: input.passwordHash,
          updatedAt: timestamp,
        }
      : {
          ownerId: input.ownerId,
          companyId: input.companyId,
          email: input.email,
          passwordHash: input.passwordHash,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
    this.ownerSecrets.set(secret.ownerId, secret);
    return secret;
  }

  syncOwnerSecretEmail(companyId: string, ownerId: string, email: string): OwnerSecret | null {
    const existing = [...this.ownerSecrets.values()].find((entry) => entry.companyId === companyId);
    if (!existing) return null;
    const updated: OwnerSecret = {
      ...existing,
      ownerId,
      email,
      updatedAt: nowIso(),
    };
    this.ownerSecrets.set(updated.ownerId, updated);
    return updated;
  }

  getOwnerProfile(companyId: string): OwnerProfile | null {
    return [...this.owners.values()].find((entry) => entry.companyId === companyId) || null;
  }

  getOwnerSecret(companyId: string): OwnerSecret | null {
    return [...this.ownerSecrets.values()].find((entry) => entry.companyId === companyId) || null;
  }

  createOwnerSession(input: {
    companyId: string;
    ownerId: string;
    credentialId: string;
    expiresAt?: string;
  }): OwnerSession {
    const timestamp = nowIso();
    const session: OwnerSession = {
      sessionId: makeId("session"),
      companyId: input.companyId,
      ownerId: input.ownerId,
      credentialId: input.credentialId,
      status: "active",
      createdAt: timestamp,
      updatedAt: timestamp,
      expiresAt: input.expiresAt,
    };
    this.ownerSessions.set(session.sessionId, session);
    return session;
  }

  createOwnerHandoffToken(input: {
    companyId: string;
    ownerId: string;
    expiresAt: string;
  }): OwnerHandoffToken {
    const timestamp = nowIso();
    const token: OwnerHandoffToken = {
      handoffTokenId: makeId("handoff"),
      companyId: input.companyId,
      ownerId: input.ownerId,
      status: "active",
      createdAt: timestamp,
      updatedAt: timestamp,
      expiresAt: input.expiresAt,
    };
    this.ownerHandoffTokens.set(token.handoffTokenId, token);
    return token;
  }

  getOwnerHandoffToken(handoffTokenId: string): OwnerHandoffToken | null {
    const token = this.ownerHandoffTokens.get(handoffTokenId) || null;
    if (!token) return null;
    if (token.status === "active") {
      const expiresAt = Date.parse(token.expiresAt);
      if (!Number.isNaN(expiresAt) && expiresAt <= Date.now()) {
        const expired: OwnerHandoffToken = {
          ...token,
          status: "expired",
          updatedAt: nowIso(),
          closedAt: nowIso(),
          closeReason: "expired",
        };
        this.ownerHandoffTokens.set(handoffTokenId, expired);
        return expired;
      }
    }
    return token;
  }

  consumeOwnerHandoffToken(handoffTokenId: string, sessionId: string): OwnerHandoffToken | null {
    const token = this.getOwnerHandoffToken(handoffTokenId);
    if (!token) return null;
    if (token.status !== "active") return token;
    const updated: OwnerHandoffToken = {
      ...token,
      status: "consumed",
      updatedAt: nowIso(),
      consumedAt: nowIso(),
      consumedSessionId: sessionId,
      closedAt: nowIso(),
      closeReason: "consumed",
    };
    this.ownerHandoffTokens.set(handoffTokenId, updated);
    return updated;
  }

  closeOwnerHandoffToken(
    handoffTokenId: string,
    reason: OwnerHandoffToken["closeReason"] = "revoked"
  ): OwnerHandoffToken | null {
    const token = this.getOwnerHandoffToken(handoffTokenId);
    if (!token) return null;
    if (token.status !== "active") return token;
    const updated: OwnerHandoffToken = {
      ...token,
      status: reason === "expired" ? "expired" : "revoked",
      updatedAt: nowIso(),
      closedAt: nowIso(),
      closeReason: reason,
    };
    this.ownerHandoffTokens.set(handoffTokenId, updated);
    return updated;
  }

  getOwnerSession(sessionId: string): OwnerSession | null {
    const session = this.ownerSessions.get(sessionId) || null;
    if (!session) return null;
    if (session.status === "active" && session.expiresAt) {
      const expiresAt = Date.parse(session.expiresAt);
      if (!Number.isNaN(expiresAt) && expiresAt <= Date.now()) {
        const expired: OwnerSession = {
          ...session,
          status: "expired",
          updatedAt: nowIso(),
          closedAt: nowIso(),
          closeReason: "expired",
        };
        this.ownerSessions.set(sessionId, expired);
        return expired;
      }
    }
    return session;
  }

  touchOwnerSession(sessionId: string): OwnerSession | null {
    const session = this.getOwnerSession(sessionId);
    if (!session || session.status !== "active") return session;
    const updated: OwnerSession = {
      ...session,
      lastUsedAt: nowIso(),
      updatedAt: nowIso(),
    };
    this.ownerSessions.set(sessionId, updated);
    return updated;
  }

  closeOwnerSession(
    sessionId: string,
    reason: OwnerSession["closeReason"] = "logout"
  ): OwnerSession | null {
    const session = this.getOwnerSession(sessionId);
    if (!session) return null;
    if (session.status !== "active") return session;
    const updated: OwnerSession = {
      ...session,
      status: reason === "expired" ? "expired" : "revoked",
      updatedAt: nowIso(),
      closedAt: nowIso(),
      closeReason: reason,
    };
    this.ownerSessions.set(sessionId, updated);
    return updated;
  }

  listOwnerSessions(companyId: string): OwnerSession[] {
    return [...this.ownerSessions.values()]
      .filter((entry) => entry.companyId === companyId)
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  createProjectRoot(input: Omit<ProjectRoot, "projectId" | "createdAt" | "updatedAt">): ProjectRoot {
    const timestamp = nowIso();
    const project: ProjectRoot = {
      ...input,
      projectId: makeId("project"),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.projects.set(project.projectId, project);
    return project;
  }

  listProjectRoots(companyId: string, workspaceId?: string): ProjectRoot[] {
    return [...this.projects.values()]
      .filter((entry) => entry.companyId === companyId && (!workspaceId || entry.workspaceId === workspaceId))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  getProjectRoot(projectId: string): ProjectRoot | null {
    return this.projects.get(projectId) || null;
  }

  createChannel(input: Omit<Channel, "channelId" | "createdAt" | "updatedAt">): Channel {
    const timestamp = nowIso();
    const channel: Channel = {
      ...input,
      channelId: makeId("channel"),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.channels.set(channel.channelId, channel);
    return channel;
  }

  upsertChannel(input: Omit<Channel, "createdAt" | "updatedAt"> & { createdAt?: string; updatedAt?: string }): Channel {
    const existing = this.channels.get(input.channelId) || null;
    const timestamp = nowIso();
    const channel: Channel = existing
      ? {
          ...existing,
          ...input,
          createdAt: existing.createdAt,
          updatedAt: input.updatedAt || timestamp,
        }
      : {
          ...input,
          createdAt: input.createdAt || timestamp,
          updatedAt: input.updatedAt || timestamp,
        };
    this.channels.set(channel.channelId, channel);
    return channel;
  }

  listChannels(companyId: string, workspaceId?: string): Channel[] {
    return [...this.channels.values()]
      .filter((entry) => entry.companyId === companyId && (!workspaceId || entry.workspaceId === workspaceId))
      .sort((left, right) => {
        const leftDepth = left.parentChannelId ? 1 : 0;
        const rightDepth = right.parentChannelId ? 1 : 0;
        if (leftDepth !== rightDepth) return leftDepth - rightDepth;
        return left.createdAt.localeCompare(right.createdAt);
      });
  }

  getChannel(channelId: string): Channel | null {
    return this.channels.get(channelId) || null;
  }

  upsertWorkspaceChannelPreference(input: {
    companyId: string;
    workspaceId: string;
    lastActiveChannelId: string;
  }): WorkspaceChannelPreference {
    const key = `${input.companyId}:${input.workspaceId}`;
    const preference: WorkspaceChannelPreference = {
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      lastActiveChannelId: input.lastActiveChannelId,
      updatedAt: nowIso(),
    };
    this.workspaceChannelPreferences.set(key, preference);
    return preference;
  }

  getWorkspaceChannelPreference(companyId: string, workspaceId: string): WorkspaceChannelPreference | null {
    return this.workspaceChannelPreferences.get(`${companyId}:${workspaceId}`) || null;
  }

  listWorkspaceChannelPreferences(companyId: string, workspaceId?: string): WorkspaceChannelPreference[] {
    return [...this.workspaceChannelPreferences.values()]
      .filter((entry) => entry.companyId === companyId && (!workspaceId || entry.workspaceId === workspaceId))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  createSetupPlan(
    input: Omit<SetupPlan, "setupPlanId" | "createdAt" | "updatedAt"> & {
      setupPlanId?: string;
      createdAt?: string;
      updatedAt?: string;
    }
  ): SetupPlan {
    const timestamp = nowIso();
    const plan: SetupPlan = {
      ...input,
      setupPlanId: input.setupPlanId || makeId("setup_plan"),
      createdAt: input.createdAt || timestamp,
      updatedAt: input.updatedAt || timestamp,
    };
    this.setupPlans.set(plan.setupPlanId, plan);
    return plan;
  }

  upsertSetupPlan(
    input: Omit<SetupPlan, "createdAt" | "updatedAt"> & { createdAt?: string; updatedAt?: string }
  ): SetupPlan {
    const existing = this.setupPlans.get(input.setupPlanId) || null;
    const timestamp = nowIso();
    const plan: SetupPlan = existing
      ? {
          ...existing,
          ...input,
          createdAt: existing.createdAt,
          updatedAt: input.updatedAt || timestamp,
        }
      : {
          ...input,
          createdAt: input.createdAt || timestamp,
          updatedAt: input.updatedAt || timestamp,
        };
    this.setupPlans.set(plan.setupPlanId, plan);
    return plan;
  }

  getSetupPlan(companyId: string, workspaceId: string): SetupPlan | null {
    return (
      [...this.setupPlans.values()].find(
        (entry) => entry.companyId === companyId && entry.workspaceId === workspaceId
      ) || null
    );
  }

  listSetupPlans(companyId?: string, workspaceId?: string): SetupPlan[] {
    return [...this.setupPlans.values()]
      .filter(
        (entry) =>
          (!companyId || entry.companyId === companyId) &&
          (!workspaceId || entry.workspaceId === workspaceId)
      )
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  createSetupStep(
    input: Omit<SetupStep, "setupStepId" | "createdAt" | "updatedAt"> & {
      setupStepId?: string;
      createdAt?: string;
      updatedAt?: string;
    }
  ): SetupStep {
    const timestamp = nowIso();
    const step: SetupStep = {
      ...input,
      setupStepId: input.setupStepId || makeId("setup_step"),
      createdAt: input.createdAt || timestamp,
      updatedAt: input.updatedAt || timestamp,
    };
    this.setupSteps.set(step.setupStepId, step);
    return step;
  }

  upsertSetupStep(
    input: Omit<SetupStep, "createdAt" | "updatedAt"> & { createdAt?: string; updatedAt?: string }
  ): SetupStep {
    const existing = this.setupSteps.get(input.setupStepId) || null;
    const timestamp = nowIso();
    const step: SetupStep = existing
      ? {
          ...existing,
          ...input,
          createdAt: existing.createdAt,
          updatedAt: input.updatedAt || timestamp,
        }
      : {
          ...input,
          createdAt: input.createdAt || timestamp,
          updatedAt: input.updatedAt || timestamp,
        };
    this.setupSteps.set(step.setupStepId, step);
    return step;
  }

  getSetupStep(setupStepId: string): SetupStep | null {
    return this.setupSteps.get(setupStepId) || null;
  }

  listSetupSteps(companyId: string, workspaceId?: string, setupPlanId?: string): SetupStep[] {
    return [...this.setupSteps.values()]
      .filter(
        (entry) =>
          entry.companyId === companyId &&
          (!workspaceId || entry.workspaceId === workspaceId) &&
          (!setupPlanId || entry.setupPlanId === setupPlanId)
      )
      .sort((left, right) => left.order - right.order || left.createdAt.localeCompare(right.createdAt));
  }

  createFrontier(
    input: Omit<FrontierObjective, "frontierId" | "createdAt" | "updatedAt"> & {
      frontierId?: string;
      createdAt?: string;
      updatedAt?: string;
    }
  ): FrontierObjective {
    const timestamp = nowIso();
    const frontier: FrontierObjective = {
      ...input,
      frontierId: input.frontierId || makeId("frontier"),
      createdAt: input.createdAt || timestamp,
      updatedAt: input.updatedAt || timestamp,
    };
    this.frontiers.set(frontier.frontierId, frontier);
    return frontier;
  }

  upsertFrontier(
    input: Omit<FrontierObjective, "createdAt" | "updatedAt"> & { createdAt?: string; updatedAt?: string }
  ): FrontierObjective {
    const existing = this.frontiers.get(input.frontierId) || null;
    const timestamp = nowIso();
    const frontier: FrontierObjective = existing
      ? {
          ...existing,
          ...input,
          createdAt: existing.createdAt,
          updatedAt: input.updatedAt || timestamp,
        }
      : {
          ...input,
          createdAt: input.createdAt || timestamp,
          updatedAt: input.updatedAt || timestamp,
        };
    this.frontiers.set(frontier.frontierId, frontier);
    return frontier;
  }

  getFrontier(frontierId: string): FrontierObjective | null {
    return this.frontiers.get(frontierId) || null;
  }

  listFrontiers(companyId?: string, workspaceId?: string): FrontierObjective[] {
    return [...this.frontiers.values()]
      .filter((entry) => (!companyId || entry.companyId === companyId) && (!workspaceId || entry.workspaceId === workspaceId))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  createFrontierShard(
    input: Omit<FrontierShard, "shardId" | "createdAt" | "updatedAt"> & {
      shardId?: string;
      createdAt?: string;
      updatedAt?: string;
    }
  ): FrontierShard {
    const timestamp = nowIso();
    const shard = normalizeFrontierShard({
      ...input,
      shardId: input.shardId || makeId("shard"),
      createdAt: input.createdAt || timestamp,
      updatedAt: input.updatedAt || timestamp,
    });
    this.frontierShards.set(shard.shardId, shard);
    return shard;
  }

  upsertFrontierShard(
    input: Omit<FrontierShard, "createdAt" | "updatedAt"> & { createdAt?: string; updatedAt?: string }
  ): FrontierShard {
    const existing = this.frontierShards.get(input.shardId) || null;
    const timestamp = nowIso();
    const shard = normalizeFrontierShard(existing
      ? {
          ...existing,
          ...input,
          createdAt: existing.createdAt,
          updatedAt: input.updatedAt || timestamp,
        }
      : {
          ...input,
          createdAt: input.createdAt || timestamp,
          updatedAt: input.updatedAt || timestamp,
        });
    this.frontierShards.set(shard.shardId, shard);
    return shard;
  }

  getFrontierShard(shardId: string): FrontierShard | null {
    const shard = this.frontierShards.get(shardId) || null;
    return shard ? normalizeFrontierShard(shard) : null;
  }

  listFrontierShards(companyId?: string, frontierId?: string): FrontierShard[] {
    return [...this.frontierShards.values()]
      .filter(
        (entry) =>
          (!companyId || entry.companyId === companyId) &&
          (!frontierId || entry.frontierId === frontierId)
      )
      .map((entry) => normalizeFrontierShard(entry))
      .sort((left, right) => left.order - right.order || left.createdAt.localeCompare(right.createdAt));
  }

  upsertFrontierCoverage(
    input: Omit<FrontierCoverage, "updatedAt"> & { updatedAt?: string }
  ): FrontierCoverage {
    const coverage = normalizeFrontierCoverage({
      ...input,
      updatedAt: input.updatedAt || nowIso(),
    });
    this.frontierCoverage.set(coverage.frontierId, coverage);
    return coverage;
  }

  getFrontierCoverage(frontierId: string): FrontierCoverage | null {
    const coverage = this.frontierCoverage.get(frontierId) || null;
    return coverage ? normalizeFrontierCoverage(coverage) : null;
  }

  listFrontierCoverage(companyId?: string, workspaceId?: string): FrontierCoverage[] {
    return [...this.frontierCoverage.values()]
      .filter((entry) => (!companyId || entry.companyId === companyId) && (!workspaceId || entry.workspaceId === workspaceId))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  getChannelMessage(messageId: string): ChannelMessage | null {
    return this.channelMessages.get(messageId) || null;
  }

  createChannelMessage(input: Omit<ChannelMessage, "messageId" | "createdAt">): ChannelMessage {
    const message: ChannelMessage = {
      ...input,
      messageId: makeId("msg"),
      createdAt: nowIso(),
    };
    this.channelMessages.set(message.messageId, message);
    return message;
  }

  listChannelMessages(input: {
    companyId: string;
    workspaceId?: string;
    channelId?: string;
    projectId?: string;
    workerSessionId?: string;
    taskId?: string;
    limit?: number;
  }): ChannelMessage[] {
    const boundedLimit = Math.min(Math.max(input.limit || 20, 1), 200);
    return [...this.channelMessages.values()]
      .filter(
        (entry) =>
          entry.companyId === input.companyId &&
          (!input.workspaceId || entry.workspaceId === input.workspaceId) &&
          (!input.channelId || entry.channelId === input.channelId) &&
          (!input.projectId || entry.projectId === input.projectId) &&
          (!input.workerSessionId || entry.workerSessionId === input.workerSessionId) &&
          (!input.taskId || entry.taskId === input.taskId)
      )
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt))
      .slice(-boundedLimit);
  }

  pageChannelMessages(input: {
    companyId: string;
    workspaceId?: string;
    channelId?: string;
    projectId?: string;
    workerSessionId?: string;
    limit?: number;
    beforeMessageId?: string;
  }): { messages: ChannelMessage[]; nextCursor?: string; hasMore: boolean } {
    const boundedLimit = Math.min(Math.max(input.limit || 20, 1), 200);
    const filtered = [...this.channelMessages.values()]
      .filter(
        (entry) =>
          entry.companyId === input.companyId &&
          (!input.workspaceId || entry.workspaceId === input.workspaceId) &&
          (!input.channelId || entry.channelId === input.channelId) &&
          (!input.projectId || entry.projectId === input.projectId) &&
          (!input.workerSessionId || entry.workerSessionId === input.workerSessionId)
      )
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
    const endExclusive = input.beforeMessageId
      ? Math.max(
          0,
          filtered.findIndex((entry) => entry.messageId === input.beforeMessageId)
        )
      : filtered.length;
    const start = Math.max(0, endExclusive - boundedLimit);
    const messages = filtered.slice(start, endExclusive);
    const hasMore = start > 0;
    return {
      messages,
      nextCursor: hasMore && messages.length ? messages[0]!.messageId : undefined,
      hasMore,
    };
  }

  createWorkerSession(
    input: Omit<
      WorkerSession,
      "workerSessionId" | "backendSessionId" | "status" | "rolloverCount" | "createdAt" | "updatedAt"
    > & {
      backendSessionId?: string;
      rolloverCount?: number;
    }
  ): WorkerSession {
    const timestamp = nowIso();
    const session: WorkerSession = {
      ...input,
      workerSessionId: makeId("worker"),
      backendSessionId: input.backendSessionId || makeBackendSessionId(input.backend),
      status: "active",
      rolloverCount: input.rolloverCount ?? 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.workerSessions.set(session.workerSessionId, session);
    return session;
  }

  upsertWorkerSession(
    input: Omit<WorkerSession, "createdAt" | "updatedAt"> & { createdAt?: string; updatedAt?: string }
  ): WorkerSession {
    const existing = this.workerSessions.get(input.workerSessionId) || null;
    const timestamp = nowIso();
    const session: WorkerSession = existing
      ? {
          ...existing,
          ...input,
          createdAt: existing.createdAt,
          updatedAt: input.updatedAt || timestamp,
        }
      : {
          ...input,
          createdAt: input.createdAt || timestamp,
          updatedAt: input.updatedAt || timestamp,
        };
    this.workerSessions.set(session.workerSessionId, session);
    return session;
  }

  getWorkerSession(workerSessionId: string): WorkerSession | null {
    return this.workerSessions.get(workerSessionId) || null;
  }

  getActiveWorkerSession(companyId: string, channelId: string): WorkerSession | null {
    return [...this.workerSessions.values()]
      .filter((entry) => entry.companyId === companyId && entry.channelId === channelId && entry.status === "active")
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt) || right.createdAt.localeCompare(left.createdAt))[0] || null;
  }

  listWorkerSessions(companyId: string, channelId?: string): WorkerSession[] {
    return [...this.workerSessions.values()]
      .filter((entry) => entry.companyId === companyId && (!channelId || entry.channelId === channelId))
      .sort(
        (left, right) =>
          workerSessionStatusRank(left.status) - workerSessionStatusRank(right.status) ||
          right.updatedAt.localeCompare(left.updatedAt) ||
          right.createdAt.localeCompare(left.createdAt)
      );
  }

  pageWorkerSessions(input: {
    companyId: string;
    channelId?: string;
    limit?: number;
    beforeWorkerSessionId?: string;
  }): { workerSessions: WorkerSession[]; nextCursor?: string; hasMore: boolean } {
    const boundedLimit = Math.min(Math.max(input.limit || 20, 1), 200);
    const filtered = this.listWorkerSessions(input.companyId, input.channelId);
    const start = input.beforeWorkerSessionId
      ? Math.max(
          0,
          filtered.findIndex((entry) => entry.workerSessionId === input.beforeWorkerSessionId) + 1
        )
      : 0;
    const end = Math.min(filtered.length, start + boundedLimit);
    const workerSessions = filtered.slice(start, end);
    const hasMore = end < filtered.length;
    return {
      workerSessions,
      nextCursor: hasMore && workerSessions.length ? workerSessions[workerSessions.length - 1]!.workerSessionId : undefined,
      hasMore,
    };
  }

  upsertEngineConnection(
    input: Omit<EngineConnection, "engineId" | "createdAt" | "updatedAt"> & { engineId?: string }
  ): EngineConnection {
    const timestamp = nowIso();
    const existing = input.engineId ? this.engines.get(input.engineId) || null : null;
    const engine: EngineConnection = existing
      ? {
          ...existing,
          ...input,
          updatedAt: timestamp,
        }
      : {
          ...input,
          engineId: input.engineId || makeId("engine"),
          createdAt: timestamp,
          updatedAt: timestamp,
        };
    this.engines.set(engine.engineId, engine);
    return engine;
  }

  listEngineConnections(companyId: string): EngineConnection[] {
    return [...this.engines.values()]
      .filter((entry) => entry.companyId === companyId)
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  getPrimaryEngineConnection(companyId: string): EngineConnection | null {
    return (
      this.listEngineConnections(companyId).find(
        (entry) => entry.kind === "codex" || entry.kind === "claude_code"
      ) || null
    );
  }

  upsertSkillInstallation(
    input: Omit<SkillInstallation, "installationId" | "createdAt" | "updatedAt"> & { installationId?: string }
  ): SkillInstallation {
    const timestamp = nowIso();
    const existing = input.installationId ? this.skills.get(input.installationId) || null : null;
    const installation: SkillInstallation = existing
      ? {
          ...existing,
          ...input,
          updatedAt: timestamp,
        }
      : {
          ...input,
          installationId: input.installationId || makeId("skill"),
          createdAt: timestamp,
          updatedAt: timestamp,
        };
    this.skills.set(installation.installationId, installation);
    return installation;
  }

  listSkillInstallations(companyId: string): SkillInstallation[] {
    return [...this.skills.values()]
      .filter((entry) => entry.companyId === companyId)
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  listAllSkillInstallations(): SkillInstallation[] {
    return [...this.skills.values()].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  getSkillInstallation(installationId: string): SkillInstallation | null {
    return this.skills.get(installationId) || null;
  }

  createStagedRevision(input: Omit<StagedRevision, "revisionId" | "createdAt" | "updatedAt">): StagedRevision {
    const timestamp = nowIso();
    const revision: StagedRevision = {
      ...input,
      revisionId: makeId("rev"),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.stagedRevisions.set(revision.revisionId, revision);
    return revision;
  }

  upsertStagedRevision(
    input: Omit<StagedRevision, "createdAt" | "updatedAt"> & { createdAt?: string; updatedAt?: string }
  ): StagedRevision {
    const existing = this.stagedRevisions.get(input.revisionId) || null;
    const timestamp = nowIso();
    const revision: StagedRevision = existing
      ? {
          ...existing,
          ...input,
          createdAt: existing.createdAt,
          updatedAt: input.updatedAt || timestamp,
        }
      : {
          ...input,
          createdAt: input.createdAt || timestamp,
          updatedAt: input.updatedAt || timestamp,
        };
    this.stagedRevisions.set(revision.revisionId, revision);
    return revision;
  }

  listStagedRevisions(companyId: string, projectId?: string): StagedRevision[] {
    return [...this.stagedRevisions.values()]
      .filter((entry) => entry.companyId === companyId && (!projectId || entry.projectId === projectId))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  getStagedRevision(revisionId: string): StagedRevision | null {
    return this.stagedRevisions.get(revisionId) || null;
  }

  upsertRecoveryState(
    input: Omit<RecoveryState, "updatedAt"> & { updatedAt?: string }
  ): RecoveryState {
    const state: RecoveryState = {
      ...input,
      updatedAt: input.updatedAt || nowIso(),
    };
    this.recoveryStates.set(state.companyId, state);
    return state;
  }

  getRecoveryState(companyId: string): RecoveryState | null {
    return this.recoveryStates.get(companyId) || null;
  }

  deleteCompany(companyId: string): void {
    for (const [ownerId, owner] of this.owners.entries()) {
      if (owner.companyId === companyId) this.owners.delete(ownerId);
    }
    for (const [ownerId, ownerSecret] of this.ownerSecrets.entries()) {
      if (ownerSecret.companyId === companyId) this.ownerSecrets.delete(ownerId);
    }
    for (const [sessionId, ownerSession] of this.ownerSessions.entries()) {
      if (ownerSession.companyId === companyId) this.ownerSessions.delete(sessionId);
    }
    for (const [handoffTokenId, handoffToken] of this.ownerHandoffTokens.entries()) {
      if (handoffToken.companyId === companyId) this.ownerHandoffTokens.delete(handoffTokenId);
    }
    for (const [projectId, project] of this.projects.entries()) {
      if (project.companyId === companyId) this.projects.delete(projectId);
    }
    for (const [channelId, channel] of this.channels.entries()) {
      if (channel.companyId === companyId) this.channels.delete(channelId);
    }
    for (const [key, preference] of this.workspaceChannelPreferences.entries()) {
      if (preference.companyId === companyId) this.workspaceChannelPreferences.delete(key);
    }
    for (const [setupPlanId, setupPlan] of this.setupPlans.entries()) {
      if (setupPlan.companyId === companyId) this.setupPlans.delete(setupPlanId);
    }
    for (const [setupStepId, setupStep] of this.setupSteps.entries()) {
      if (setupStep.companyId === companyId) this.setupSteps.delete(setupStepId);
    }
    for (const [frontierId, frontier] of this.frontiers.entries()) {
      if (frontier.companyId === companyId) this.frontiers.delete(frontierId);
    }
    for (const [shardId, shard] of this.frontierShards.entries()) {
      if (shard.companyId === companyId) this.frontierShards.delete(shardId);
    }
    for (const [frontierId, coverage] of this.frontierCoverage.entries()) {
      if (coverage.companyId === companyId) this.frontierCoverage.delete(frontierId);
    }
    for (const [messageId, message] of this.channelMessages.entries()) {
      if (message.companyId === companyId) this.channelMessages.delete(messageId);
    }
    for (const [workerSessionId, workerSession] of this.workerSessions.entries()) {
      if (workerSession.companyId === companyId) this.workerSessions.delete(workerSessionId);
    }
    for (const [engineId, engine] of this.engines.entries()) {
      if (engine.companyId === companyId) this.engines.delete(engineId);
    }
    for (const [installationId, installation] of this.skills.entries()) {
      if (installation.companyId === companyId) this.skills.delete(installationId);
    }
    for (const [revisionId, revision] of this.stagedRevisions.entries()) {
      if (revision.companyId === companyId) this.stagedRevisions.delete(revisionId);
    }
    this.recoveryStates.delete(companyId);
  }
}
