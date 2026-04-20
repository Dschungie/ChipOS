import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import {
  applyBootstrapInstallStepUpdate,
  createBootstrapInstallSnapshot,
  type BootstrapInstallStepKind,
  type BootstrapInstallerInput,
} from "./bootstrap-installer.js";
import {
  createDryRunBootstrapInstallerTransport,
  runBootstrapInstallerToBoundary,
} from "./bootstrap-installer-runner.js";
import { BootstrapInstallerCheckpointFileStore } from "./bootstrap-installer-state.js";

function validInstallerInput(
  overrides?: Partial<BootstrapInstallerInput>
): BootstrapInstallerInput {
  return {
    serverHost: "203.0.113.10",
    rootPassword: "super-secret-root",
    ownerEmail: "founder@example.com",
    ownerPassword: "long-owner-password",
    preferredLanguage: "en",
    installerFlavor: "codex",
    engineAuthMode: "account_login",
    engineAccountLabel: "founder@example.com",
    ...overrides,
  };
}

function checkpointBeforeStep(stepKind: BootstrapInstallStepKind): {
  snapshot: ReturnType<typeof createBootstrapInstallSnapshot>;
  history: Array<{
    stepId: string;
    kind: BootstrapInstallStepKind;
    status: "completed";
    summary: string;
    commandPreview: string[];
    at: string;
  }>;
} {
  const baseline = createBootstrapInstallSnapshot(validInstallerInput(), {
    createdAt: "2026-04-02T00:00:00.000Z",
  });
  let snapshot = baseline;
  const history: Array<{
    stepId: string;
    kind: BootstrapInstallStepKind;
    status: "completed";
    summary: string;
    commandPreview: string[];
    at: string;
  }> = [];
  let second = 1;

  for (const step of baseline.steps) {
    if (step.kind === stepKind) break;
    const at = `2026-04-02T00:00:${String(second).padStart(2, "0")}.000Z`;
    snapshot = applyBootstrapInstallStepUpdate(snapshot, {
      stepId: step.stepId,
      status: "completed",
      at,
    });
    history.push({
      stepId: step.stepId,
      kind: step.kind,
      status: "completed",
      summary: `${step.title} completed.`,
      commandPreview: [],
      at,
    });
    second += 1;
  }

  return { snapshot, history };
}

test("runBootstrapInstallerToBoundary advances the bootstrap plan to the 75% handoff in dry-run mode", async () => {
  const result = await runBootstrapInstallerToBoundary({
    installer: validInstallerInput(),
    transport: createDryRunBootstrapInstallerTransport(),
  });

  assert.equal(result.executedSteps.length, 17);
  assert.equal(result.checkpoint.snapshot.readyForHandoff, true);
  assert.equal(result.checkpoint.snapshot.currentPercent, 75);
  assert.equal(result.checkpoint.snapshot.primaryEngineVerified, true);
  assert.equal(result.checkpoint.snapshot.basicTaskVerified, true);
  assert.equal(result.checkpoint.transportName, "dry_run");
  assert.match(
    result.executedSteps[0]?.commandPreview[0] || "",
    /ssh root@203\.0\.113\.10/
  );
});

test("runBootstrapInstallerToBoundary redacts generated env secrets from dry-run previews", async () => {
  const result = await runBootstrapInstallerToBoundary({
    installer: validInstallerInput(),
    transport: createDryRunBootstrapInstallerTransport(),
  });
  const configureRecord = result.executedSteps.find(
    (record) => record.kind === "configure_service"
  );
  assert.ok(configureRecord);
  const renderedPreview = configureRecord.commandPreview.join("\n");

  assert.match(renderedPreview, /CHIPOS_STATE_SECRET=\[redacted\]/);
  assert.match(renderedPreview, /CHIPOS_BOOTSTRAP_API_KEY=\[redacted\]/);
  assert.doesNotMatch(renderedPreview, /chipos_bootstrap_[a-f0-9]{40}/);
  assert.doesNotMatch(renderedPreview, /CHIPOS_STATE_SECRET=[a-f0-9]{64}/);
});

