import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  bootstrapInstallerServicePort,
  buildBootstrapInstallerCommandPlans,
  deriveBootstrapInstallerApiKey,
  deriveBootstrapInstallerCompanyId,
  deriveBootstrapInstallerCompanyName,
  deriveBootstrapInstallerWorkspaceId,
  type BootstrapInstallerCommandPlan,
} from "./bootstrap-installer-commands.js";
import type {
  BootstrapInstallerInput,
  BootstrapInstallStep,
} from "./bootstrap-installer.js";
import type {
  BootstrapInstallFailureCategory,
  BootstrapInstallerTransport,
  BootstrapInstallerTransportResult,
} from "./bootstrap-installer-runner.js";

const execFileAsync = promisify(execFile);
const MIN_BOOTSTRAP_DISK_KB = 4 * 1024 * 1024; // 4 GiB
const MIN_BOOTSTRAP_MEMORY_MB = 2048; // 2 GiB
const MIN_BOOTSTRAP_NODE_MAJOR = 22;
const REQUIRED_BOOTSTRAP_DISK_MOUNT_POINTS = ["/", "/var", "/opt"] as const;

export interface BootstrapInstallerShellResult {
  code: number | null;
  stdout: string;
  stderr: string;
  signal?: NodeJS.Signals | null;
  timedOut?: boolean;
}

export type BootstrapInstallerShellRunner = (input: {
  command: string;
  timeoutMs: number;
}) => Promise<BootstrapInstallerShellResult>;

export interface BootstrapInstallerSshTransportOptions {
  shellRunner?: BootstrapInstallerShellRunner;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  strictHostKeyChecking?: "accept-new" | "yes" | "no";
}

function shellEscape(value: string): string {
  if (!value.length) return "''";
  return `'${value.replace(/'/g, `'\"'\"'`)}'`;
}

function outputSnippet(result: BootstrapInstallerShellResult): string {
  const joined = [result.stderr, result.stdout]
    .filter((value) => Boolean(value && value.trim()))
    .join("\n")
    .trim();
  if (!joined) return "";
  return joined.slice(0, 400);
}

function combinedOutput(result: BootstrapInstallerShellResult): string {
  return [result.stdout, result.stderr]
    .filter((value) => Boolean(value && value.trim()))
    .join("\n")
    .trim();
}

function parseUbuntuVersion(version: string): { major: number; minor: number } | null {
  const match = version.trim().match(/^(\d+)(?:\.(\d+))?/);
  if (!match) return null;
  const major = Number.parseInt(match[1] || "", 10);
  const minor = Number.parseInt(match[2] || "0", 10);
  if (!Number.isFinite(major) || !Number.isFinite(minor)) return null;
  return { major, minor };
}

function formatGiBFromKilobytes(kilobytes: number): string {
  const gib = kilobytes / (1024 * 1024);
  return `${Math.max(0, gib).toFixed(1)} GiB`;
}

