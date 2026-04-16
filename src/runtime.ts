import type { ExecutionResult, RetrievalResult, TaskPlan, TaskRequest, WorkerSession } from "./contracts.js";
import type { ModelProvider, ProviderResolver } from "./providers.js";

export interface RuntimeExecutionOptions {
  candidateOverride?: ModelProvider[];
  workerSession?: WorkerSession | null;
  retrieval?: RetrievalResult | null;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseAttempts(value: string | undefined): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > 5) return 2;
  return Math.floor(parsed);
}

function parseBackoffMs(value: string | undefined): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 5000) return 150;
  return Math.floor(parsed);
}

export class Runtime {
  private readonly maxAttempts: number;
  private readonly backoffMs: number;

  constructor(private readonly providers: ProviderResolver, env: Record<string, string | undefined> = process.env) {
    this.maxAttempts = parseAttempts(env.CHIPOS_PROVIDER_MAX_ATTEMPTS);
    this.backoffMs = parseBackoffMs(env.CHIPOS_PROVIDER_BACKOFF_MS);
  }

  async execute(
    taskId: string,
    request: TaskRequest,
    plan: TaskPlan,
    options: RuntimeExecutionOptions = {}
  ): Promise<ExecutionResult> {
    if (plan.approvalRequired) {
      const waitingSummary =
        plan.executionPath === "install_official_skill"
          ? "This task is waiting for owner approval before ChipOS installs the suggested official skill."
          : plan.executionPath === "install_custom_skill"
            ? "This task is waiting for owner approval before ChipOS installs the suggested custom skill."
            : plan.executionPath === "self_modify"
              ? "This task is waiting for explicit review before ChipOS changes application or system behavior."
              : "This task is waiting for explicit review before execution.";
      return {
        success: false,
        summary: waitingSummary,
        output: "approval_required",
        appId: plan.app.appId,
        skillId: plan.skill.skillId,
        lane: plan.lane,
        operatingMode: plan.operatingMode,
      };
    }

    const providerRequest = {
      taskId,
      prompt: request.input.text,
      company: request.company,
      workspace: request.workspace,
      actor: request.actor,
      workerSessionId: options.workerSession?.workerSessionId,
      backendSessionId: options.workerSession?.backendSessionId,
      previousWorkerSessionId: options.workerSession?.previousWorkerSessionId,
      handoffSummary: options.workerSession?.handoffSummary,
      lane: plan.lane,
      dataClassification: plan.dataClassification,
      policyDecision: plan.policyDecision,
      approvedCloudVendors: plan.companyPolicy.approvedCloudVendors,
      recallNotes: options.retrieval?.recallNotes?.slice(0, 6) || [],
    };

    const candidates = options.candidateOverride?.length
      ? options.candidateOverride
      : this.providers.resolveCandidates(providerRequest);
    if (!candidates.length) {
      return {
        success: false,
        summary: `ChipOS could not complete this task through the configured ${plan.policyDecision.providerClass} provider.`,
        output: `No provider available for ${plan.policyDecision.providerClass} execution.`,
        appId: plan.app.appId,
        skillId: plan.skill.skillId,
        lane: plan.lane,
        providerClass: plan.policyDecision.providerClass,
        providerRegion: plan.policyDecision.providerRegion,
        operatingMode: plan.operatingMode,
      };
    }

    const errors: string[] = [];
    for (const provider of candidates) {
      for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
        const startedAt = Date.now();
        try {
          const response = await provider.execute(providerRequest);
          this.providers.recordExecution({
            providerId: provider.id,
            companyId: request.company.companyId,
            lane: plan.lane,
            success: true,
            latencyMs: Date.now() - startedAt,
          });
          return {
            success: true,
            summary: response.summary,
            output: response.output,
            appId: plan.app.appId,
            skillId: plan.skill.skillId,
            lane: plan.lane,
            providerClass: plan.policyDecision.providerClass,
            providerRegion: plan.policyDecision.providerRegion,
            provider: response.provider,
            model: response.model,
            backendSessionId: response.backendSessionId,
            operatingMode: plan.operatingMode,
          };
        } catch (error) {
          this.providers.recordExecution({
            providerId: provider.id,
            companyId: request.company.companyId,
            lane: plan.lane,
            success: false,
            latencyMs: Date.now() - startedAt,
          });
          const message = error instanceof Error ? error.message : "provider_execution_failed";
          errors.push(`${provider.id} attempt ${attempt}: ${message}`);
          if (attempt < this.maxAttempts) {
            await wait(this.backoffMs * attempt);
          }
        }
      }
    }

    return {
      success: false,
      summary: `ChipOS could not complete this task through the configured ${plan.policyDecision.providerClass} provider.`,
      output: errors.join("\n"),
      appId: plan.app.appId,
      skillId: plan.skill.skillId,
      lane: plan.lane,
      providerClass: plan.policyDecision.providerClass,
      providerRegion: plan.policyDecision.providerRegion,
      operatingMode: plan.operatingMode,
    };
  }
}
