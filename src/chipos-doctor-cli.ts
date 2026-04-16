import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import process from "node:process";
import { detectSetupEnvironment } from "./setup.js";
import {
  type BootstrapInstallerInput,
  validateBootstrapInstallerInput,
} from "./bootstrap-installer.js";

function commandAvailable(command: string, args: string[] = ["--version"]): boolean {
  try {
    const result = spawnSync(command, args, {
      stdio: "ignore",
      timeout: 1500,
    });
    return result.status === 0;
  } catch {
    return false;
  }
}

function parseArgs(argv: string[]): { configPath: string | null; asJson: boolean } {
  let configPath: string | null = null;
  let asJson = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--config") {
      configPath = argv[index + 1] || null;
      index += 1;
      continue;
    }
    if (arg === "--json") {
      asJson = true;
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      process.stdout.write(
        [
          "Usage:",
          "  npm run doctor",
          "  npm run doctor -- --config ./installer.json",
          "  npm run doctor -- --config ./installer.json --json",
          "",
          "ChipOS doctor reports the current local runtime/setup posture and can also validate a bootstrap config file.",
        ].join("\n") + "\n"
      );
      process.exit(0);
    }
  }

  return { configPath, asJson };
}

function readBootstrapConfig(configPath: string): BootstrapInstallerInput {
  const raw =
    configPath === "-"
      ? readFileSync(process.stdin.fd, "utf8")
      : readFileSync(configPath, "utf8");
  try {
    return JSON.parse(raw) as BootstrapInstallerInput;
  } catch {
    throw new Error(`Invalid bootstrap config JSON in ${configPath}.`);
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const setupEnvironment = detectSetupEnvironment({
    env: process.env,
    engines: [],
    officialSkillPackages: [],
  });

  const report = {
    host: {
      platform: os.platform(),
      release: os.release(),
      arch: os.arch(),
      nodeVersion: process.version,
      npmAvailable: commandAvailable("npm"),
      gitAvailable: setupEnvironment.gitAvailable,
      systemctlAvailable: commandAvailable("systemctl"),
      ollamaAvailable: commandAvailable("ollama"),
    },
    localExecution: {
      runtimeStatus: setupEnvironment.localRuntimeStatus,
      localFastStatus: setupEnvironment.localSmallModelStatus,
      localStrongStatus: setupEnvironment.localStrongModelStatus,
      runtimeAvailable: setupEnvironment.localRuntimeAvailable,
      localFastReady: setupEnvironment.localSmallModelReady,
      localStrongReady: setupEnvironment.localStrongModelReady,
    },
    bootstrapConfig:
      args.configPath
        ? (() => {
            const input = readBootstrapConfig(args.configPath);
            const issues = validateBootstrapInstallerInput(input);
            return {
              configPath: args.configPath,
              valid: !issues.some((issue) => issue.severity === "error"),
              issues,
              summary: {
                serverHost: input.serverHost,
                ownerEmail: input.ownerEmail,
                preferredLanguage: input.preferredLanguage,
                installerFlavor: input.installerFlavor,
                engineAuthMode: input.engineAuthMode,
              },
            };
          })()
        : null,
  };

  if (args.asJson) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
    return;
  }

  const lines = [
    "ChipOS doctor",
    "",
    "Host:",
    `- Platform: ${report.host.platform} ${report.host.release} (${report.host.arch})`,
    `- Node: ${report.host.nodeVersion}`,
    `- npm available: ${report.host.npmAvailable ? "yes" : "no"}`,
    `- Git available: ${report.host.gitAvailable ? "yes" : "no"}`,
    `- systemctl available: ${report.host.systemctlAvailable ? "yes" : "no"}`,
    `- Ollama available: ${report.host.ollamaAvailable ? "yes" : "no"}`,
    "",
    "Local execution:",
    `- Runtime: ${report.localExecution.runtimeStatus}`,
    `- Local fast: ${report.localExecution.localFastStatus}`,
    `- Local strong: ${report.localExecution.localStrongStatus}`,
  ];

  if (report.bootstrapConfig) {
    lines.push("");
    lines.push("Bootstrap config:");
    lines.push(`- Config path: ${report.bootstrapConfig.configPath}`);
    lines.push(`- Valid: ${report.bootstrapConfig.valid ? "yes" : "no"}`);
    lines.push(`- Server: ${report.bootstrapConfig.summary.serverHost}`);
    lines.push(`- Owner: ${report.bootstrapConfig.summary.ownerEmail}`);
    lines.push(`- Flavor: ${report.bootstrapConfig.summary.installerFlavor}`);
    lines.push(`- Engine auth: ${report.bootstrapConfig.summary.engineAuthMode}`);
    if (report.bootstrapConfig.issues.length) {
      lines.push("- Issues:");
      for (const issue of report.bootstrapConfig.issues) {
        lines.push(`  - ${issue.severity.toUpperCase()} ${issue.field}: ${issue.message}`);
      }
    }
  }

  process.stdout.write(lines.join("\n") + "\n");
}

void main().catch((error) => {
  const message =
    error instanceof Error && error.message
      ? error.message
      : "Unexpected ChipOS doctor CLI error.";
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