function validateSuccessfulPrerequisiteStep(
  step: BootstrapInstallStep,
  result: BootstrapInstallerShellResult
): {
  summary: string;
  failureCategory: BootstrapInstallFailureCategory;
  stderrSnippet: string;
} | null {
  const snippet = outputSnippet(result);
  const combined = combinedOutput(result);
  const parseFailureSnippet =
    snippet || combined.slice(0, 400) || "no prerequisite output returned";
  const lines = combined
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (step.kind === "validate_ubuntu_compatibility") {
    const distroVersionLine =
      lines.find((line) => /^([a-z0-9._-]+)\s+([0-9][0-9.]*)$/i.test(line)) || "";
    const match = distroVersionLine.match(/^([a-z0-9._-]+)\s+([0-9][0-9.]*)$/i);
    if (!match) {
      return {
        summary: `Bootstrap step "${step.title}" requires Ubuntu 22.04 or newer on the target server, but ChipOS could not parse distro/version output from /etc/os-release.`,
        failureCategory: "founder_blocking",
        stderrSnippet: parseFailureSnippet,
      };
    }
    const distro = String(match[1] || "").toLowerCase();
    const version = String(match[2] || "");
    const parsedVersion = parseUbuntuVersion(version);
    if (!parsedVersion) {
      return {
        summary: `Bootstrap step "${step.title}" requires Ubuntu 22.04 or newer on the target server, but ChipOS could not parse Ubuntu version "${version}".`,
        failureCategory: "founder_blocking",
        stderrSnippet: parseFailureSnippet,
      };
    }
    if (distro !== "ubuntu") {
      return {
        summary: `Bootstrap step "${step.title}" requires Ubuntu 22.04 or newer on the target server. Detected ${distro} ${version}.`,
        failureCategory: "founder_blocking",
        stderrSnippet: snippet || `${distro} ${version}`,
      };
    }
    if (
      parsedVersion &&
      (parsedVersion.major < 22 ||
        (parsedVersion.major === 22 && parsedVersion.minor < 4))
    ) {
      return {
        summary: `Bootstrap step "${step.title}" requires Ubuntu 22.04 or newer on the target server. Detected Ubuntu ${version}.`,
        failureCategory: "founder_blocking",
        stderrSnippet: snippet || `ubuntu ${version}`,
      };
    }
    return null;
  }

  if (step.kind === "validate_core_disk_capacity") {
    const availabilityRows = lines
      .filter((line) => !/^filesystem/i.test(line))
      .map((line) => line.split(/\s+/))
      .filter((parts) => parts.length >= 4)
      .map((parts) => {
        const availableKb = Number.parseInt(parts[3] || "", 10);
        const mountPoint = parts[parts.length - 1] || "";
        return { availableKb, mountPoint };
      })
      .filter((row) => Number.isFinite(row.availableKb) && row.mountPoint.length > 0);
    if (availabilityRows.length === 0) {
      return {
        summary: `Bootstrap step "${step.title}" requires at least ${formatGiBFromKilobytes(
          MIN_BOOTSTRAP_DISK_KB
        )} free disk across /, /var, and /opt for ChipOS core install, but ChipOS could not parse free disk availability from df output.`,
        failureCategory: "founder_blocking",
        stderrSnippet: parseFailureSnippet,
      };
    }
    const availabilityByMountPoint = new Map<string, number>();
    for (const row of availabilityRows) {
      if (!availabilityByMountPoint.has(row.mountPoint)) {
        availabilityByMountPoint.set(row.mountPoint, row.availableKb);
      }
    }
    const missingMountPoints = REQUIRED_BOOTSTRAP_DISK_MOUNT_POINTS.filter(
      (mountPoint) => !availabilityByMountPoint.has(mountPoint)
    );
    if (missingMountPoints.length > 0) {
      return {
        summary: `Bootstrap step "${step.title}" requires validating free disk across /, /var, and /opt, but ChipOS could not confirm required mount points in df output (missing ${missingMountPoints.join(", ")}).`,
        failureCategory: "founder_blocking",
        stderrSnippet: parseFailureSnippet,
      };
    }
    const minAvailableKb = Math.min(
      ...REQUIRED_BOOTSTRAP_DISK_MOUNT_POINTS.map(
        (mountPoint) => availabilityByMountPoint.get(mountPoint) || 0
      )
    );
    if (minAvailableKb < MIN_BOOTSTRAP_DISK_KB) {
      return {
        summary: `Bootstrap step "${step.title}" requires at least ${formatGiBFromKilobytes(
          MIN_BOOTSTRAP_DISK_KB
        )} free disk across /, /var, and /opt for ChipOS core install. Detected minimum free space ${formatGiBFromKilobytes(
          minAvailableKb
        )}.`,
        failureCategory: "founder_blocking",
        stderrSnippet: snippet || combined.slice(0, 400),
      };
    }
    return null;
  }

  if (step.kind === "validate_core_memory_capacity") {
    const memLine = lines.find((line) => /^mem:\s+/i.test(line));
    if (!memLine) {
      return {
        summary: `Bootstrap step "${step.title}" requires at least ${MIN_BOOTSTRAP_MEMORY_MB} MB memory for ChipOS core service, but ChipOS could not parse memory capacity from free -m output.`,
        failureCategory: "founder_blocking",
        stderrSnippet: parseFailureSnippet,
      };
    }
    const parts = memLine.split(/\s+/);
    const totalMb = Number.parseInt(parts[1] || "", 10);
    if (!Number.isFinite(totalMb)) {
      return {
        summary: `Bootstrap step "${step.title}" requires at least ${MIN_BOOTSTRAP_MEMORY_MB} MB memory for ChipOS core service, but ChipOS could not parse total memory from "${memLine}".`,
        failureCategory: "founder_blocking",
        stderrSnippet: parseFailureSnippet,
      };
    }
    if (totalMb < MIN_BOOTSTRAP_MEMORY_MB) {
      return {
        summary: `Bootstrap step "${step.title}" requires at least ${MIN_BOOTSTRAP_MEMORY_MB} MB memory for ChipOS core service. Detected ${totalMb} MB.`,
        failureCategory: "founder_blocking",
        stderrSnippet: snippet || memLine.slice(0, 400),
      };
    }
    return null;
  }

  if (step.kind === "validate_service_hosting") {
    const nodeVersionMatch = combined.match(/\bv(\d+)(?:\.\d+){0,2}\b/i);
    const nodeMajor = nodeVersionMatch
      ? Number.parseInt(nodeVersionMatch[1] || "", 10)
      : NaN;
    if (!Number.isFinite(nodeMajor)) {
      return {
        summary: `Bootstrap step "${step.title}" requires Node.js ${MIN_BOOTSTRAP_NODE_MAJOR}+ on the target server for ChipOS core runtime, but ChipOS could not determine the installed Node.js version.`,
        failureCategory: "founder_blocking",
        stderrSnippet: parseFailureSnippet,
      };
    }
    if (Number.isFinite(nodeMajor) && nodeMajor < MIN_BOOTSTRAP_NODE_MAJOR) {
      return {
        summary: `Bootstrap step "${step.title}" requires Node.js ${MIN_BOOTSTRAP_NODE_MAJOR}+ on the target server for ChipOS core runtime. Detected Node.js v${nodeMajor}.`,
        failureCategory: "founder_blocking",
        stderrSnippet: snippet || `node v${nodeMajor}`,
      };
    }
    return null;
  }

  return null;
}

