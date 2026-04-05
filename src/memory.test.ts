import test from "node:test";
import assert from "node:assert/strict";
import { MemoryStore } from "./memory.js";
import type { MemoryNode } from "./contracts.js";

function node(overrides: Partial<MemoryNode> & Pick<MemoryNode, "nodeId" | "domain" | "companyId" | "title" | "body">): MemoryNode {
  const timestamp = new Date().toISOString();
  return {
    nodeId: overrides.nodeId,
    domain: overrides.domain,
    companyId: overrides.companyId,
    title: overrides.title,
    body: overrides.body,
    tags: overrides.tags || [],
    glyphs: overrides.glyphs || [],
    confidence: overrides.confidence ?? 0.9,
    workspaceId: overrides.workspaceId,
    actorId: overrides.actorId,
    taskId: overrides.taskId,
    relationshipId: overrides.relationshipId,
    workflowId: overrides.workflowId,
    createdAt: overrides.createdAt || timestamp,
    updatedAt: overrides.updatedAt || timestamp,
  };
}

test("MemoryStore retrieval prefers matching workspace and actor anchors", () => {
  const store = new MemoryStore();
  store.loadSnapshot({
    nodes: {
      c1: [
        node({
          nodeId: "other-workspace",
          companyId: "c1",
          domain: "workspace",
          workspaceId: "w2",
          title: "Other workspace",
          body: "Other workspace state",
        }),
        node({
          nodeId: "same-workspace",
          companyId: "c1",
          domain: "workspace",
          workspaceId: "w1",
          title: "Same workspace",
          body: "Same workspace state",
        }),
        node({
          nodeId: "same-actor",
          companyId: "c1",
          domain: "relationship",
          workspaceId: "w1",
          actorId: "a1",
          title: "Same actor",
          body: "Same actor state",
        }),
      ],
    },
  });

  const results = store.retrieve("c1", {
    limit: 3,
    domains: ["workspace", "relationship"],
    mustHaveDomains: ["workspace", "relationship"],
    workspaceId: "w1",
    actorId: "a1",
  });

  assert.equal(results[0]?.nodeId, "same-actor");
  assert.equal(results[1]?.nodeId, "same-workspace");
  assert.equal(results.some((entry) => entry.nodeId === "other-workspace"), false);
});

test("MemoryStore prunes old company memory by retention window", () => {
  const store = new MemoryStore();
  const oldTimestamp = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
  store.loadSnapshot({
    nodes: {
      c1: [
        node({
          nodeId: "old-node",
          companyId: "c1",
          domain: "workspace",
          title: "Old",
          body: "Old body",
          updatedAt: oldTimestamp,
          createdAt: oldTimestamp,
        }),
        node({
          nodeId: "fresh-node",
          companyId: "c1",
          domain: "workspace",
          title: "Fresh",
          body: "Fresh body",
        }),
      ],
    },
  });

  const pruned = store.pruneCompany("c1", 30);
  const remaining = store.exportCompanyState("c1");

  assert.equal(pruned.nodesPruned, 1);
  assert.deepEqual(
    remaining.nodes.map((entry) => entry.nodeId),
    ["fresh-node"]
  );
});

