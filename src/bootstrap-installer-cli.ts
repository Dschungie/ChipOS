import { readFileSync } from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";
import {
  createBootstrapInstallSnapshot,
  summarizeBootstrapInstallSnapshot,
  type BootstrapInstallerInput,
  validateBootstrapInstallerInput,
} from "./bootstrap-installer.js";
import {
  createBootstrapInstallerCheckpointReport,
  createBootstrapInstallerCheckpointReportEnvelope,
  createBootstrapInstallerPlanReportEnvelope,
} from "./bootstrap-installer-report.js";
import {
  createDryRunBootstrapInstallerTransport,
  runBootstrapInstallerToBoundary,
} from "./bootstrap-installer-runner.js";
import { createSshBootstrapInstallerTransport } from "./bootstrap-installer-ssh.js";
import { BootstrapInstallerCheckpointFileStore } from "./bootstrap-installer-state.js";

const MAX_INSTALLER_STEPS_PER_REQUEST = 100;

function printUsage(): void {
  process.stdout.write(
    [
      "Usage:",
      "  npm run installer:plan -- --example",
      "  npm run installer:plan -- --config ./installer.json",
      "  npm run installer:plan -- --config ./installer.json --run",
      "  npm run installer:plan -- --config ./installer.json --run --transport ssh",
      "  npm run installer:plan -- --config ./installer.json --resume",
      "  cat installer.json | npm run installer:plan -- --config - --json",
      "  cat installer.json | npm run installer:plan -- --config - --report-json",
      "",
      "Flags:",
      "  --example       Print an example installer config JSON.",
      "  --config <path> Read installer config from a JSON file or '-' for stdin.",
      "  --run           Execute the deterministic bootstrap plan through the selected transport.",
      "  --transport     Choose dry-run or ssh execution when --run/--resume is used.",
      "  --resume        Resume a bootstrap execution from a saved checkpoint.",
      "  --state-file    Override the checkpoint file path.",
      `  --max-steps     Stop after this many bootstrap steps (1-${MAX_INSTALLER_STEPS_PER_REQUEST}).`,
      "  --json          Print the computed bootstrap plan as JSON.",
      "  --report-json   Print a structured installer report JSON envelope for GUI use.",
    ].join("\n") + "\n"
  );
}

function exampleInput(): BootstrapInstallerInput {
  return {
    serverHost: "203.0.113.10",
    rootPassword: "replace-with-real-root-password",
    ownerEmail: "founder@example.com",
    ownerPassword: "replace-with-a-strong-owner-password",
    preferredLanguage: "en",
    installerFlavor: "codex",
    engineAuthMode: "account_login",
    engineAccountLabel: "founder@example.com",
  };
}

function parseArgs(argv: string[]): {
  configPath: string | null;
  asJson: boolean;
  reportJson: boolean;
  showExample: boolean;
  run: boolean;
  resume: boolean;
  transport: "dry-run" | "ssh";
  stateFile: string | null;
  maxSteps: number | null;
} {
  let configPath: string | null = null;
  let asJson = false;
  let reportJson = false;
  let showExample = false;
  let run = false;
  let resume = false;
  let transport: "dry-run" | "ssh" = "dry-run";
  let stateFile: string | null = null;
  let maxSteps: number | null = null;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--json") {
      asJson = true;
      continue;
    }
    if (arg === "--report-json") {
      reportJson = true;
      continue;
    }
    if (arg === "--example") {
      showExample = true;
      continue;
    }
    if (arg === "--run") {
      run = true;
      continue;
    }
    if (arg === "--resume") {
      resume = true;
      run = true;
      continue;
    }
    if (arg === "--config") {
      configPath = argv[index + 1] || null;
      index += 1;
      continue;
    }
    if (arg === "--state-file") {
      stateFile = argv[index + 1] || null;
      index += 1;
      continue;
    }
    if (arg === "--transport") {
      const selected = argv[index + 1] || "";
      if (selected !== "ssh" && selected !== "dry-run") {
        process.stderr.write("Error: --transport must be \"dry-run\" or \"ssh\".\n");
        process.exit(1);
      }
      transport = selected;
      index += 1;
      continue;
    }
    if (arg === "--max-steps") {
      const raw = argv[index + 1] || "";
      const parsed = Number(raw);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        process.stderr.write("Error: --max-steps must be a positive integer.\n");
        process.exit(1);
      }
      const normalized = Math.floor(parsed);
      if (normalized > MAX_INSTALLER_STEPS_PER_REQUEST) {
        process.stderr.write(
          `Error: --max-steps must be <= ${MAX_INSTALLER_STEPS_PER_REQUEST}.\n`
        );
        process.exit(1);
      }
      maxSteps = normalized;
      index += 1;
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      printUsage();
      process.exit(0);
    }
  }

  return {
    configPath,
    asJson,
    reportJson,
    showExample,
    run,
    resume,
    transport,
    stateFile,
    maxSteps,
  };
}

