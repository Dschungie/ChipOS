import crypto from "node:crypto";
import type { ExperienceRecord, MemoryDomain, MemoryNode, MemoryPage, Playbook, TaskRequest } from "./contracts.js";

function nowIso(): string {
  return new Date().toISOString();
}

function matchesStatusFacet(node: MemoryNode, facet?: "attention" | "stable"): boolean {
  if (!facet) return true;
  const tags = new Set((node.tags || []).map((tag) => String(tag || "").trim()).filter(Boolean));
  if (facet === "attention") {
    return (
      tags.has("manual_follow_up") ||
      tags.has("failed") ||
      tags.has("awaiting_approval") ||
      tags.has("recovery_required") ||
      tags.has("paused") ||
      tags.has("disconnected") ||
      tags.has("degraded") ||
      tags.has("installing")
    );
  }
  return (
    tags.has("safe_to_continue") ||
    tags.has("completed") ||
    tags.has("installed") ||
    tags.has("connected") ||
    tags.has("healthy") ||
    tags.has("rollback_available") ||
    tags.has("resumed")
  );
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(16).toString("hex")}`;
}

function isWithinRetention(dateIso: string, retentionDays: number, now = Date.now()): boolean {
  const timestamp = Date.parse(dateIso);
  if (Number.isNaN(timestamp)) return false;
  const retentionWindowMs = retentionDays * 24 * 60 * 60 * 1000;
  return now - timestamp <= retentionWindowMs;
}

function tokenize(value: string): string[] {
  return String(value || "")
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length >= 3);
}

function overlapScore(queryTokens: Set<string>, haystack: string): number {
  if (!queryTokens.size) return 0;
  const haystackTokens = new Set(tokenize(haystack));
  let overlap = 0;
  for (const token of queryTokens) {
    if (haystackTokens.has(token)) {
      overlap += 1;
    }
  }
  return overlap;
}

export class MemoryStore {
  private readonly nodes = new Map<string, MemoryNode[]>();
  private readonly experiences = new Map<string, ExperienceRecord[]>();
  private readonly playbooks = new Map<string, Playbook[]>();

  loadSnapshot(snapshot: { nodes?: Record<string, MemoryNode[]>; experiences?: Record<string, ExperienceRecord[]>; playbooks?: Record<string, Playbook[]> }): void {
    this.nodes.clear();
    this.experiences.clear();
    this.playbooks.clear();
    for (const [companyId, entries] of Object.entries(snapshot.nodes || {})) {
      this.nodes.set(companyId, [...entries]);
    }
    for (const [companyId, entries] of Object.entries(snapshot.experiences || {})) {
      this.experiences.set(companyId, [...entries]);
    }
    for (const [companyId, entries] of Object.entries(snapshot.playbooks || {})) {
      this.playbooks.set(companyId, [...entries]);
    }
  }

  exportSnapshot(): {
    nodes: Record<string, MemoryNode[]>;
    experiences: Record<string, ExperienceRecord[]>;
    playbooks: Record<string, Playbook[]>;
  } {
    return {
      nodes: Object.fromEntries(this.nodes.entries()),
      experiences: Object.fromEntries(this.experiences.entries()),
      playbooks: Object.fromEntries(this.playbooks.entries()),
    };
  }

  seedCompany(request: TaskRequest): void {
    const current = this.nodes.get(request.company.companyId) || [];
    const timestamp = nowIso();
    const hasWorkspaceProfile = current.some(
      (node) => node.domain === "workspace" && node.workspaceId === request.workspace.workspaceId
    );
    const hasActorProfile = current.some(
      (node) =>
        node.domain === "relationship" &&
        node.workspaceId === request.workspace.workspaceId &&
        node.actorId === request.actor.actorId
    );
    const additions: MemoryNode[] = [];

    if (!hasWorkspaceProfile) {
      additions.push({
        nodeId: makeId("workspace_profile"),
        domain: "workspace",
        companyId: request.company.companyId,
        workspaceId: request.workspace.workspaceId,
        title: `${request.workspace.name} operating profile`,
        body: `Workspace ${request.workspace.name} belongs to ${request.company.name}.`,
        tags: ["workspace", "profile"],
        glyphs: [],
        confidence: 0.95,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }

    if (!hasActorProfile) {
      additions.push({
        nodeId: makeId("actor_profile"),
        domain: "relationship",
        companyId: request.company.companyId,
        workspaceId: request.workspace.workspaceId,
        actorId: request.actor.actorId,
        title: `${request.actor.name} operator profile`,
        body: `${request.actor.name} acts as ${request.actor.role}${request.actor.isOwner ? " and is an owner" : ""}.`,
        tags: ["actor", "profile"],
        glyphs: [],
        confidence: 0.9,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }

    if (additions.length) {
      this.nodes.set(request.company.companyId, [...additions, ...current]);
    }
  }

  addMemory(companyId: string, node: Omit<MemoryNode, "nodeId" | "createdAt" | "updatedAt">): MemoryNode {
    const created: MemoryNode = {
      ...node,
      nodeId: makeId("memory"),
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    const current = this.nodes.get(companyId) || [];
    current.unshift(created);
    this.nodes.set(companyId, current);
    return created;
  }

  retrieve(
    companyId: string,
    options: {
      limit?: number;
      domains?: MemoryNode["domain"][];
      workspaceId?: string;
      actorId?: string;
      mustHaveDomains?: MemoryNode["domain"][];
    } = {}
  ): MemoryNode[] {
    const limit = options.limit ?? 6;
    const domainSet = new Set(options.domains || []);
    const mustHaveDomainSet = new Set(options.mustHaveDomains || []);

    return [...(this.nodes.get(companyId) || [])]
      .map((node) => ({
        node,
        score: this.scoreNode(node, domainSet, mustHaveDomainSet, options.workspaceId, options.actorId),
      }))
      .filter((entry) => entry.score > 0)
      .sort((left, right) => {
        if (right.score !== left.score) return right.score - left.score;
        return right.node.updatedAt.localeCompare(left.node.updatedAt);
      })
      .slice(0, limit)
      .map((entry) => entry.node);
  }

  page(
    companyId: string,
    options: {
      limit?: number;
      beforeNodeId?: string;
      domains?: MemoryDomain[];
      workspaceId?: string;
      workflowId?: string;
      taskId?: string;
      relationshipId?: string;
      tags?: string[];
      query?: string;
      sinceIso?: string;
      statusFacet?: "attention" | "stable";
    } = {}
  ): MemoryPage {
    const limit = Math.min(Math.max(options.limit ?? 20, 1), 100);
    const domainSet = new Set(options.domains || []);
    const tagSet = new Set((options.tags || []).map((tag) => String(tag || "").trim()).filter(Boolean));
    const query = String(options.query || "").trim().toLowerCase();
    const sinceTimestamp = options.sinceIso ? Date.parse(options.sinceIso) : Number.NaN;

    const filtered = [...(this.nodes.get(companyId) || [])]
      .filter((node) => {
        if (domainSet.size && !domainSet.has(node.domain)) return false;
        if (options.workspaceId && node.workspaceId && node.workspaceId !== options.workspaceId) return false;
        if (options.workspaceId && !node.workspaceId) {
          // Keep global company notes visible in a workspace-scoped history.
        }
        if (options.workflowId && node.workflowId !== options.workflowId) return false;
        if (options.taskId && node.taskId !== options.taskId) return false;
        if (options.relationshipId && node.relationshipId !== options.relationshipId) return false;
        if (tagSet.size) {
          const nodeTags = new Set((node.tags || []).map((tag) => String(tag || "").trim()).filter(Boolean));
          for (const tag of tagSet) {
            if (!nodeTags.has(tag)) return false;
          }
        }
        if (query) {
          const haystack = [
            node.title || "",
            node.body || "",
            ...(node.tags || []),
            node.workflowId || "",
            node.relationshipId || "",
            node.taskId || "",
          ]
            .join(" ")
            .toLowerCase();
          if (!haystack.includes(query)) return false;
        }
        if (!Number.isNaN(sinceTimestamp)) {
          const nodeTimestamp = Date.parse(String(node.updatedAt || node.createdAt || ""));
          if (Number.isNaN(nodeTimestamp) || nodeTimestamp < sinceTimestamp) return false;
        }
        if (!matchesStatusFacet(node, options.statusFacet)) return false;
        return true;
      })
      .sort((left, right) => {
        return (
          String(right.updatedAt || right.createdAt || "").localeCompare(String(left.updatedAt || left.createdAt || "")) ||
          String(right.nodeId || "").localeCompare(String(left.nodeId || ""))
        );
      });

    let startIndex = 0;
    if (options.beforeNodeId) {
      const cursorIndex = filtered.findIndex((node) => node.nodeId === options.beforeNodeId);
      if (cursorIndex < 0) {
        throw new Error("Unknown memory cursor");
      }
      startIndex = cursorIndex + 1;
    }

    const nodes = filtered.slice(startIndex, startIndex + limit);
    const hasMore = startIndex + limit < filtered.length;
    return {
      nodes,
      nextCursor: hasMore && nodes.length ? nodes[nodes.length - 1]!.nodeId : undefined,
      hasMore,
      totalMatching: filtered.length,
    };
  }

  addExperience(record: Omit<ExperienceRecord, "experienceId" | "createdAt" | "promotedToPlaybook">): ExperienceRecord {
    const created: ExperienceRecord = {
      ...record,
      experienceId: makeId("exp"),
      promotedToPlaybook: false,
      createdAt: nowIso(),
    };
    const current = this.experiences.get(record.companyId) || [];
    current.unshift(created);
    this.experiences.set(record.companyId, current);
    return created;
  }

  retrieveExperiences(
    companyId: string,
    options: {
      limit?: number;
      workspaceId?: string;
      actorId?: string;
      appId?: string;
      skillId?: string;
      query?: string;
    } = {}
  ): ExperienceRecord[] {
    const limit = Math.min(Math.max(options.limit ?? 3, 1), 20);
    const queryTokens = new Set(tokenize(options.query || ""));
    return [...(this.experiences.get(companyId) || [])]
      .map((entry) => ({
        entry,
        score: this.scoreExperience(entry, options, queryTokens),
      }))
      .filter((entry) => entry.score > 0)
      .sort((left, right) => {
        if (right.score !== left.score) return right.score - left.score;
        return right.entry.createdAt.localeCompare(left.entry.createdAt);
      })
      .slice(0, limit)
      .map((entry) => entry.entry);
  }

  retrievePlaybooks(
    companyId: string,
    options: {
      limit?: number;
      appId?: string;
      skillId?: string;
      query?: string;
    } = {}
  ): Playbook[] {
    const limit = Math.min(Math.max(options.limit ?? 2, 1), 10);
    const queryTokens = new Set(tokenize(options.query || ""));
    return [...(this.playbooks.get(companyId) || [])]
      .map((entry) => ({
        entry,
        score: this.scorePlaybook(entry, options, queryTokens),
      }))
      .filter((entry) => entry.score > 0)
      .sort((left, right) => {
        if (right.score !== left.score) return right.score - left.score;
        return right.entry.createdAt.localeCompare(left.entry.createdAt);
      })
      .slice(0, limit)
      .map((entry) => entry.entry);
  }

  maybePromotePlaybook(companyId: string, appId: string, skillId: string): Playbook | null {
    const experiences = (this.experiences.get(companyId) || []).filter(
      (entry) => entry.appId === appId && entry.skillId === skillId && entry.success
    );
    if (experiences.length < 3) return null;

    const existing = (this.playbooks.get(companyId) || []).find(
      (entry) => entry.appId === appId && entry.skillId === skillId
    );
    if (existing) return null;

    const playbook: Playbook = {
      playbookId: makeId("playbook"),
      companyId,
      appId,
      skillId,
      title: `${appId}.${skillId} promoted playbook`,
      pattern: `Repeated successful ${skillId} executions for ${appId}. Use this as a preferred operating pattern before inventing a fresh path.`,
      sourceExperienceIds: experiences.slice(0, 3).map((entry) => entry.experienceId),
      createdAt: nowIso(),
    };
    const current = this.playbooks.get(companyId) || [];
    current.unshift(playbook);
    this.playbooks.set(companyId, current);
    experiences.slice(0, 3).forEach((entry) => {
      entry.promotedToPlaybook = true;
    });
    return playbook;
  }

  exportCompanyState(companyId: string): { nodes: MemoryNode[]; experiences: ExperienceRecord[]; playbooks: Playbook[] } {
    return {
      nodes: [...(this.nodes.get(companyId) || [])],
      experiences: [...(this.experiences.get(companyId) || [])],
      playbooks: [...(this.playbooks.get(companyId) || [])],
    };
  }

  pruneCompany(companyId: string, retentionDays: number): {
    nodesPruned: number;
    experiencesPruned: number;
    playbooksPruned: number;
  } {
    const now = Date.now();
    const nodes = this.nodes.get(companyId) || [];
    const experiences = this.experiences.get(companyId) || [];
    const playbooks = this.playbooks.get(companyId) || [];

    const keptNodes = nodes.filter((entry) => isWithinRetention(entry.updatedAt || entry.createdAt, retentionDays, now));
    const keptExperiences = experiences.filter((entry) => isWithinRetention(entry.createdAt, retentionDays, now));
    const keptPlaybooks = playbooks.filter((entry) => isWithinRetention(entry.createdAt, retentionDays, now));

    this.nodes.set(companyId, keptNodes);
    this.experiences.set(companyId, keptExperiences);
    this.playbooks.set(companyId, keptPlaybooks);

    return {
      nodesPruned: nodes.length - keptNodes.length,
      experiencesPruned: experiences.length - keptExperiences.length,
      playbooksPruned: playbooks.length - keptPlaybooks.length,
    };
  }

  deleteCompany(companyId: string): void {
    this.nodes.delete(companyId);
    this.experiences.delete(companyId);
    this.playbooks.delete(companyId);
  }

  private scoreNode(
    node: MemoryNode,
    domains: Set<MemoryNode["domain"]>,
    mustHaveDomains: Set<MemoryNode["domain"]>,
    workspaceId?: string,
    actorId?: string
  ): number {
    let score = 0;

    if (!workspaceId && !actorId && domains.size === 0 && mustHaveDomains.size === 0) {
      return 1;
    }

    if (workspaceId && node.workspaceId === workspaceId) {
      score += 4;
    } else if (workspaceId && node.workspaceId && node.workspaceId !== workspaceId) {
      score -= 3;
    }

    if (actorId && node.actorId === actorId) {
      score += 3;
    } else if (actorId && node.actorId && node.actorId !== actorId) {
      score -= 1;
    }

    if (domains.has(node.domain)) {
      score += 2;
    }

    if (mustHaveDomains.has(node.domain)) {
      score += 1;
    }

    if (!node.workspaceId) {
      score += 0.5;
    }

    return score;
  }

  private scoreExperience(
    entry: ExperienceRecord,
    options: {
      workspaceId?: string;
      actorId?: string;
      appId?: string;
      skillId?: string;
      query?: string;
    },
    queryTokens: Set<string>
  ): number {
    let score = 0;

    if (options.workspaceId && entry.workspaceId === options.workspaceId) {
      score += 3;
    } else if (options.workspaceId && entry.workspaceId !== options.workspaceId) {
      score -= 2;
    }

    if (options.actorId && entry.actorId === options.actorId) {
      score += 1.5;
    }

    if (options.appId && entry.appId === options.appId) {
      score += 4;
    } else if (options.appId) {
      score -= 2;
    }

    if (options.skillId && entry.skillId === options.skillId) {
      score += 5;
    } else if (options.skillId) {
      score -= 2;
    }

    score += entry.success ? 1 : 0.25;
    score += Math.min(3, overlapScore(queryTokens, `${entry.intent} ${entry.summary}`));

    const ageMs = Math.max(0, Date.now() - Date.parse(entry.createdAt));
    const ageDays = ageMs / (24 * 60 * 60 * 1000);
    if (ageDays <= 1) score += 1;
    else if (ageDays <= 7) score += 0.5;

    return score;
  }

  private scorePlaybook(
    entry: Playbook,
    options: {
      appId?: string;
      skillId?: string;
      query?: string;
    },
    queryTokens: Set<string>
  ): number {
    let score = 0;

    if (options.appId && entry.appId === options.appId) {
      score += 4;
    } else if (options.appId) {
      score -= 2;
    }

    if (options.skillId && entry.skillId === options.skillId) {
      score += 5;
    } else if (options.skillId) {
      score -= 2;
    }

    score += Math.min(3, overlapScore(queryTokens, `${entry.title} ${entry.pattern}`));
    return score;
  }
}