test("runBootstrapInstallerToBoundary resumes from an existing checkpoint", async () => {
  const partial = await runBootstrapInstallerToBoundary({
    installer: validInstallerInput(),
    transport: createDryRunBootstrapInstallerTransport(),
    checkpoint: {
      version: 1,
      transportName: "dry_run",
      snapshot: createBootstrapInstallSnapshot(validInstallerInput(), {
        createdAt: "2026-04-02T00:00:00.000Z",
      }),
      history: [],
      updatedAt: "2026-04-02T00:00:00.000Z",
    },
    maxSteps: 5,
  });

  assert.equal(partial.checkpoint.snapshot.currentPercent, 20);
  assert.equal(partial.checkpoint.snapshot.readyForHandoff, false);

  const resumed = await runBootstrapInstallerToBoundary({
    installer: validInstallerInput(),
    transport: createDryRunBootstrapInstallerTransport(),
    checkpoint: partial.checkpoint,
  });

  assert.equal(resumed.checkpoint.snapshot.readyForHandoff, true);
  assert.equal(resumed.checkpoint.history.length, 17);
});

test("BootstrapInstallerCheckpointFileStore persists installer checkpoints across restarts", () => {
  const tempRoot = fs.mkdtempSync(
    path.join(os.tmpdir(), "chipos-bootstrap-installer-")
  );
  const filePath = path.join(tempRoot, "checkpoint.json");
  const store = new BootstrapInstallerCheckpointFileStore(filePath);
  const checkpoint = {
    version: 1 as const,
    transportName: "dry_run",
    snapshot: createBootstrapInstallSnapshot(validInstallerInput(), {
      createdAt: "2026-04-02T00:00:00.000Z",
    }),
    history: [],
    updatedAt: "2026-04-02T00:00:00.000Z",
  };

  store.save(checkpoint);
  const loaded = store.load();

  assert.equal(loaded?.version, 1);
  assert.equal(loaded?.transportName, "dry_run");
  assert.equal(loaded?.snapshot.configuration.ownerEmail, "founder@example.com");
});

test("runBootstrapInstallerToBoundary rejects checkpoints created by a different transport", async () => {
  await assert.rejects(
    () =>
      runBootstrapInstallerToBoundary({
        installer: validInstallerInput(),
        transport: createDryRunBootstrapInstallerTransport(),
        checkpoint: {
          version: 1,
          transportName: "ssh",
          snapshot: createBootstrapInstallSnapshot(validInstallerInput(), {
            createdAt: "2026-04-02T00:00:00.000Z",
          }),
          history: [],
          updatedAt: "2026-04-02T00:00:00.000Z",
        },
      }),
    /transport/i
  );
});

test("runBootstrapInstallerToBoundary stores continue guidance for partial checkpoints", async () => {
  const result = await runBootstrapInstallerToBoundary({
    installer: validInstallerInput(),
    transport: createDryRunBootstrapInstallerTransport(),
    maxSteps: 2,
  });

  assert.equal(result.checkpoint.resumeGuidance?.mode, "continue");
  assert.equal(result.checkpoint.resumeGuidance?.resumeRecommended, true);
  assert.match(
    result.checkpoint.resumeGuidance?.summary || "",
    /can continue/i
  );
});