function readConfig(configPath: string): BootstrapInstallerInput {
  const raw =
    configPath === "-"
      ? readFileSync(process.stdin.fd, "utf8")
      : readFileSync(configPath, "utf8");
  try {
    return JSON.parse(raw) as BootstrapInstallerInput;
  } catch {
    throw new Error(`Invalid installer config JSON in ${configPath}.`);
  }
}

function renderTextPlan(input: BootstrapInstallerInput): string {
  const snapshot = createBootstrapInstallSnapshot(input);
  const summary = summarizeBootstrapInstallSnapshot(snapshot);
  const lines = [
    "ChipOS bootstrap installer plan",
    "",
    `Server: ${snapshot.configuration.serverHost}`,
    `Owner: ${snapshot.configuration.ownerEmail}`,
    `Language: ${snapshot.configuration.preferredLanguage}`,
    `Flavor: ${snapshot.configuration.installerFlavor}`,
    `Engine auth: ${snapshot.configuration.engineAuthMode}`,
    "",
    summary.progressLine,
    summary.founderMessage,
    summary.backgroundExpansionLine,
    "",
    "Bootstrap steps:",
    ...snapshot.steps.map(
      (step) =>
        `- [${step.progressStart}%-${step.progressEnd}%] ${step.title} (${step.phase})`
    ),
  ];
  return lines.join("\n") + "\n";
}

function renderRunSummary(
  stateFilePath: string,
  result: Awaited<ReturnType<typeof runBootstrapInstallerToBoundary>>
): string {
  const summary = summarizeBootstrapInstallSnapshot(result.checkpoint.snapshot);
  const report = createBootstrapInstallerCheckpointReport(result.checkpoint);
  const recentRecords = result.executedSteps.slice(-5);
  const lines = [
    "ChipOS bootstrap installer report",
    "",
    `Checkpoint: ${stateFilePath}`,
    `Transport: ${report.transportName}`,
    summary.progressLine,
    report.founderHeadline,
    summary.backgroundExpansionLine,
    `Completed steps: ${report.completedStepCount}/${report.totalStepCount}`,
  ];
  if (report.currentStep) {
    lines.push(`Current step: ${report.currentStep.title}`);
  }
  if (report.blockedStep) {
    lines.push(`Blocked at: ${report.blockedStep.title}`);
  }
  if (report.lastCompletedStep) {
    lines.push(`Last completed: ${report.lastCompletedStep.title}`);
  }
  lines.push(
    "",
    "Founder action:",
    `- ${report.founderAction}`
  );
  if (report.founderPreviewUrl || report.founderAccessSummary) {
    lines.push("", "Founder handoff:");
    if (report.founderPreviewUrl) {
      lines.push(`- Preview URL: ${report.founderPreviewUrl}`);
    }
    lines.push(`- Access mode: ${report.founderAccessMode.replace(/_/g, " ")}`);
    lines.push(`- Founder account: ${report.ownerEmail}`);
    lines.push(`- ${report.founderAccessSummary}`);
  }
  if (report.resumeMode === "continue" && report.resumeRecommended) {
    lines.push(
      `- Continue with the same installer config and \`--resume --state-file ${stateFilePath}\`.`
    );
  } else if (
    report.resumeMode === "resume_after_fix" &&
    report.resumeRecommended
  ) {
    lines.push(
      `- After fixing the blocker, rerun with the same installer config and \`--resume --state-file ${stateFilePath}\`.`
    );
  } else if (report.resumeMode === "restart_recommended") {
    lines.push(
      "- Restart deterministic bootstrap from a clean checkpoint once the target server state is trustworthy again."
    );
  } else if (report.resumeMode === "handoff_ready") {
    lines.push(
      "- Open the founder preview, complete live sign-in, and continue with background expansion inside the live app."
    );
  }
  lines.push(
    "",
    "Recent executed steps:",
    ...recentRecords.map((record) => {
      const commandPreview = record.commandPreview[0]
        ? ` -> ${record.commandPreview[0]}`
        : "";
      return `- ${record.kind} (${record.status})${commandPreview}`;
    })
  );
  if (report.remainingSteps.length) {
    lines.push("");
    lines.push("Remaining bootstrap steps:");
    lines.push(...report.remainingSteps.map((step) => `- ${step.title}`));
  }
  return lines.join("\n") + "\n";
}

