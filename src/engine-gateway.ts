import { spawn, spawnSync } from "node:child_process";
import type {
  EngineVerificationResult,
  InstallerFlavor,
  LaneName,
  ProviderClass,
  ProviderRequest,
  ProviderResponse,
} from "./contracts.js";
import type { ModelProvider } from "./providers.js";

type EnvSource = Record<string, string | undefined>;

const ACCOUNT_GATEWAY_TIMEOUT_MS = 30_000;
const ALL_LANES: LaneName[] = [
  "inline_reflex",
  "local_fast",
  "local_strong",
  "workflow_tool",
  "codex",
  "local_model",
];

export interface EngineGatewayRunInput {
  installerFlavor: InstallerFlavor;
  action: "verify" | "execute";
  command: string;
  timeoutMs?: number;
  engineId?: string;
  companyId?: string;
  accountLabel?: string;
  backendSessionId?: string;
  previousWorkerSessionId?: string;
  handoffSummary?: string;
  request?: ProviderRequest;
}

export interface EngineGatewayRunResult {
  ok?: boolean;
  connected?: boolean;
  accountLabel?: string;
  model?: string;
  summary?: string;
  output?: string;
  reason?: string;
  backendSessionId?: string;
}

export type EngineGatewayRunner = (input: EngineGatewayRunInput) => Promise<EngineGatewayRunResult>;

export interface AccountLoginEngineVerificationInput {
  installerFlavor: InstallerFlavor;
  companyId?: string;
  accountLabel?: string;
  env?: EnvSource;
  gatewayRunner?: EngineGatewayRunner;
}

export interface ManagedAccountEngineProviderInput {
  engineId: string;
  installerFlavor: InstallerFlavor;
  accountLabel?: string;
  env?: EnvSource;
  gatewayRunner?: EngineGatewayRunner;
}

function nowIso(): string {
  return new Date().toISOString();
}

function gatewayVendor(installerFlavor: InstallerFlavor): string {
  return installerFlavor === "claude" ? "anthropic" : "openai";
}

function gatewayLabel(installerFlavor: InstallerFlavor): string {
  return installerFlavor === "claude" ? "Claude Code" : "Codex";
}

function defaultGatewayModel(installerFlavor: InstallerFlavor): string {
  return installerFlavor === "claude" ? "claude_account_gateway" : "codex_account_gateway";
}

function gatewayCommandKey(installerFlavor: InstallerFlavor): string {
  return installerFlavor === "claude"
    ? "CHIPOS_CLAUDE_ACCOUNT_GATEWAY_COMMAND"
    : "CHIPOS_CODEX_ACCOUNT_GATEWAY_COMMAND";
}

function cliCommandName(installerFlavor: InstallerFlavor): string {
  return installerFlavor === "claude" ? "claude" : "codex";
}

function commandExists(command: string, env: EnvSource): boolean {
  const result = spawnSync("sh", ["-lc", `command -v ${command}`], {
    encoding: "utf8",
    env: {
      ...process.env,
      ...env,
    },
    timeout: 1000,
  });
  return result.status === 0 && Boolean(String(result.stdout || "").trim());
}

function resolveGatewayCommand(installerFlavor: InstallerFlavor, env: EnvSource): string | null {
  const command = String(env[gatewayCommandKey(installerFlavor)] || "").trim();
  return command || null;
}

export interface EngineCliPathStatus {
  installerFlavor: InstallerFlavor;
  cliCommand: string;
  cliDetected: boolean;
  gatewayConfigured: boolean;
}

export function detectEngineCliPathStatus(
  installerFlavor: InstallerFlavor,
  envInput?: EnvSource
): EngineCliPathStatus {
  const env = envInput || process.env;
  const cliCommand = cliCommandName(installerFlavor);
  return {
    installerFlavor,
    cliCommand,
    cliDetected: commandExists(cliCommand, env),
    gatewayConfigured: Boolean(resolveGatewayCommand(installerFlavor, env)),
  };
}

function parseTimeoutMs(installerFlavor: InstallerFlavor, env: EnvSource): number {
  const flavorKey =
    installerFlavor === "claude"
      ? "CHIPOS_CLAUDE_ACCOUNT_GATEWAY_TIMEOUT_MS"
      : "CHIPOS_CODEX_ACCOUNT_GATEWAY_TIMEOUT_MS";
  const parsed = Number(env[flavorKey] || env.CHIPOS_ACCOUNT_GATEWAY_TIMEOUT_MS);
  if (!Number.isFinite(parsed) || parsed < 1000 || parsed > 300_000) {
    return ACCOUNT_GATEWAY_TIMEOUT_MS;
  }
  return Math.floor(parsed);
}

function parseGatewayResult(stdout: string): EngineGatewayRunResult {
  const trimmed = stdout.trim();
  if (!trimmed) return {};
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (typeof parsed === "string") {
      return { output: parsed };
    }
    if (!parsed || typeof parsed !== "object") {
      return { output: trimmed };
    }
    const record = parsed as Record<string, unknown>;
    return {
      ok: typeof record.ok === "boolean" ? record.ok : undefined,
      connected: typeof record.connected === "boolean" ? record.connected : undefined,
      accountLabel: typeof record.accountLabel === "string" ? record.accountLabel : undefined,
      model: typeof record.model === "string" ? record.model : undefined,
      summary: typeof record.summary === "string" ? record.summary : undefined,
      output: typeof record.output === "string" ? record.output : undefined,
      reason: typeof record.reason === "string" ? record.reason : undefined,
      backendSessionId: typeof record.backendSessionId === "string" ? record.backendSessionId : undefined,
    };
  } catch {
    return { output: trimmed };
  }
}

