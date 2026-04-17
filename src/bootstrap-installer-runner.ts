import {
  applyBootstrapInstallStepUpdate,
  createBootstrapInstallSnapshot,
  type BootstrapInstallerInput,
  type BootstrapInstallSnapshot,
  type BootstrapInstallStep,
  type BootstrapInstallStepStatus,
} from "./bootstrap-installer.js";
import {
  bootstrapInstallerServicePort,
  buildBootstrapInstallerCommandPlans,
} from "./bootstrap-installer-commands.js";
import type {
  BootstrapInstallerCheckpoint,
  BootstrapInstallerExecutionRecord,
  BootstrapInstallerResumeGuidance,
} from "./bootstrap-installer-state.js";

export type BootstrapInstallFailureCategory =
  | "transient"
  | "founder_blocking"
  | "fatal";

export interface BootstrapInstallerTransportResult {
  status: Extract<BootstrapInstallStepStatus, "completed" | "failed" | "skipped">;
  summary: string;
  commandPreview: string[];
  failureCategory?: BootstrapInstallFailureCategory;
  exitCode?: number | null;
  stderrSnippet?: string;
}

export interface BootstrapInstallerTransport {
  name: string;
  executeStep(input: {
    installer: BootstrapInstallerInput;
    snapshot: BootstrapInstallSnapshot;
    step: BootstrapInstallStep;
  }): Promise<BootstrapInstallerTransportResult>;
}

export interface BootstrapInstallerRunInput {
  installer: BootstrapInstallerInput;
  transport: BootstrapInstallerTransport;
  checkpoint?: BootstrapInstallerCheckpoint | null;
  maxSteps?: number;
  at?: string;
  onCheckpoint?: (checkpoint: BootstrapInstallerCheckpoint) => void | Promise<void>;
}

export interface BootstrapInstallerRunResult {
  checkpoint: BootstrapInstallerCheckpoint;
  executedSteps: BootstrapInstallerExecutionRecord[];
}

function nowIso(): string {
  return new Date().toISOString();
}

async function emitCheckpoint(
  callback: BootstrapInstallerRunInput["onCheckpoint"],
  checkpoint: BootstrapInstallerCheckpoint
): Promise<void> {
  if (!callback) return;
  await callback(checkpoint);
}

function nextBootstrapStep(snapshot: BootstrapInstallSnapshot): BootstrapInstallStep | null {
  return (
    snapshot.steps.find(
      (step) => step.status === "pending" || step.status === "failed"
    ) || null
  );
}

