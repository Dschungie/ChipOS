import type { ExecutionResult, TaskPlan, TaskRequest } from "./contracts.js";
import { ProviderRegistry } from "./providers.js";

export class Runtime {
  constructor(private readonly providers: ProviderRegistry) {}

  async execute(taskId: string, request: TaskRequest, plan: TaskPlan): Promise<ExecutionResult> {
    if (plan.approvalRequired) {
      return {
        success: false,
        summary: "This task is waiting for explicit review before execution.",
        output: "approval_required",
        appId: plan.app.appId,
        skillId: plan.skill.skillId,
        lane: plan.lane,
      };
    }

    const provider = this.providers.resolve(plan.lane);
    const response = await provider.execute({
      taskId,
      prompt: request.input.text,
      company: request.company,
      workspace: request.workspace,
      actor: request.actor,
      lane: plan.lane,
    });

    return {
      success: true,
      summary: response.summary,
      output: response.output,
      appId: plan.app.appId,
      skillId: plan.skill.skillId,
      lane: plan.lane,
      provider: response.provider,
      model: response.model,
    };
  }
}