function loadCheckpointOrExit(
  store: BootstrapInstallerCheckpointFileStore,
  resume: boolean
) {
  if (!resume) return null;
  const checkpoint = store.load();
  if (!checkpoint) {
    process.stderr.write("No bootstrap checkpoint found to resume.\n");
    process.exit(1);
  }
  return checkpoint;
}

export async function runBootstrapInstallerCli(argv: string[] = process.argv.slice(2)): Promise<void> {
  const args = parseArgs(argv);
  if (args.showExample) {
    process.stdout.write(JSON.stringify(exampleInput(), null, 2) + "\n");
    return;
  }

  if (!args.configPath) {
    printUsage();
    process.exit(1);
  }

  if (args.asJson && args.reportJson) {
    process.stderr.write("Use either --json or --report-json, not both.\n");
    process.exit(1);
  }

  const input = readConfig(args.configPath);
  const issues = validateBootstrapInstallerInput(input);
  const errors = issues.filter((issue) => issue.severity === "error");
  if (errors.length) {
    process.stderr.write(
      issues
        .map(
          (issue) =>
            `${issue.severity.toUpperCase()} ${issue.field}: ${issue.message}`
        )
        .join("\n") + "\n"
    );
    process.exit(1);
  }

  if (issues.length) {
    process.stderr.write(
      issues
        .map(
          (issue) =>
            `${issue.severity.toUpperCase()} ${issue.field}: ${issue.message}`
        )
        .join("\n") + "\n"
    );
  }

  if (args.asJson) {
    const checkpointStore = new BootstrapInstallerCheckpointFileStore(
      args.stateFile || undefined
    );
    if (args.run) {
      const transport =
        args.transport === "ssh"
          ? createSshBootstrapInstallerTransport()
          : createDryRunBootstrapInstallerTransport();
      const checkpoint = loadCheckpointOrExit(checkpointStore, args.resume);
      const result = await runBootstrapInstallerToBoundary({
        installer: input,
        transport,
        checkpoint,
        maxSteps: args.maxSteps || undefined,
      });
      checkpointStore.save(result.checkpoint);
      process.stdout.write(JSON.stringify(result.checkpoint, null, 2) + "\n");
      return;
    }
    process.stdout.write(
      JSON.stringify(createBootstrapInstallSnapshot(input), null, 2) + "\n"
    );
    return;
  }

  if (args.reportJson) {
    const checkpointStore = new BootstrapInstallerCheckpointFileStore(
      args.stateFile || undefined
    );
    if (args.run) {
      const transport =
        args.transport === "ssh"
          ? createSshBootstrapInstallerTransport()
          : createDryRunBootstrapInstallerTransport();
      const checkpoint = loadCheckpointOrExit(checkpointStore, args.resume);
      const result = await runBootstrapInstallerToBoundary({
        installer: input,
        transport,
        checkpoint,
        maxSteps: args.maxSteps || undefined,
      });
      checkpointStore.save(result.checkpoint);
      process.stdout.write(
        JSON.stringify(
          createBootstrapInstallerCheckpointReportEnvelope(result.checkpoint),
          null,
          2
        ) + "\n"
      );
      return;
    }
    process.stdout.write(
      JSON.stringify(
        createBootstrapInstallerPlanReportEnvelope(
          createBootstrapInstallSnapshot(input)
        ),
        null,
        2
      ) + "\n"
    );
    return;
  }

  if (args.run) {
    const checkpointStore = new BootstrapInstallerCheckpointFileStore(
      args.stateFile || undefined
    );
    const transport =
      args.transport === "ssh"
        ? createSshBootstrapInstallerTransport()
        : createDryRunBootstrapInstallerTransport();
    const checkpoint = loadCheckpointOrExit(checkpointStore, args.resume);
    const result = await runBootstrapInstallerToBoundary({
      installer: input,
      transport,
      checkpoint,
      maxSteps: args.maxSteps || undefined,
    });
    checkpointStore.save(result.checkpoint);
    process.stdout.write(renderRunSummary(checkpointStore.path(), result));
    return;
  }

  process.stdout.write(renderTextPlan(input));
}

function isEntrypoint(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return import.meta.url === pathToFileURL(entry).href;
  } catch {
    return false;
  }
}

if (isEntrypoint()) {
  void runBootstrapInstallerCli().catch((error) => {
    const message =
      error instanceof Error && error.message
        ? error.message
        : "Unexpected installer CLI error.";
    process.stderr.write(`${message}\n`);
    process.exit(1);
  });
}