test("runBootstrapInstallerToBoundary stores fix-then-resume guidance for founder-blocking failures", async () => {
  const result = await runBootstrapInstallerToBoundary({
    installer: validInstallerInput(),
    transport: {
      name: "ssh",
      async executeStep(stepInput) {
        return {
          status: "failed",
          summary:
            stepInput.step.kind === "validate_service_hosting"
              ? 'Bootstrap step "Validate service hosting" needs Node.js and npm on the target server before ChipOS bootstrap can continue. npm: command not found'
              : "unexpected",
          commandPreview: ["ssh root@203.0.113.10 \"command -v node\""],
          failureCategory: "founder_blocking" as const,
          stderrSnippet: "npm: command not found",
          exitCode: 127,
        };
      },
    },
    maxSteps: 5,
  });

  assert.equal(result.checkpoint.resumeGuidance?.mode, "resume_after_fix");
  assert.equal(result.checkpoint.resumeGuidance?.resumeRecommended, true);
  assert.equal(
    result.checkpoint.resumeGuidance?.failedStepKind,
    "validate_server_reachability"
  );
  assert.match(
    result.checkpoint.resumeGuidance?.founderAction || "",
    /fix the blocking bootstrap issue/i
  );
});

test("runBootstrapInstallerToBoundary stores Ubuntu upgrade guidance for compatibility failures", async () => {
  const baseline = createBootstrapInstallSnapshot(validInstallerInput(), {
    createdAt: "2026-04-02T00:00:00.000Z",
  });
  const firstStep = baseline.steps[0]!;
  const checkpointSnapshot = applyBootstrapInstallStepUpdate(baseline, {
    stepId: firstStep.stepId,
    status: "completed",
    at: "2026-04-02T00:00:01.000Z",
  });

  const result = await runBootstrapInstallerToBoundary({
    installer: validInstallerInput(),
    transport: {
      name: "ssh",
      async executeStep() {
        return {
          status: "failed",
          summary:
            'Bootstrap step "Validate Ubuntu compatibility" requires Ubuntu 22.04 or newer on the target server. Detected Ubuntu 20.04.',
          commandPreview: [
            'ssh root@203.0.113.10 ". /etc/os-release && printf \'%s %s\\n\' \\"$ID\\" \\"$VERSION_ID\\""',
          ],
          failureCategory: "founder_blocking" as const,
          stderrSnippet: "ubuntu 20.04",
          exitCode: 1,
        };
      },
    },
    checkpoint: {
      version: 1,
      transportName: "ssh",
      snapshot: checkpointSnapshot,
      history: [
        {
          stepId: firstStep.stepId,
          kind: firstStep.kind,
          status: "completed",
          summary: `${firstStep.title} completed.`,
          commandPreview: [],
          at: "2026-04-02T00:00:01.000Z",
        },
      ],
      updatedAt: "2026-04-02T00:00:01.000Z",
    },
    maxSteps: 1,
  });

  assert.equal(
    result.checkpoint.resumeGuidance?.failedStepKind,
    "validate_ubuntu_compatibility"
  );
  assert.match(
    result.checkpoint.resumeGuidance?.founderAction || "",
    /ubuntu 22\.04 or newer/i
  );
});

test("runBootstrapInstallerToBoundary stores parse-format guidance for Ubuntu compatibility failures", async () => {
  const seeded = checkpointBeforeStep("validate_ubuntu_compatibility");
  const result = await runBootstrapInstallerToBoundary({
    installer: validInstallerInput(),
    transport: {
      name: "ssh",
      async executeStep() {
        return {
          status: "failed",
          summary:
            'Bootstrap step "Validate Ubuntu compatibility" requires Ubuntu 22.04 or newer on the target server, but ChipOS could not parse distro/version output from /etc/os-release.',
          commandPreview: [
            'ssh root@203.0.113.10 ". /etc/os-release && printf \'%s %s\\n\' \\"$ID\\" \\"$VERSION_ID\\""',
          ],
          failureCategory: "founder_blocking" as const,
          stderrSnippet: "ubuntu",
          exitCode: 1,
        };
      },
    },
    checkpoint: {
      version: 1,
      transportName: "ssh",
      snapshot: seeded.snapshot,
      history: seeded.history,
      updatedAt: "2026-04-02T00:00:01.000Z",
    },
    maxSteps: 1,
  });

  assert.equal(
    result.checkpoint.resumeGuidance?.failedStepKind,
    "validate_ubuntu_compatibility"
  );
  assert.match(
    result.checkpoint.resumeGuidance?.founderAction || "",
    /\/etc\/os-release/i
  );
});