function founderActionForFailedRecord(
  record: BootstrapInstallerExecutionRecord
): string {
  const snippet = [record.summary || "", record.stderrSnippet || ""]
    .join(" ")
    .trim()
    .toLowerCase();
  if (/needs sshpass on the installer machine|sshpass not available/.test(snippet)) {
    return "Install `sshpass` on the installer machine, then resume bootstrap from this checkpoint.";
  }
  if (/openssh client \(`ssh`\)|needs the openssh client|ssh: command not found/.test(snippet)) {
    return "Install the OpenSSH client (`ssh`) on the installer machine, then resume bootstrap from this checkpoint.";
  }
  if (/needs rsync on the installer machine|rsync not available/.test(snippet)) {
    return "Install `rsync` on the installer machine, then resume bootstrap from this checkpoint.";
  }
  if (/needs curl on the installer machine|curl not available/.test(snippet)) {
    return "Install `curl` on the installer machine, then resume bootstrap from this checkpoint.";
  }
  if (
    record.kind === "validate_server_reachability" &&
    /could not reach the target server over ssh|validate server reachability|ssh bootstrap/.test(
      snippet
    )
  ) {
    return "Check the server host/IP, SSH reachability from the installer machine, and root credentials, then resume bootstrap.";
  }
  if (
    record.kind === "validate_ubuntu_compatibility" &&
    /could not parse distro\/version output|could not parse ubuntu version|\/etc\/os-release/.test(
      snippet
    )
  ) {
    return "Check `/etc/os-release` on the target server and ensure `ID` and `VERSION_ID` are present (for example `ubuntu` and `22.04`), then resume bootstrap.";
  }
  if (
    record.kind === "validate_core_disk_capacity" &&
    /required mount points|missing \/var|missing \/opt|could not confirm required mount points/.test(
      snippet
    )
  ) {
    return "Run `df -Pk / /var /opt` on the target server and ensure all required mount points (`/`, `/var`, `/opt`) are present in the output, then resume bootstrap.";
  }
  if (
    record.kind === "validate_core_disk_capacity" &&
    /could not parse free disk availability|df output/.test(snippet)
  ) {
    return "Run `df -Pk / /var /opt` on the target server and confirm it returns numeric `Available` values, then resume bootstrap.";
  }
  if (
    record.kind === "validate_core_memory_capacity" &&
    /could not parse memory capacity|could not parse total memory|free -m/.test(
      snippet
    )
  ) {
    return "Run `free -m` on the target server and confirm the `Mem:` row reports total memory, then resume bootstrap.";
  }
  if (
    record.kind === "validate_service_hosting" &&
    /could not determine the installed node\.js version/.test(snippet)
  ) {
    return "Run `node --version` on the target server and ensure it prints a semantic version like `v22.11.0` (with npm available), then resume bootstrap.";
  }
  if (
    record.kind === "validate_ubuntu_compatibility" &&
    /ubuntu 22\.04 or newer|detected ubuntu|detected debian|requires ubuntu/.test(
      snippet
    )
  ) {
    return "Upgrade the target server to Ubuntu 22.04 or newer, then resume bootstrap from this checkpoint.";
  }
  if (
    record.kind === "validate_core_disk_capacity" &&
    /free disk|disk.*gib|requires at least/.test(snippet)
  ) {
    return "Free at least 4 GiB disk across /, /var, and /opt on the target server, then resume bootstrap from this checkpoint.";
  }
  if (
    record.kind === "validate_core_memory_capacity" &&
    /memory|ram|requires at least/.test(snippet)
  ) {
    return "Increase target server memory to at least 2048 MB (or move ChipOS to a larger server), then resume bootstrap.";
  }
  if (
    (record.kind === "validate_service_hosting" ||
      record.kind === "install_core_app") &&
    /node\.js and npm|npm: command not found|node: command not found/.test(snippet)
  ) {
    return "Install Node.js and npm on the target server, then resume bootstrap from this checkpoint.";
  }
  if (
    (record.kind === "validate_service_hosting" ||
      record.kind === "start_service") &&
    /systemd\/systemctl|systemctl: command not found|command -v systemctl/.test(
      snippet
    )
  ) {
    return "Install and enable systemd/systemctl on the target server (or use a supported Ubuntu image), then resume bootstrap.";
  }
  if (
    record.kind === "validate_service_hosting" &&
    /node\.js 22\+|detected node\.js v/.test(snippet)
  ) {
    return "Upgrade Node.js to version 22 or newer on the target server, then resume bootstrap.";
  }
  if (
    record.kind === "install_core_app" &&
    /build the chipos core|npm err!|missing script: build|module not found|tsc: command not found|error ts\d+/.test(
      snippet
    )
  ) {
    return "Fix the ChipOS build prerequisites or source tree on the target server, then resume bootstrap from this checkpoint.";
  }
  if (
    record.kind === "start_service" &&
    /could not start the chipos service cleanly|failed because the control process exited|systemctl status|journalctl/.test(
      snippet
    )
  ) {
    return "Inspect `systemctl status chipos` and `journalctl -u chipos` on the target server, fix the service issue, then resume bootstrap.";
  }
  if (
    record.kind === "verify_browser_reachability" &&
    /browser reachability|could not verify live chipos|health|curl/i.test(snippet)
  ) {
    return `Verify the ChipOS health endpoint from the installer machine (\`curl -fsS http://<server-host>:${bootstrapInstallerServicePort()}/health\`), then fix DNS/firewall/port routing as needed and resume bootstrap.`;
  }
  if (
    record.failureCategory === "founder_blocking" &&
    (record.kind === "create_owner_account" ||
      record.kind === "store_owner_language" ||
      record.kind === "initialize_owner_login")
  ) {
    return "Verify owner email/password in installer input and confirm bootstrap auth context in `/etc/chipos/chipos.env` (`CHIPOS_BOOTSTRAP_API_KEY` and `CHIPOS_BOOTSTRAP_COMPANY_ID`), then resume bootstrap.";
  }
  if (
    record.failureCategory === "founder_blocking" &&
    (record.kind === "connect_primary_engine" ||
      record.kind === "verify_primary_engine")
  ) {
    return "Verify primary engine auth mode and credentials in installer input (account label or API key), then resume bootstrap.";
  }
  if (
    record.failureCategory === "founder_blocking" &&
    record.kind === "verify_basic_task_execution"
  ) {
    return "Confirm ChipOS service health plus owner and engine bootstrap state, then resume bootstrap.";
  }
  if (record.failureCategory === "transient") {
    return "Wait for the server or network issue to clear, then resume bootstrap from this checkpoint.";
  }
  if (record.failureCategory === "founder_blocking") {
    return "Fix the blocking bootstrap issue on the target server, then resume from this checkpoint.";
  }
  return "Inspect the last failed bootstrap step before resuming. If the target server state is unclear, restart bootstrap from a clean checkpoint.";
}