function classifyBootstrapShellFailure(
  step: BootstrapInstallStep,
  result: BootstrapInstallerShellResult
): BootstrapInstallFailureCategory {
  const combined = outputSnippet(result).toLowerCase();
  if (
    result.timedOut ||
    /connection timed out|operation timed out|network is unreachable|no route to host|connection reset|connection refused|temporary failure|software caused connection abort/.test(
      combined
    )
  ) {
    return "transient";
  }

  if (
    /permission denied|authentication failed|publickey|host key verification failed|remote host identification has changed|could not resolve hostname|name or service not known|no such host|passphrase|sshpass|command not found/.test(
      combined
    )
  ) {
    return "founder_blocking";
  }

  if (step.kind === "validate_server_reachability") {
    return "founder_blocking";
  }

  if (
    (step.kind === "validate_service_hosting" ||
      step.kind === "install_core_app" ||
      step.kind === "start_service") &&
    /node: command not found|npm: command not found|systemctl: command not found|command -v node|command -v npm|command -v systemctl/.test(
      combined
    )
  ) {
    return "founder_blocking";
  }

  if (step.kind === "validate_service_hosting") {
    return "founder_blocking";
  }

  if (
    step.kind === "install_core_app" &&
    /npm err!|failed at the|missing script: build|cannot find module|module not found|tsc: not found|tsc: command not found|error ts\d+|enoent/.test(
      combined
    )
  ) {
    return "founder_blocking";
  }

  if (
    step.kind === "start_service" &&
    /failed to start|job for .*chipos.* failed|inactive|activating \(auto-restart\)|code=exited|unit .*chipos.* not found|systemctl is-active/.test(
      combined
    )
  ) {
    return "founder_blocking";
  }

  if (step.kind === "verify_browser_reachability") {
    return "founder_blocking";
  }

  return "fatal";
}