test("runBootstrapInstallerToBoundary stores parse-format guidance for Node.js version detection failures", async () => {
  const seeded = checkpointBeforeStep("validate_service_hosting");
  const result = await runBootstrapInstallerToBoundary({
    installer: validInstallerInput(),
    transport: {
      name: "ssh",
      async executeStep() {
        return {
          status: "failed",
          summary:
            'Bootstrap step "Validate service hosting" requires Node.js 22+ on the target server for ChipOS core runtime, but ChipOS could not determine the installed Node.js version.',
          commandPreview: [
            'ssh root@203.0.113.10 "command -v systemctl >/dev/null && command -v node >/dev/null && command -v npm >/dev/null && systemctl --version && node --version && npm --version"',
          ],
          failureCategory: "founder_blocking" as const,
          stderrSnippet: "systemd 255 node 22.11.0 npm 10.2.0",
          exitCode: 1,
        };
      },
    },
    checkpoint: {
      version: 1,
      transportName: "ssh",
      snapshot: seeded.snapshot,
      history: seeded.history,
      updatedAt: "2026-04-02T00:00:04.000Z",
    },
    maxSteps: 1,
  });

  assert.equal(
    result.checkpoint.resumeGuidance?.failedStepKind,
    "validate_service_hosting"
  );
  assert.match(
    result.checkpoint.resumeGuidance?.founderAction || "",
    /node --version/i
  );
});

test("runBootstrapInstallerToBoundary stores mount-point guidance for disk-validation output gaps", async () => {
  const seeded = checkpointBeforeStep("validate_core_disk_capacity");
  const result = await runBootstrapInstallerToBoundary({
    installer: validInstallerInput(),
    transport: {
      name: "ssh",
      async executeStep() {
        return {
          status: "failed",
          summary:
            'Bootstrap step "Validate core disk capacity" requires validating free disk across /, /var, and /opt, but ChipOS could not confirm required mount points in df output (missing /var, /opt).',
          commandPreview: ['ssh root@203.0.113.10 "df -Pk / /var /opt"'],
          failureCategory: "founder_blocking" as const,
          stderrSnippet: "missing /var, /opt",
          exitCode: 1,
        };
      },
    },
    checkpoint: {
      version: 1,
      transportName: "ssh",
      snapshot: seeded.snapshot,
      history: seeded.history,
      updatedAt: "2026-04-02T00:00:03.000Z",
    },
    maxSteps: 1,
  });

  assert.equal(
    result.checkpoint.resumeGuidance?.failedStepKind,
    "validate_core_disk_capacity"
  );
  assert.match(
    result.checkpoint.resumeGuidance?.founderAction || "",
    /df -Pk \/ \/var \/opt/i
  );
  assert.match(
    result.checkpoint.resumeGuidance?.founderAction || "",
    /required mount points/i
  );
});

test("runBootstrapInstallerToBoundary stores installer-machine guidance for missing rsync", async () => {
  const seeded = checkpointBeforeStep("install_core_app");
  const result = await runBootstrapInstallerToBoundary({
    installer: validInstallerInput(),
    transport: {
      name: "ssh",
      async executeStep() {
        return {
          status: "failed",
          summary:
            'Bootstrap step "Install ChipOS core" needs rsync on the installer machine for deterministic file sync bootstrap.',
          commandPreview: [
            "command -v rsync >/dev/null 2>&1",
          ],
          failureCategory: "founder_blocking" as const,
          stderrSnippet: "rsync not available",
          exitCode: 1,
        };
      },
    },
    checkpoint: {
      version: 1,
      transportName: "ssh",
      snapshot: seeded.snapshot,
      history: seeded.history,
      updatedAt: "2026-04-02T00:00:07.000Z",
    },
    maxSteps: 1,
  });

  assert.equal(result.checkpoint.resumeGuidance?.failedStepKind, "install_core_app");
  assert.match(result.checkpoint.resumeGuidance?.founderAction || "", /install `rsync`/i);
});

