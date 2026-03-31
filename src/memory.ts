import type { ExperienceRecord, MemoryNode, Playbook, TaskRequest } from "./contracts.js";

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export class MemoryStore {
  private readonly nodes = new Map<string, MemoryNode[]>();
  private readonly experiences = new Map<string, ExperienceRecord[]>();
  private readonly playbooks = new Map<string, Playbook[]>();

  seedCompany(request: TaskRequest): void {
    const existing = this.nodes.get(request.company.companyId);
    if (existing?.length) return;
    const timestamp = nowIso();
    const baseNodes: MemoryNode[] = [
      {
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
      },
      {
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
      },
    ];
    this.nodes.set(request.company.companyId, baseNodes);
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

  retrieve(companyId: string, limit = 6): MemoryNode[] {
    return (this.nodes.get(companyId) || []).slice(0, limit);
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

  maybePromotePlaybook(companyId: string, appId: string, skillId: string): Playbook | null {
    const experiences = (this.experiences.get(companyId) || []).filter(
      (entry) => entry.appId === appId && entry.skillId === skillId && entry.success
    );
    if (experiences.length < 3) return null;

    const existing = (this.playbooks.get(companyId) || []).find(
      (entry) => entry.appId === appId && entry.skillId === skillId
    );
    if (existing) return existing;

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
}