function summaryForFailure(
  step: BootstrapInstallStep,
  category: BootstrapInstallFailureCategory,
  stepTitle: string,
  snippet: string
): string {
  const lowerSnippet = snippet.toLowerCase();

  if (
    category === "founder_blocking" &&
    /ssh: command not found|ssh: not found|failed to run command ['"`]?ssh['"`]?|no such file or directory.*ssh/.test(
      lowerSnippet
    )
  ) {
    return `Bootstrap step "${stepTitle}" needs the OpenSSH client (\`ssh\`) on the installer machine before password-based SSH bootstrap can continue. ${snippet}`;
  }

  if (category === "founder_blocking" && step.kind === "validate_server_reachability") {
    return `Bootstrap step "${stepTitle}" could not reach the target server over SSH from the installer machine. ${snippet}`;
  }

  if (
    category === "founder_blocking" &&
    (step.kind === "validate_service_hosting" || step.kind === "install_core_app") &&
    /node: command not found|npm: command not found|command -v node|command -v npm/.test(
      lowerSnippet
    )
  ) {
    return `Bootstrap step "${stepTitle}" needs Node.js and npm on the target server before ChipOS bootstrap can continue. ${snippet}`;
  }

  if (
    category === "founder_blocking" &&
    (step.kind === "validate_service_hosting" || step.kind === "start_service") &&
    /systemctl: command not found|command -v systemctl/.test(lowerSnippet)
  ) {
    return `Bootstrap step "${stepTitle}" needs systemd/systemctl on the target server before ChipOS bootstrap can continue. ${snippet}`;
  }

  if (
    category === "founder_blocking" &&
    step.kind === "install_core_app" &&
    /npm err!|failed at the|missing script: build|cannot find module|module not found|tsc: not found|tsc: command not found|error ts\d+|enoent/.test(
      lowerSnippet
    )
  ) {
    return `Bootstrap step "${stepTitle}" could not build the ChipOS core on the target server. ${snippet}`;
  }

  if (
    category === "founder_blocking" &&
    step.kind === "start_service" &&
    /failed to start|job for .*chipos.* failed|inactive|activating \(auto-restart\)|code=exited|unit .*chipos.* not found/.test(
      lowerSnippet
    )
  ) {
    return `Bootstrap step "${stepTitle}" could not start the ChipOS service cleanly on the target server. ${snippet}`;
  }

  if (category === "founder_blocking" && step.kind === "verify_browser_reachability") {
    return `Bootstrap step "${stepTitle}" could not verify live ChipOS browser reachability from the installer machine. ${snippet}`;
  }

  if (category === "transient") {
    return snippet
      ? `Bootstrap step "${stepTitle}" hit a transient SSH issue. ${snippet}`
      : `Bootstrap step "${stepTitle}" hit a transient SSH issue.`;
  }
  if (category === "founder_blocking") {
    return snippet
      ? `Bootstrap step "${stepTitle}" needs founder attention before SSH execution can continue. ${snippet}`
      : `Bootstrap step "${stepTitle}" needs founder attention before SSH execution can continue.`;
  }
  return snippet
    ? `Bootstrap step "${stepTitle}" failed in the SSH transport. ${snippet}`
    : `Bootstrap step "${stepTitle}" failed in the SSH transport.`;
}

