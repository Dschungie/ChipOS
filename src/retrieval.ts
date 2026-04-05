import type { MemoryDomain, RetrievalPlan, RetrievalResult, TaskRequest } from "./contracts.js";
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

export function buildRetrievalPlan(request: TaskRequest, preferredLane: RetrievalPlan["preferredLane"], appId: string): RetrievalPlan {
  return {
    preferredLane,
    domains: inferDomains(request.input.text),
    anchors: {
      companyId: request.company.companyId,
      workspaceId: request.workspace.workspaceId,
      actorId: request.actor.actorId,
    },
    mustHaveDomains: ["workspace", "relationship"],
    maxNodes: preferredLane === "codex" ? 8 : 4,
    maxNeighborHops: 1,
    latencyBudgetMs: preferredLane === "inline_reflex" ? 100 : 500,
    glyphPacket: buildGlyphPacket(request, appId),
  };
}

export function executeRetrieval(memory: MemoryStore, request: TaskRequest, plan: RetrievalPlan): RetrievalResult {
  return {
    plan,
    nodes: memory.retrieve(request.company.companyId, {
      limit: plan.maxNodes,
      domains: plan.domains,
      mustHaveDomains: plan.mustHaveDomains,
      workspaceId: plan.anchors.workspaceId,
      actorId: plan.anchors.actorId,
    }),
  };
}
