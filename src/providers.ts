import type { ProviderRequest, ProviderResponse } from "./contracts.js";

export interface ModelProvider {
  id: string;
  supportsLane(lane: string): boolean;
  execute(request: ProviderRequest): Promise<ProviderResponse>;
}

class MockStrategistProvider implements ModelProvider {
  id = "mock-strategist";

  supportsLane(): boolean {
    return true;
  }

  async execute(request: ProviderRequest): Promise<ProviderResponse> {
    const lower = request.prompt.toLowerCase();
    const tone = request.actor.isOwner ? "owner-led" : "operator-led";
    return {
      provider: this.id,
      model: request.lane === "codex" ? "mock-coder" : "mock-ops",
      summary: lower.includes("code")
        ? `Prepared a controlled code-change plan for ${request.company.name}.`
        : `Prepared a governed ${tone} response for ${request.company.name}.`,
      output: `Task ${request.taskId} for ${request.company.name} in ${request.workspace.name} was processed through ${request.lane}. Prompt: ${request.prompt}`,
    };
  }
}

export class ProviderRegistry {
  private readonly providers: ModelProvider[];

  constructor() {
    this.providers = [new MockStrategistProvider()];
  }

  resolve(lane: string): ModelProvider {
    const provider = this.providers.find((entry) => entry.supportsLane(lane));
    if (!provider) throw new Error(`No provider available for lane ${lane}`);
    return provider;
  }
}