export const shellEngineGatewayRunner: EngineGatewayRunner = (input) =>
  new Promise<EngineGatewayRunResult>((resolve, reject) => {
    const fullCommand = `${input.command} ${input.action}`;
    const child = spawn(fullCommand, {
      shell: true,
      stdio: ["pipe", "pipe", "pipe"],
      env: {
        ...process.env,
        CHIPOS_ENGINE_GATEWAY_ACTION: input.action,
        CHIPOS_ENGINE_INSTALLER_FLAVOR: input.installerFlavor,
      },
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;

    const timeoutMs = input.timeoutMs || ACCOUNT_GATEWAY_TIMEOUT_MS;
    const timeout = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timeout);
      if (timedOut) {
        reject(new Error(`${gatewayLabel(input.installerFlavor)} gateway timed out after ${timeoutMs}ms.`));
        return;
      }
      if (code !== 0) {
        reject(
          new Error(
            stderr.trim() ||
              stdout.trim() ||
              `${gatewayLabel(input.installerFlavor)} gateway exited with code ${code}.`
          )
        );
        return;
      }
      const parsed = parseGatewayResult(stdout);
      if (parsed.ok === false || parsed.connected === false) {
        reject(
          new Error(
            parsed.reason ||
              `${gatewayLabel(input.installerFlavor)} subscription login is not connected on this server.`
          )
        );
        return;
      }
      resolve(parsed);
    });

    child.stdin.end(
      JSON.stringify({
        action: input.action,
        installerFlavor: input.installerFlavor,
        engineId: input.engineId,
        companyId: input.companyId,
        accountLabel: input.accountLabel,
        backendSessionId: input.backendSessionId,
        previousWorkerSessionId: input.previousWorkerSessionId,
        handoffSummary: input.handoffSummary,
        request: input.request,
      })
    );
  });

export async function verifyAccountLoginEngineConnection(
  input: AccountLoginEngineVerificationInput
): Promise<EngineVerificationResult> {
  const env = input.env || process.env;
  const command = resolveGatewayCommand(input.installerFlavor, env);
  if (!command) {
    throw new Error(
      `No ${gatewayLabel(input.installerFlavor)} account gateway is configured on this server.`
    );
  }
  const runner = input.gatewayRunner || shellEngineGatewayRunner;
  const result = await runner({
    installerFlavor: input.installerFlavor,
    action: "verify",
    command,
    timeoutMs: parseTimeoutMs(input.installerFlavor, env),
    companyId: input.companyId,
    accountLabel: input.accountLabel,
  });

  return {
    installerFlavor: input.installerFlavor,
    vendor: gatewayVendor(input.installerFlavor),
    model: result.model || defaultGatewayModel(input.installerFlavor),
    checkedAt: nowIso(),
    output: result.output || "ENGINE_OK",
    accountLabel: result.accountLabel || input.accountLabel,
  };
}

class ManagedAccountLoginProvider implements ModelProvider {
  readonly id: string;
  readonly vendor: string;
  readonly providerClass: ProviderClass = "cloud";
  readonly region = "global";
  readonly supportedLanes = [...ALL_LANES];
  readonly capabilities: Array<"general" | "reasoning" | "coding"> = ["general", "reasoning", "coding"];
  readonly priority = 100;

  constructor(
    private readonly input: {
      engineId: string;
      installerFlavor: InstallerFlavor;
      command: string;
      timeoutMs: number;
      accountLabel?: string;
      runner: EngineGatewayRunner;
    }
  ) {
    this.id = `managed-account-${input.engineId}`;
    this.vendor = gatewayVendor(input.installerFlavor);
  }

  supports(request: ProviderRequest): boolean {
    if (request.policyDecision.providerClass !== "cloud") return false;
    if (!this.supportedLanes.includes(request.lane)) return false;
    if (!request.approvedCloudVendors.length) return true;
    return request.approvedCloudVendors.includes(this.vendor) || request.approvedCloudVendors.includes(this.id);
  }

  async execute(request: ProviderRequest): Promise<ProviderResponse> {
    const result = await this.input.runner({
      installerFlavor: this.input.installerFlavor,
      action: "execute",
      command: this.input.command,
      timeoutMs: this.input.timeoutMs,
      engineId: this.input.engineId,
      companyId: request.company.companyId,
      accountLabel: this.input.accountLabel,
      backendSessionId: request.backendSessionId,
      previousWorkerSessionId: request.previousWorkerSessionId,
      handoffSummary: request.handoffSummary,
      request,
    });
    return {
      provider: this.id,
      model: result.model || defaultGatewayModel(this.input.installerFlavor),
      summary:
        result.summary ||
        `Executed through the installed ${gatewayLabel(this.input.installerFlavor)} subscription gateway for ${request.company.name}.`,
      output: result.output || "",
      backendSessionId: result.backendSessionId || request.backendSessionId,
    };
  }
}

export function buildManagedAccountLoginProvider(input: ManagedAccountEngineProviderInput): ModelProvider {
  const env = input.env || process.env;
  const command = resolveGatewayCommand(input.installerFlavor, env);
  if (!command) {
    throw new Error(
      `No ${gatewayLabel(input.installerFlavor)} account gateway is configured on this server.`
    );
  }
  return new ManagedAccountLoginProvider({
    engineId: input.engineId,
    installerFlavor: input.installerFlavor,
    command,
    timeoutMs: parseTimeoutMs(input.installerFlavor, env),
    accountLabel: input.accountLabel,
    runner: input.gatewayRunner || shellEngineGatewayRunner,
  });
}