async function defaultShellRunner(input: {
  command: string;
  timeoutMs: number;
}): Promise<BootstrapInstallerShellResult> {
  try {
    const output = await execFileAsync("/bin/sh", ["-lc", input.command], {
      timeout: input.timeoutMs,
      maxBuffer: 1024 * 1024,
    });
    return {
      code: 0,
      stdout: output.stdout || "",
      stderr: output.stderr || "",
      signal: null,
      timedOut: false,
    };
  } catch (error) {
    const failure = error as {
      code?: number | string;
      stdout?: string;
      stderr?: string;
      signal?: NodeJS.Signals | null;
      killed?: boolean;
      message?: string;
    };
    const snippet = failure.stderr || failure.message || "";
    return {
      code: typeof failure.code === "number" ? failure.code : null,
      stdout: failure.stdout || "",
      stderr: snippet,
      signal: failure.signal || null,
      timedOut: Boolean(failure.killed && failure.signal === "SIGTERM"),
    };
  }
}

function needsPasswordWrappedSsh(plan: BootstrapInstallerCommandPlan): boolean {
  return plan.kind === "ssh" || plan.kind === "rsync";
}

function needsLocalRsync(plan: BootstrapInstallerCommandPlan): boolean {
  return plan.kind === "rsync";
}

function needsLocalCurl(plan: BootstrapInstallerCommandPlan): boolean {
  return plan.kind === "local_shell" && /\bcurl\b/i.test(plan.preview);
}

function renderExecutableCommand(
  plan: BootstrapInstallerCommandPlan,
  installer: BootstrapInstallerInput,
  strictHostKeyChecking: "accept-new" | "yes" | "no"
): string {
  const command = plan.execute || plan.preview;
  if (plan.kind === "local_shell" || plan.kind === "hook") {
    return command;
  }

  const sshPrefix = `sshpass -p ${shellEscape(installer.rootPassword)} ssh -o BatchMode=no -o StrictHostKeyChecking=${strictHostKeyChecking}`;
  if (plan.kind === "ssh") {
    return command.replace(/^ssh\s+/, `${sshPrefix} `);
  }

  const rsyncShell = `${sshPrefix}`;
  return command.replace(
    /^rsync\s+/,
    `rsync -e ${shellEscape(rsyncShell)} `
  );
}

function installerServerOrigin(installer: BootstrapInstallerInput): string {
  return `http://${installer.serverHost.trim()}:${bootstrapInstallerServicePort()}`;
}

function hookFailureCategoryFromStatus(status: number): BootstrapInstallFailureCategory {
  if ([408, 429, 500, 502, 503, 504].includes(status)) return "transient";
  if ([401, 403, 409, 422].includes(status)) return "founder_blocking";
  return "fatal";
}