test("MemoryStore pages operational history by workspace, cursor, and search filters", () => {
  const store = new MemoryStore();
  store.loadSnapshot({
    nodes: {
      c2: [
        node({
          nodeId: "other-workspace",
          companyId: "c2",
          domain: "workflow",
          workspaceId: "w2",
          workflowId: "frontier-other",
          title: "Other workspace frontier",
          body: "Should stay out of the w1 history view",
          tags: ["frontier"],
          createdAt: "2026-04-04T10:00:00.000Z",
          updatedAt: "2026-04-04T10:00:00.000Z",
        }),
        node({
          nodeId: "skill-note",
          companyId: "c2",
          domain: "skill",
          workspaceId: "w1",
          title: "Starter skill installed",
          body: "Official starter skill was installed successfully",
          tags: ["starter_skill", "installed"],
          createdAt: "2026-04-04T09:00:00.000Z",
          updatedAt: "2026-04-04T09:00:00.000Z",
        }),
        node({
          nodeId: "global-note",
          companyId: "c2",
          domain: "workflow",
          title: "Recovery note",
          body: "Global recovery state returned to healthy",
          tags: ["recovery", "healthy"],
          createdAt: "2026-04-04T08:00:00.000Z",
          updatedAt: "2026-04-04T08:00:00.000Z",
        }),
        node({
          nodeId: "engine-stable",
          companyId: "c2",
          domain: "workflow",
          title: "Primary engine connected",
          body: "ChipOS verified the primary engine successfully",
          relationshipId: "engine-1",
          tags: ["engine", "connected"],
          createdAt: "2026-04-04T07:30:00.000Z",
          updatedAt: "2026-04-04T07:30:00.000Z",
        }),
        node({
          nodeId: "frontier-note",
          companyId: "c2",
          domain: "workflow",
          workspaceId: "w1",
          workflowId: "frontier-1",
          taskId: "task-frontier-1",
          relationshipId: "shard-1",
          title: "Shard review",
          body: "Need manual follow-up before bounded continuation",
          tags: ["frontier", "manual_follow_up"],
          createdAt: "2026-04-04T07:00:00.000Z",
          updatedAt: "2026-04-04T07:00:00.000Z",
        }),
        node({
          nodeId: "engine-alert",
          companyId: "c2",
          domain: "workflow",
          title: "Primary engine disconnected",
          body: "ChipOS could not keep the primary engine connected",
          relationshipId: "engine-1",
          tags: ["engine", "disconnected"],
          createdAt: "2026-04-04T06:30:00.000Z",
          updatedAt: "2026-04-04T06:30:00.000Z",
        }),
      ],
    },
  });

  const firstPage = store.page("c2", {
    workspaceId: "w1",
    limit: 2,
  });
  assert.deepEqual(
    firstPage.nodes.map((entry) => entry.nodeId),
    ["skill-note", "global-note"]
  );
  assert.equal(firstPage.hasMore, true);
  assert.equal(firstPage.nextCursor, "global-note");

  const secondPage = store.page("c2", {
    workspaceId: "w1",
    limit: 2,
    beforeNodeId: firstPage.nextCursor,
  });
  assert.deepEqual(
    secondPage.nodes.map((entry) => entry.nodeId),
    ["engine-stable", "frontier-note"]
  );
  assert.equal(secondPage.hasMore, true);

  const filtered = store.page("c2", {
    workspaceId: "w1",
    limit: 5,
    domains: ["workflow"],
    workflowId: "frontier-1",
    relationshipId: "shard-1",
    taskId: "task-frontier-1",
    tags: ["frontier", "manual_follow_up"],
    query: "task-frontier-1",
  });
  assert.deepEqual(
    filtered.nodes.map((entry) => entry.nodeId),
    ["frontier-note"]
  );

  const recentOnly = store.page("c2", {
    workspaceId: "w1",
    limit: 5,
    sinceIso: "2026-04-04T08:30:00.000Z",
  });
  assert.deepEqual(
    recentOnly.nodes.map((entry) => entry.nodeId),
    ["skill-note"]
  );

  const attentionOnly = store.page("c2", {
    workspaceId: "w1",
    limit: 5,
    statusFacet: "attention",
  });
  assert.deepEqual(
    attentionOnly.nodes.map((entry) => entry.nodeId),
    ["frontier-note", "engine-alert"]
  );

  const stableOnly = store.page("c2", {
    workspaceId: "w1",
    limit: 5,
    statusFacet: "stable",
  });
  assert.deepEqual(
    stableOnly.nodes.map((entry) => entry.nodeId),
    ["skill-note", "global-note", "engine-stable"]
  );

  assert.throws(
    () =>
      store.page("c2", {
        workspaceId: "w1",
        beforeNodeId: "missing-node",
      }),
    /Unknown memory cursor/
  );
});
