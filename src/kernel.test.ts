import test from "node:test";
import assert from "node:assert/strict";
import { ChipKernel } from "./kernel.js";

test("ChipKernel routes code tasks into the code app and codex lane", async () => {
  const kernel = new ChipKernel();
  const task = await kernel.handleTask({
    company: { companyId: "c1", name: "ChipOS Labs" },
    workspace: { workspaceId: "w1", companyId: "c1", name: "Core" },
    actor: { actorId: "a1", workspaceId: "w1", name: "Founder", role: "founder", isOwner: true },
    input: { text: "Fix the bug in the repo and change code for the onboarding flow." },
  });

  assert.equal(task.plan.app.appId, "code");
  assert.equal(task.plan.lane, "codex");
  assert.equal(task.status, "completed");
});

test("ChipKernel requires review for medium-risk owner-like actions from non-owners", async () => {
  const kernel = new ChipKernel();
  const task = await kernel.handleTask({
    company: { companyId: "c2", name: "ChipOS Labs" },
    workspace: { workspaceId: "w2", companyId: "c2", name: "Ops" },
    actor: { actorId: "a2", workspaceId: "w2", name: "Operator", role: "operator", isOwner: false },
    input: { text: "Send this email to all customers and publish the update." },
  });

  assert.equal(task.status, "awaiting_approval");
  assert.equal(task.plan.approvalRequired, true);
});