async function executeBootstrapHookPlan(input: {
  plan: BootstrapInstallerCommandPlan;
  installer: BootstrapInstallerInput;
  fetchImpl: typeof fetch;
  timeoutMs: number;
}): Promise<BootstrapInstallerTransportResult> {
  const { plan, installer, fetchImpl, timeoutMs } = input;
  if (!plan.hookId) {
    return {
      status: "failed",
      summary: "Bootstrap hook metadata is missing for this installer step.",
      commandPreview: [plan.preview],
      failureCategory: "fatal",
      stderrSnippet: plan.preview,
    };
  }

  const companyId = deriveBootstrapInstallerCompanyId(installer);
  const workspaceId = deriveBootstrapInstallerWorkspaceId();
  const origin = installerServerOrigin(installer);
  const bootstrapApiKey = deriveBootstrapInstallerApiKey(installer);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const headers: HeadersInit = {
    Authorization: `Bearer ${bootstrapApiKey}`,
    "Content-Type": "application/json",
  };

  let request: { url: string; method: string; body?: string };
  switch (plan.hookId) {
    case "owner_profile":
      request = {
        url: `${origin}/companies/${companyId}/owner`,
        method: "PUT",
        body: JSON.stringify({
          email: installer.ownerEmail.trim(),
          preferredLanguage: installer.preferredLanguage,
          password: installer.ownerPassword,
        }),
      };
      break;
    case "owner_language":
      request = {
        url: `${origin}/companies/${companyId}/owner`,
        method: "PUT",
        body: JSON.stringify({
          email: installer.ownerEmail.trim(),
          preferredLanguage: installer.preferredLanguage,
        }),
      };
      break;
    case "owner_login":
      request = {
        url: `${origin}/companies/${companyId}/owner/login`,
        method: "POST",
        body: JSON.stringify({
          email: installer.ownerEmail.trim(),
          password: installer.ownerPassword,
        }),
      };
      break;
    case "engine_connect":
      request = {
        url: `${origin}/companies/${companyId}/engines`,
        method: "PUT",
        body: JSON.stringify({
          installerFlavor: installer.installerFlavor,
          kind: installer.installerFlavor === "claude" ? "claude_code" : "codex",
          authMode: installer.engineAuthMode,
          status: "installing",
          accountLabel: installer.engineAccountLabel?.trim() || undefined,
        }),
      };
      break;
    case "engine_verify":
      request = {
        url: `${origin}/companies/${companyId}/engines/verify`,
        method: "POST",
        body: JSON.stringify({
          installerFlavor: installer.installerFlavor,
          authMode: installer.engineAuthMode,
          accountLabel: installer.engineAccountLabel?.trim() || undefined,
          apiKey: installer.engineApiKey?.trim() || undefined,
        }),
      };
      break;
    case "basic_task_verify":
      request = {
        url: `${origin}/tasks`,
        method: "POST",
        body: JSON.stringify({
          company: {
            companyId,
            name: deriveBootstrapInstallerCompanyName(installer),
          },
          workspace: {
            workspaceId,
            companyId,
            name: "Founder Workspace",
          },
          actor: {
            actorId: "actor_owner_bootstrap",
            workspaceId,
            name: installer.ownerEmail.trim(),
            role: "founder",
            isOwner: true,
          },
          input: {
            text: "Reply with a short bootstrap confirmation that ChipOS can execute basic work.",
            dataClassification: "internal",
          },
        }),
      };
      break;
  }

  try {
    const response = await fetchImpl(request.url, {
      method: request.method,
      headers,
      body: request.body,
      signal: controller.signal,
    });
    const bodyText = await response.text();
    const stderrSnippet = bodyText.trim().slice(0, 400);
    if (!response.ok) {
      const failureCategory = hookFailureCategoryFromStatus(response.status);
      return {
        status: "failed",
        summary: `Bootstrap step "${plan.hookId}" failed through the ChipOS bootstrap HTTP bridge. ${stderrSnippet || response.statusText || `HTTP ${response.status}`}`,
        commandPreview: [plan.preview],
        failureCategory,
        exitCode: response.status,
        stderrSnippet: stderrSnippet || response.statusText,
      };
    }
    return {
      status: "completed",
      summary: `ChipOS bootstrap HTTP bridge completed "${plan.hookId}".`,
      commandPreview: [plan.preview],
    };
  } catch (error) {
    const stderrSnippet =
      error instanceof Error ? error.message.slice(0, 400) : "Bootstrap HTTP bridge failed.";
    return {
      status: "failed",
      summary: `Bootstrap step "${plan.hookId}" hit a transient installer-to-ChipOS HTTP error. ${stderrSnippet}`,
      commandPreview: [plan.preview],
      failureCategory: "transient",
      stderrSnippet,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function createSshBootstrapInstallerTransport(
  options: BootstrapInstallerSshTransportOptions = {}
): BootstrapInstallerTransport {
  const shellRunner = options.shellRunner || defaultShellRunner;
  const fetchImpl = options.fetchImpl || globalThis.fetch.bind(globalThis);
  const timeoutMs = options.timeoutMs || 30_000;
  const strictHostKeyChecking = options.strictHostKeyChecking || "accept-new";

  return {
    name: "ssh",
    async executeStep(input): Promise<BootstrapInstallerTransportResult> {
      const plans = buildBootstrapInstallerCommandPlans(input.step, input.installer);
      const commandPreview = plans.map((plan) => plan.preview);
      const hookPlan = plans.find((plan) => plan.kind === "hook") || null;
      if (hookPlan) {
        return executeBootstrapHookPlan({
          plan: hookPlan,
          installer: input.installer,
          fetchImpl,
          timeoutMs,
        });
      }

      if (plans.some(needsPasswordWrappedSsh)) {
        const sshpassCheck = await shellRunner({
          command: "command -v sshpass >/dev/null 2>&1",
          timeoutMs,
        });
        if (sshpassCheck.code !== 0) {
          return {
            status: "failed",
            summary: `Bootstrap step "${input.step.title}" needs sshpass on the installer machine for password-based SSH bootstrap.`,
            commandPreview,
            failureCategory: "founder_blocking",
            exitCode: sshpassCheck.code,
            stderrSnippet: outputSnippet(sshpassCheck) || "sshpass not available",
          };
        }
        const sshCheck = await shellRunner({
          command: "command -v ssh >/dev/null 2>&1",
          timeoutMs,
        });
        if (sshCheck.code !== 0) {
          return {
            status: "failed",
            summary: `Bootstrap step "${input.step.title}" needs the OpenSSH client (\`ssh\`) on the installer machine before password-based SSH bootstrap can continue.`,
            commandPreview,
            failureCategory: "founder_blocking",
            exitCode: sshCheck.code,
            stderrSnippet: outputSnippet(sshCheck) || "ssh not available",
          };
        }
      }
      if (plans.some(needsLocalRsync)) {
        const rsyncCheck = await shellRunner({
          command: "command -v rsync >/dev/null 2>&1",
          timeoutMs,
        });
        if (rsyncCheck.code !== 0) {
          return {
            status: "failed",
            summary: `Bootstrap step "${input.step.title}" needs rsync on the installer machine for deterministic file sync bootstrap.`,
            commandPreview,
            failureCategory: "founder_blocking",
            exitCode: rsyncCheck.code,
            stderrSnippet: outputSnippet(rsyncCheck) || "rsync not available",
          };
        }
      }
      if (plans.some(needsLocalCurl)) {
        const curlCheck = await shellRunner({
          command: "command -v curl >/dev/null 2>&1",
          timeoutMs,
        });
        if (curlCheck.code !== 0) {
          return {
            status: "failed",
            summary: `Bootstrap step "${input.step.title}" needs curl on the installer machine to verify live ChipOS browser reachability.`,
            commandPreview,
            failureCategory: "founder_blocking",
            exitCode: curlCheck.code,
            stderrSnippet: outputSnippet(curlCheck) || "curl not available",
          };
        }
      }

      for (const plan of plans) {
        const command = renderExecutableCommand(
          plan,
          input.installer,
          strictHostKeyChecking
        );
        const result = await shellRunner({ command, timeoutMs });
        if (result.code !== 0) {
          const failureCategory = classifyBootstrapShellFailure(
            input.step,
            result
          );
          const stderrSnippet = outputSnippet(result);
          return {
            status: "failed",
            summary: summaryForFailure(
              input.step,
              failureCategory,
              input.step.title,
              stderrSnippet
            ),
            commandPreview,
            failureCategory,
            exitCode: result.code,
            stderrSnippet,
          };
        }
        const prereqFailure = validateSuccessfulPrerequisiteStep(
          input.step,
          result
        );
        if (prereqFailure) {
          return {
            status: "failed",
            summary: prereqFailure.summary,
            commandPreview,
            failureCategory: prereqFailure.failureCategory,
            exitCode: 1,
            stderrSnippet: prereqFailure.stderrSnippet,
          };
        }
      }

      return {
        status: "completed",
        summary: `SSH transport executed ${plans.length} deterministic bootstrap command${plans.length === 1 ? "" : "s"} for "${input.step.title}".`,
        commandPreview,
      };
    },
  };
}
