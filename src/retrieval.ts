import type { ExperienceRecord, MemoryDomain, Playbook, RetrievalPlan, RetrievalResult, TaskRequest } from "./contracts.js";
import { buildGlyphPacket } from "./glyphs.js";
import { MemoryStore } from "./memory.js";

function inferDomains(text: string): MemoryDomain[] {
  const normalized = text.toLowerCase();
  const domains: MemoryDomain[] = ["workspace", "relationship"];
  if (normalized.includes("contract")) domains.push("workflow");
  if (normalized.includes("repeat") || normalized.includes("again")) domains.push("experience");
  if (normalized.includes("browser") || normalized.includes("site")) domains.push("site");
  return Array.from(new Set(domains));
}

function truncate(value: string, maxLength = 140): string {
  const normalized = String(value || "").trim().replace(/\s+/g, " ");
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, Math.max(0, maxLength - 3)).trim()}...`;
}

function buildRecallNotes(input: {
  nodes: RetrievalResult["nodes"];
  experiences: ExperienceRecord[];
  playbooks: Playbook[];
}): string[] {
  const notes: string[] = [];

  for (const playbook of input.playbooks.slice(0, 2)) {
    notes.push(`Promoted playbook for ${playbook.appId}.${playbook.skillId}: ${truncate(playbook.pattern)}`);
  }

  for (const experience of input.experiences.slice(0, 3)) {
    notes.push(
      `${experience.success ? "Recent success" : "Recent failure"} for ${experience.appId}.${experience.skillId}: ${truncate(
        experience.summary || experience.intent
      )}`
    );
  }

  for (const node of input.nodes.slice(0, 3)) {
    notes.push(`Memory ${node.domain}: ${truncate(node.title || node.body)}`);
  }

  return Array.from(new Set(notes.filter(Boolean))).slice(0, 6);
}

export function buildRetrievalPlan(
  request: TaskRequest,
  preferredLane: RetrievalPlan["preferredLane"],
  appId: string,
  skillId?: string
): RetrievalPlan {
  return {
    preferredLane,
    domains: inferDomains(request.input.text),
    anchors: {
      companyId: request.company.companyId,
      workspaceId: request.workspace.workspaceId,
      actorId: request.actor.actorId,
      appId,
      ...(skillId ? { skillId } : {}),
    },
    mustHaveDomains: ["workspace", "relationship"],
    maxNodes: preferredLane === "codex" ? 8 : 4,
    experienceLimit: preferredLane === "codex" ? 4 : 2,
    playbookLimit: preferredLane === "codex" ? 2 : 1,
    maxNeighborHops: 1,
    latencyBudgetMs: preferredLane === "inline_reflex" ? 100 : 500,
    glyphPacket: buildGlyphPacket(request, appId),
  };
}

export function executeRetrieval(memory: MemoryStore, request: TaskRequest, plan: RetrievalPlan): RetrievalResult {
  const nodes = memory.retrieve(request.company.companyId, {
    limit: plan.maxNodes,
    domains: plan.domains,
    mustHaveDomains: plan.mustHaveDomains,
    workspaceId: plan.anchors.workspaceId,
    actorId: plan.anchors.actorId,
  });
  const experiences = memory.retrieveExperiences(request.company.companyId, {
    limit: plan.experienceLimit,
    workspaceId: plan.anchors.workspaceId,
    actorId: plan.anchors.actorId,
    appId: plan.anchors.appId,
    skillId: plan.anchors.skillId,
    query: request.input.text,
  });
  const playbooks = memory.retrievePlaybooks(request.company.companyId, {
    limit: plan.playbookLimit,
    appId: plan.anchors.appId,
    skillId: plan.anchors.skillId,
    query: request.input.text,
  });
  return {
    plan,
    nodes,
    experiences,
    playbooks,
    recallNotes: buildRecallNotes({
      nodes,
      experiences,
      playbooks,
    }),
  };
}
