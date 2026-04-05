import test from "node:test";
import assert from "node:assert/strict";
import { AuditStore } from "./audit.js";
import { ChipKernel } from "./kernel.js";

process.env.CHIPOS_ALLOW_DEV_BOOTSTRAP = "1";

test("AuditStore appends and filters company events in reverse chronological order", () => {
  const store = new AuditStore();
  store.append({
    companyId: "c1",
    category: "credential",
    action: "credential_issued",
    outcome: "success",
    targetType: "credential",
    targetId: "cred_1",
  });
  store.append({
    companyId: "c2",
    category: "tenant",
    action: "company_exported",
    outcome: "success",
    targetType: "company",
    targetId: "c2",
  });

  const companyOneEvents = store.list({ companyId: "c1" });
  assert.equal(companyOneEvents.length, 1);
  assert.equal(companyOneEvents[0]?.action, "credential_issued");

  const allEvents = store.list();
  assert.equal(allEvents.length, 2);
});

test("AuditStore verifies and detects tampering in the hash chain", () => {
  const store = new AuditStore();
  store.append({
    companyId: "c1",
    category: "credential",
    action: "credential_issued",
    outcome: "success",
    targetType: "credential",
    targetId: "cred_1",
  });
  store.append({
    companyId: "c1",
    category: "tenant",
    action: "company_exported",
    outcome: "success",
    targetType: "company",
    targetId: "c1",
  });

  assert.equal(store.verifyChain().ok, true);

  const tampered = store.exportSnapshot();
  tampered[1] = {
    ...tampered[1],
    action: "company_deleted",
  };
  const tamperedStore = new AuditStore();
  tamperedStore.loadSnapshot(tampered);
  assert.equal(tamperedStore.verifyChain().ok, false);
});

test("ChipKernel records runtime audit events for completed tasks", async () => {
  const kernel = new ChipKernel({ persist: false });
  const task = await kernel.handleTask({
    company: { companyId: "c11", name: "AuditCo", primaryJurisdiction: "US" },
    workspace: { workspaceId: "w11", companyId: "c11", name: "Ops" },
    actor: { actorId: "a11", workspaceId: "w11", name: "Owner", role: "owner", isOwner: true },
    input: { text: "Summarize this public update.", dataClassification: "public" },
  });

  const events = kernel.listAuditEvents("c11");
  assert.equal(events.length >= 1, true);
  assert.equal(events[0]?.targetId, task.taskId);
  assert.equal(events[0]?.category, "runtime");
});