test("runBootstrapInstallerToBoundary stores target-server guidance for missing systemctl", async () => {
  const seeded = checkpointBeforeStep("validate_service_hosting");
  const result = await runBootstrapInstallerToBoundary({
    installer: validInstallerInput(),
    transport: {
      name: "ssh",
      async executeStep() {
        return {
          status: "failed",
          summary:
            'Bootstrap step "Validate service hosting" needs systemd/systemctl on the target server before ChipOS bootstrap can continue. systemctl: command not found',
          commandPreview: [
            'ssh root@203.0.113.10 "command -v systemctl >/dev/null && command -v node >/dev/null && command -v npm >/dev/null && systemctl --version && node --version && npm --version"',
          ],
          failureCategory: "founder_blocking" as const,
          stderrSnippet: "systemctl: command not found",
          exitCode: 127,
        };
      },
    },
    checkpoint: {
      version: 1,
      transportName: "ssh",
      snapshot: seeded.snapshot,
      history: seeded.history,
      updatedAt: "2026-04-02T00:00:04.000Z",
    },
    maxSteps: 1,
  });

  assert.equal(
    result.checkpoint.resumeGuidance?.failedStepKind,
    "validate_service_hosting"
  );
  assert.match(
    result.checkpoint.resumeGuidance?.founderAction || "",
    /systemd\/systemctl/i
  );
});

test("runBootstrapInstallerToBoundary stores installer-machine guidance for missing sshpass", async () => {
  const result = await runBootstrapInstallerToBoundary({
    installer: validInstallerInput(),
    transport: {
      name: "ssh",
      async executeStep() {
        return {
          status: "failed",
          summary:
            'Bootstrap step "Validate server reachability" needs sshpass on the installer machine for password-based SSH bootstrap.',
          commandPreview: ["command -v sshpass >/dev/null 2>&1"],
          failureCategory: "founder_blocking" as const,
          stderrSnippet: "sshpass not available",
          exitCode: 1,
        };
      },
    },
    maxSteps: 1,
  });

  assert.equal(
    result.checkpoint.resumeGuidance?.failedStepKind,
    "validate_server_reachability"
  );
  assert.match(
    result.checkpoint.resumeGuidance?.founderAction || "",
    /install `sshpass`/i
  );
});

test("runBootstrapInstallerToBoundary stores SSH reachability guidance for unknown reachability failures", async () => {
  const result = await runBootstrapInstallerToBoundary({
    installer: validInstallerInput(),
    transport: {
      name: "ssh",
      async executeStep() {
        return {
          status: "failed",
          summary:
            'Bootstrap step "Validate server reachability" could not reach the target server over SSH from the installer machine. ssh: handshake failed due to key exchange mismatch',
          commandPreview: ['ssh root@203.0.113.10 "printf \'chipos-bootstrap-ok\\n\'"'],
          failureCategory: "founder_blocking" as const,
          stderrSnippet: "ssh: handshake failed due to key exchange mismatch",
          exitCode: 255,
        };
      },
    },
    maxSteps: 1,
  });

  assert.equal(
    result.checkpoint.resumeGuidance?.failedStepKind,
    "validate_server_reachability"
  );
  assert.match(
    result.checkpoint.resumeGuidance?.founderAction || "",
    /ssh reachability from the installer machine/i
  );
});

