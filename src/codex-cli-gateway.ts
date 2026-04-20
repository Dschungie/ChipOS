import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { EngineGatewayRunInput, EngineGatewayRunResult } from "./engine-gateway.js";

const DEFAULT_CODEX_TIMEOUT_MS = 30_000;
const MAX_CAPTURED_OUTPUT_CHARS = 20_000;

export interface CodexCliGatewayOptions {
  codexCommand?: string;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
}

interface CodexCliRunResult {
  code: number | null;
  stdout: string;
  stderr: string;
  output: string;
  timedOut: boolean;
}

function clampTimeoutMs(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1000 || parsed > 300_000) {
    return DEFAULT_CODEX_TIMEOUT_MS;
  }
  return Math.floor(parsed);
}

export function sanitizeCodexGatewayText(value: string): string {
  return value
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, "[redacted-api-key]")
    .replace(/AKIA[0-9A-Z]{16}/g, "[redacted-access-key]")
    .replace(/(?<label>api[_-]?key|token|secret|password)\s*[:=]\s*[^ \n\r\t]+/gi, "$<label>=[redacted]")
    .slice(0, MAX_CAPTURED_OUTPUT_CHARS);
}

function trimForGateway(value: string): string {
  return sanitizeCodexGatewayText(value.trim()).slice(0, MAX_CAPTURED_OUTPUT_CHARS);
}

function promptForGatewayInput(input: EngineGatewayRunInput): string {
  if (input.action === "verify") {
    return [
      "You are verifying that this installed Codex CLI account can be used by ChipOS as a primary engine gateway.",
      "Do not edit files. Do not run shell commands. Reply with exactly this marker and nothing else:",
      "ENGINE_OK",
    ].join("\n");
  }

  const request = input.request;
  if (!request) {
    return "ChipOS asked the Codex CLI gateway to execute, but no provider request was supplied. Explain that the request is incomplete.";
  }

  const lines = [
    "You are the Codex CLI account gateway for ChipOS.",
    "Use this account path only as a thinking and response engine. Do not edit files or run shell commands from this gateway.",
    `Company: ${request.company.name} (${request.company.companyId})`,
    `Workspace: ${request.workspace.name} (${request.workspace.workspaceId})`,
    `Actor: ${request.actor.name} (${request.actor.role})`,
    `Lane: ${request.lane}`,
    `Data classification: ${request.dataClassification}`,
  ];
  if (input.handoffSummary || request.handoffSummary) {
    lines.push(`Handoff summary: ${input.handoffSummary || request.handoffSummary}`);
  }
  if (request.recallNotes?.length) {
    lines.push("Relevant recall notes:");
    for (const note of request.recallNotes.slice(0, 8)) {
      lines.push(`- ${note}`);
    }
  }
  lines.push("Owner request:");
  lines.push(request.prompt);
  return lines.join("\n");
}

async function runCodexExec(prompt: string, options: CodexCliGatewayOptions): Promise<CodexCliRunResult> {
  const env = options.env || process.env;
  const codexCommand = options.codexCommand || env.CHIPOS_CODEX_CLI_COMMAND || "codex";
  const timeoutMs = clampTimeoutMs(options.timeoutMs || env.CHIPOS_CODEX_CLI_TIMEOUT_MS);
  const tempDir = await mkdtemp(join(tmpdir(), "chipos-codex-gateway-"));
  const outputFile = join(tempDir, "last-message.txt");
  const args = [
    "exec",
    "--skip-git-repo-check",
    "--ephemeral",
    "--color",
    "never",
    "--sandbox",
    "read-only",
    "--output-last-message",
    outputFile,
  ];

  const model = env.CHIPOS_CODEX_CLI_MODEL;
  if (model) {
    args.push("--model", model);
  }
  const profile = env.CHIPOS_CODEX_CLI_PROFILE;
  if (profile) {
    args.push("--profile", profile);
  }
  args.push("-");

  return await new Promise<CodexCliRunResult>((resolvePromise) => {
    const child = spawn(codexCommand, args, {
      cwd: options.cwd || env.CHIPOS_CODEX_CLI_CWD || process.cwd(),
      env,
      shell: false,
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;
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
      void rm(tempDir, { recursive: true, force: true });
      resolvePromise({
        code: 1,
        stdout,
        stderr: error.message,
        output: "",
        timedOut,
      });
    });
    child.on("close", (code) => {
      clearTimeout(timeout);
      void (async () => {
        let output = "";
        try {
          output = await readFile(outputFile, "utf8");
        } catch {
          output = stdout;
        }
        await rm(tempDir, { recursive: true, force: true });
        resolvePromise({
          code,
          stdout,
          stderr,
          output,
          timedOut,
        });
      })();
    });

    child.stdin.end(prompt);
  });
}

function failureReason(result: CodexCliRunResult): string {
  if (result.timedOut) {
    return "Codex CLI gateway timed out before account verification completed.";
  }
  const stderr = trimForGateway(result.stderr);
  const stdout = trimForGateway(result.stdout);
  if (stderr) return stderr;
  if (stdout) return stdout;
  return `Codex CLI gateway exited with code ${result.code ?? "unknown"}.`;
}

export async function runCodexCliGateway(
  input: EngineGatewayRunInput,
  options: CodexCliGatewayOptions = {}
): Promise<EngineGatewayRunResult> {
  const prompt = promptForGatewayInput(input);
  const result = await runCodexExec(prompt, {
    ...options,
    timeoutMs: options.timeoutMs || input.timeoutMs,
  });

  if (result.code !== 0 || result.timedOut) {
    return {
      ok: false,
      connected: false,
      reason: failureReason(result),
    };
  }

  const output = trimForGateway(result.output || result.stdout);
  if (input.action === "verify") {
    if (!output.includes("ENGINE_OK")) {
      return {
        ok: false,
        connected: false,
        reason: "Codex CLI ran, but did not return the expected ENGINE_OK verification marker.",
      };
    }
    return {
      ok: true,
      connected: true,
      model: "codex_cli_account_gateway",
      output: "ENGINE_OK",
    };
  }

  return {
    ok: true,
    model: "codex_cli_account_gateway",
    summary: "Executed through the authenticated Codex CLI account gateway.",
    output,
    backendSessionId: input.backendSessionId,
  };
}

async function readStdin(): Promise<string> {
  return await new Promise((resolvePromise, reject) => {
    let input = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
      input += String(chunk);
    });
    process.stdin.on("end", () => resolvePromise(input));
    process.stdin.on("error", reject);
  });
}

async function main(): Promise<void> {
  const action = (process.argv[2] || process.env.CHIPOS_ENGINE_GATEWAY_ACTION || "").trim();
  if (action !== "verify" && action !== "execute") {
    throw new Error("Codex CLI gateway action must be verify or execute.");
  }
  const rawInput = await readStdin();
  const parsed = JSON.parse(rawInput || "{}") as EngineGatewayRunInput;
  const result = await runCodexCliGateway({
    ...parsed,
    action,
    installerFlavor: "codex",
    command: parsed.command || "",
  });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : "";
if (import.meta.url === invokedPath) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${sanitizeCodexGatewayText(message)}\n`);
    process.exitCode = 1;
  });
}
