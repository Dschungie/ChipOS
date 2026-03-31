import { classifyRisk, evaluateConstitution, resolveMovement } from "./constitution.js";
import type { TaskPlan, TaskRecord, TaskRequest } from "./contracts.js";
import { MemoryStore } from "./memory.js";
import { Registry } from "./registry.js";
import { buildRetrievalPlan, executeRetrieval } from "./retrieval.js";
import { ProviderRegistry } from "./providers.js";
import { Runtime } from "./runtime.js";

function makeTaskId(): string {
  return `task_${Math.random().toString(36).slice(2, 10)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

export class ChipKernel {
  private readonly registry = new Registry();
  private readonly memory = new MemoryStore();
  private readonly providers = new ProviderRegistry();
  private readonly runtime = new Runtime(this.providers);
  private readonly tasks = new Map<string, TaskRecord>();

  getRegistry() {
    return {
      apps: this.registry.listApps(),
      skills: this.registry.listSkills(),
    };
  }

  getMemory(companyId: string) {
    return this.memory.exportCompanyState(companyId);
  }

  addMemory(companyId: string, payload: Parameters<MemoryStore["addMemory"]>[1]) {
    return this.memory.addMemory(companyId, payload);
  }

  getTask(taskId: string): TaskRecord | null {
    return this.tasks.get(taskId) || null;
  }

  async handleTask(request: TaskRequest): Promise<TaskRecord> {
    this.memory.seedCompany(request);

    const app = this.registry.resolveApp(request.input.text, request.input.requestedAppId);
    const skill = this.registry.resolveSkill(app.appId, request.input.text, request.input.requestedSkillId);
    const risk = classifyRisk(request.input.text);
    const movement = resolveMovement(request.input.text);
    const constitutional = evaluateConstitution(request, risk);
    const retrievalPlan = buildRetrievalPlan(request, skill.lanePreference || app.defaultLane, app.appId);
    const retrieval = executeRetrieval(this.memory, request, retrievalPlan);

    const plan: TaskPlan = {
      app,
      skill,
      lane: skill.lanePreference || app.defaultLane,
      risk,
      movement,
      approvalRequired: constitutional.approvalRequired,
      retrieval: retrieval.plan,
      reasonCode: constitutional.reasonCode,
    };

    const taskId = makeTaskId();
    const createdAt = nowIso();
    const baseRecord: TaskRecord = {
      taskId,
      request,
      status: constitutional.allowed ? (plan.approvalRequired ? "awaiting_approval" : "planned") : "refused",
      plan,
      retrieval,
      createdAt,
      updatedAt: createdAt,
    };
    this.tasks.set(taskId, baseRecord);

    if (!constitutional.allowed) {
      const refused: TaskRecord = {
        ...baseRecord,
        status: "refused",
        result: {
          success: false,
          summary: "This request was refused by the ChipOS constitutional guard.",
          output: constitutional.reasonCode,
          appId: app.appId,
          skillId: skill.skillId,
          lane: plan.lane,
        },
        updatedAt: nowIso(),
      };
      this.tasks.set(taskId, refused);
      return refused;
    }

    const result = await this.runtime.execute(taskId, request, plan);
    const completed: TaskRecord = {
      ...baseRecord,
      status: result.success ? "completed" : plan.approvalRequired ? "awaiting_approval" : "failed",
      result,
      updatedAt: nowIso(),
    };
    this.tasks.set(taskId, completed);

    this.memory.addExperience({
      companyId: request.company.companyId,
      workspaceId: request.workspace.workspaceId,
      actorId: request.actor.actorId,
      taskId,
      appId: app.appId,
      skillId: skill.skillId,
      lane: plan.lane,
      intent: request.input.text,
      summary: result.summary,
      success: result.success,
    });
    this.memory.maybePromotePlaybook(request.company.companyId, app.appId, skill.skillId);

    return completed;
  }
}