test("runBootstrapInstallerToBoundary stores installer-machine guidance for missing local ssh client", async () => {
  const result = await runBootstrapInstallerToBoundary({
    installer: validInstallerInput(),
    transport: {
      name: "ssh",
      async executeStep() {
        return {
          status: "failed",
          summary:
            'Bootstrap step "Validate server reachability" needs the OpenSSH client (`ssh`) on the installer machine before password-based SSH bootstrap can continue. ssh: command not found',
          commandPreview: ["ssh root@203.0.113.10 \"printf 'chipos-bootstrap-ok\\n'\""],
          failureCategory: "founder_blocking" as const,
          stderrSnippet: "ssh: command not found",
          exitCode: 127,
        };
      },
    },
    maxSteps: 1,
  });

  assert.equal(
    result.checkpoint.resumeGuidance?.failedStepKind,
    "validate_server_reachability"
  );
  assert.match(
    result.checkpoint.resumeGuidance?.founderAction || "",
    /install the openssh client \(`ssh`\)/i
  );
});

test("runBootstrapInstallerToBoundary stores installer-machine guidance for missing curl", async () => {
  const seeded = checkpointBeforeStep("verify_browser_reachability");
  const result = await runBootstrapInstallerToBoundary({
    installer: validInstallerInput(),
    transport: {
      name: "ssh",
      async executeStep() {
        return {
          status: "failed",
          summary:
            'Bootstrap step "Verify browser reachability" needs curl on the installer machine to verify live ChipOS browser reachability.',
          commandPreview: [
            "command -v curl >/dev/null 2>&1",
          ],
          failureCategory: "founder_blocking" as const,
          stderrSnippet: "curl not available",
          exitCode: 1,
        };
      },
    },
    checkpoint: {
      version: 1,
      transportName: "ssh",
      snapshot: seeded.snapshot,
      history: seeded.history,
      updatedAt: "2026-04-02T00:00:11.000Z",
    },
    maxSteps: 1,
  });

  assert.equal(
    result.checkpoint.resumeGuidance?.failedStepKind,
    "verify_browser_reachability"
  );
  assert.match(
    result.checkpoint.resumeGuidance?.founderAction || "",
    /install `curl`/i
  );
});

test("runBootstrapInstallerToBoundary stores reachability guidance for browser health-check failures", async () => {
  const seeded = checkpointBeforeStep("verify_browser_reachability");
  const result = await runBootstrapInstallerToBoundary({
    installer: validInstallerInput(),
    transport: {
      name: "ssh",
      async executeStep() {
        return {
          status: "failed",
          summary:
            'Bootstrap step "Verify browser reachability" could not verify live ChipOS browser reachability from the installer machine. curl: (22) The requested URL returned error: 503',
          commandPreview: [
            "curl -fsS http://203.0.113.10:4321/health",
          ],
          failureCategory: "founder_blocking" as const,
          stderrSnippet: "curl: (22) The requested URL returned error: 503",
          exitCode: 22,
        };
      },
    },
    checkpoint: {
      version: 1,
      transportName: "ssh",
      snapshot: seeded.snapshot,
      history: seeded.history,
      updatedAt: "2026-04-02T00:00:11.000Z",
    },
    maxSteps: 1,
  });

  assert.equal(
    result.checkpoint.resumeGuidance?.failedStepKind,
    "verify_browser_reachability"
  );
  assert.match(
    result.checkpoint.resumeGuidance?.founderAction || "",
    /curl -fsS http:\/\/<server-host>:4321\/health/i
  );
});

test("runBootstrapInstallerToBoundary stores owner-hook guidance for founder-blocking bootstrap HTTP failures", async () => {
  const seeded = checkpointBeforeStep("initialize_owner_login");
  const result = await runBootstrapInstallerToBoundary({
    installer: validInstallerInput(),
    transport: {
      name: "ssh",
      async executeStep() {
        return {
          status: "failed",
          summary:
            'Bootstrap step "owner_login" failed through the ChipOS bootstrap HTTP bridge. Forbidden',
          commandPreview: [
            "hook:chipos-bootstrap-login --host 203.0.113.10 --owner founder@example.com",
          ],
          failureCategory: "founder_blocking" as const,
          stderrSnippet: "Forbidden",
          exitCode: 403,
        };
      },
    },
    checkpoint: {
      version: 1,
      transportName: "ssh",
      snapshot: seeded.snapshot,
      history: seeded.history,
      updatedAt: "2026-04-02T00:00:11.000Z",
    },
    maxSteps: 1,
  });

  assert.equal(
    result.checkpoint.resumeGuidance?.failedStepKind,
    "initialize_owner_login"
  );
  assert.match(
    result.checkpoint.resumeGuidance?.founderAction || "",
    /owner email\/password/i
  );
  assert.match(
    result.checkpoint.resumeGuidance?.founderAction || "",
    /chipos_bootstrap_api_key/i
  );
});