function deriveResumeGuidance(
  snapshot: BootstrapInstallSnapshot,
  history: BootstrapInstallerExecutionRecord[]
): BootstrapInstallerResumeGuidance {
  if (snapshot.readyForHandoff) {
    return {
      mode: "handoff_ready",
      resumeRecommended: false,
      summary:
        "Deterministic bootstrap reached the 75% founder handoff and ChipOS is ready for live founder sign-in plus governed in-app expansion.",
      founderAction:
        "Open the founder preview in the browser, sign in as the owner, and let ChipOS continue its remaining governed expansion inside the live app.",
    };
  }

  const lastRecord = history[history.length - 1] || null;
  if (snapshot.status === "failed" && lastRecord) {
    const restartRecommended = lastRecord.failureCategory === "fatal";
    return {
      mode: restartRecommended ? "restart_recommended" : "resume_after_fix",
      resumeRecommended: !restartRecommended,
      failedStepId: lastRecord.stepId,
      failedStepKind: lastRecord.kind,
      failureCategory: lastRecord.failureCategory,
      summary: lastRecord.summary,
      founderAction: founderActionForFailedRecord(lastRecord),
    };
  }

  const nextStep = nextBootstrapStep(snapshot);
  if (nextStep) {
    return {
      mode: "continue",
      resumeRecommended: true,
      summary: `Bootstrap can continue from "${nextStep.title}".`,
      founderAction:
        "Resume deterministic bootstrap from this checkpoint to keep moving toward the 75% founder handoff.",
    };
  }

  return {
    mode: "continue",
    resumeRecommended: true,
    summary: "Bootstrap checkpoint is ready to continue.",
    founderAction:
      "Resume deterministic bootstrap from this checkpoint to continue toward founder handoff.",
  };
}

export function createDryRunBootstrapInstallerTransport(): BootstrapInstallerTransport {
  return {
    name: "dry_run",
    async executeStep(input) {
      const commands = buildBootstrapInstallerCommandPlans(
        input.step,
        input.installer
      ).map((plan) => plan.preview);
      return {
        status: "completed",
        summary:
          commands.length > 0
            ? `Dry run prepared ${commands.length} deterministic bootstrap command${commands.length === 1 ? "" : "s"}.`
            : "Dry run marked the bootstrap step as complete.",
        commandPreview: commands,
      };
    },
  };
}

export async function runBootstrapInstallerToBoundary(
  input: BootstrapInstallerRunInput
): Promise<BootstrapInstallerRunResult> {
  const startedAt = input.at || nowIso();
  if (
    input.checkpoint &&
    input.checkpoint.transportName !== input.transport.name
  ) {
    throw new Error(
      `Cannot resume bootstrap installer checkpoint for transport ${input.checkpoint.transportName} with ${input.transport.name}.`
    );
  }
  let checkpoint: BootstrapInstallerCheckpoint = input.checkpoint || {
    version: 1,
    transportName: input.transport.name,
    snapshot: createBootstrapInstallSnapshot(input.installer, {
      createdAt: startedAt,
    }),
    history: [],
    resumeGuidance: undefined,
    updatedAt: startedAt,
  };
  checkpoint = {
    ...checkpoint,
    resumeGuidance: deriveResumeGuidance(
      checkpoint.snapshot,
      checkpoint.history
    ),
  };
  await emitCheckpoint(input.onCheckpoint, checkpoint);

  const stepLimit = input.maxSteps && input.maxSteps > 0 ? input.maxSteps : Infinity;
  const executedSteps: BootstrapInstallerExecutionRecord[] = [];
  let remaining = stepLimit;

  while (
    remaining > 0 &&
    checkpoint.snapshot.status !== "failed" &&
    !checkpoint.snapshot.readyForHandoff
  ) {
    const step = nextBootstrapStep(checkpoint.snapshot);
    if (!step) break;
    const runningAt = nowIso();
    let snapshot = applyBootstrapInstallStepUpdate(checkpoint.snapshot, {
      stepId: step.stepId,
      status: "running",
      at: runningAt,
    });
    checkpoint = {
      version: 1,
      transportName: input.transport.name,
      snapshot,
      history: checkpoint.history.slice(),
      resumeGuidance: deriveResumeGuidance(snapshot, checkpoint.history),
      updatedAt: runningAt,
    };
    await emitCheckpoint(input.onCheckpoint, checkpoint);
    const result = await input.transport.executeStep({
      installer: input.installer,
      snapshot,
      step,
    });
    const finishedAt = nowIso();
    snapshot = applyBootstrapInstallStepUpdate(snapshot, {
      stepId: step.stepId,
      status: result.status,
      at: finishedAt,
      errorSummary: result.status === "failed" ? result.summary : undefined,
    });
    const record: BootstrapInstallerExecutionRecord = {
      stepId: step.stepId,
      kind: step.kind,
      status: result.status,
      summary: result.summary,
      commandPreview: result.commandPreview.slice(),
      failureCategory: result.failureCategory,
      exitCode: result.exitCode,
      stderrSnippet: result.stderrSnippet,
      at: finishedAt,
    };
    checkpoint = {
      version: 1,
      transportName: input.transport.name,
      snapshot,
      history: checkpoint.history.concat([record]),
      resumeGuidance: deriveResumeGuidance(
        snapshot,
        checkpoint.history.concat([record])
      ),
      updatedAt: finishedAt,
    };
    await emitCheckpoint(input.onCheckpoint, checkpoint);
    executedSteps.push(record);
    remaining -= 1;
    if (result.status === "failed") break;
  }

  return {
    checkpoint,
    executedSteps,
  };
}