test("runBootstrapInstallerToBoundary stores engine-hook guidance for founder-blocking bootstrap HTTP failures", async () => {
  const seeded = checkpointBeforeStep("verify_primary_engine");
  const result = await runBootstrapInstallerToBoundary({
    installer: validInstallerInput(),
    transport: {
      name: "ssh",
      async executeStep() {
        return {
          status: "failed",
          summary:
            'Bootstrap step "engine_verify" failed through the ChipOS bootstrap HTTP bridge. Engine account mismatch',
          commandPreview: [
            "hook:chipos-bootstrap-engine-verify --host 203.0.113.10 --flavor codex",
          ],
          failureCategory: "founder_blocking" as const,
          stderrSnippet: "Engine account mismatch",
          exitCode: 409,
        };
      },
    },
    checkpoint: {
      version: 1,
      transportName: "ssh",
      snapshot: seeded.snapshot,
      history: seeded.history,
      updatedAt: "2026-04-02T00:00:11.000Z",
    },
    maxSteps: 1,
  });

  assert.equal(
    result.checkpoint.resumeGuidance?.failedStepKind,
    "verify_primary_engine"
  );
  assert.match(
    result.checkpoint.resumeGuidance?.founderAction || "",
    /primary engine auth mode and credentials/i
  );
});

test("runBootstrapInstallerToBoundary stores restart guidance for fatal failures", async () => {
  const result = await runBootstrapInstallerToBoundary({
    installer: validInstallerInput(),
    transport: {
      name: "ssh",
      async executeStep() {
        return {
          status: "failed",
          summary: "Bootstrap step failed in the SSH transport. unexpected fatal condition",
          commandPreview: ["ssh root@203.0.113.10 \"false\""],
          failureCategory: "fatal" as const,
          stderrSnippet: "unexpected fatal condition",
          exitCode: 1,
        };
      },
    },
    maxSteps: 1,
  });

  assert.equal(result.checkpoint.resumeGuidance?.mode, "restart_recommended");
  assert.equal(result.checkpoint.resumeGuidance?.resumeRecommended, false);
  assert.match(
    result.checkpoint.resumeGuidance?.founderAction || "",
    /restart bootstrap/i
  );
});

test("runBootstrapInstallerToBoundary emits intermediate checkpoints while a step is running", async () => {
  const checkpoints: Array<{
    currentStepId: string | undefined;
    firstStepStatus: string | undefined;
    historyLength: number;
  }> = [];

  const result = await runBootstrapInstallerToBoundary({
    installer: validInstallerInput(),
    transport: createDryRunBootstrapInstallerTransport(),
    maxSteps: 1,
    async onCheckpoint(checkpoint) {
      checkpoints.push({
        currentStepId: checkpoint.snapshot.currentStepId,
        firstStepStatus: checkpoint.snapshot.steps[0]?.status,
        historyLength: checkpoint.history.length,
      });
    },
  });

  assert.equal(result.checkpoint.snapshot.steps[0]?.status, "completed");
  assert.ok(checkpoints.length >= 3);
  assert.equal(checkpoints[0]?.firstStepStatus, "pending");
  assert.equal(checkpoints[1]?.firstStepStatus, "running");
  assert.equal(checkpoints[2]?.firstStepStatus, "completed");
  assert.equal(checkpoints[2]?.historyLength, 1);
});
