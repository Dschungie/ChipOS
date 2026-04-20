import crypto from "node:crypto";
import type {
  BootstrapInstallerInput,
  BootstrapInstallStep,
} from "./bootstrap-installer.js";

export type BootstrapInstallerCommandPlanKind =
  | "ssh"
  | "rsync"
  | "local_shell"
  | "hook";

export interface BootstrapInstallerCommandPlan {
  kind: BootstrapInstallerCommandPlanKind;
  execute?: string;
  preview: string;
  hookId?:
    | "owner_profile"
    | "owner_language"
    | "owner_login"
    | "engine_connect"
    | "engine_verify"
    | "basic_task_verify";
}

export function bootstrapInstallerServicePort(): number {
  return 4321;
}

export function bootstrapInstallerRuntimeUser(): string {
  return "chipos";
}

export function bootstrapInstallerInstallRoot(): string {
  return "/opt/chipos";
}

export function bootstrapInstallerDataRoot(): string {
  return "/var/lib/chipos";
}

export function bootstrapInstallerStateDir(): string {
  return `${bootstrapInstallerDataRoot()}/runtime-state`;
}

export function bootstrapInstallerEnvFilePath(): string {
  return "/etc/chipos/chipos.env";
}

export function bootstrapInstallerServiceUnitPath(): string {
  return "/etc/systemd/system/chipos.service";
}

function slugSegment(value: string): string {
  const normalized = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return normalized || "chipos";
}

export function deriveBootstrapInstallerCompanyId(
  installer: BootstrapInstallerInput
): string {
  return `company_${slugSegment(installer.serverHost).slice(0, 48)}`;
}

export function deriveBootstrapInstallerWorkspaceId(): string {
  return "workspace_founder";
}

export function deriveBootstrapInstallerCompanyName(
  installer: BootstrapInstallerInput
): string {
  return `ChipOS on ${installer.serverHost.trim()}`;
}

export function deriveBootstrapInstallerApiKey(
  installer: BootstrapInstallerInput
): string {
  const digest = crypto
    .createHash("sha256")
    .update(
      [
        installer.serverHost.trim(),
        installer.ownerEmail.trim().toLowerCase(),
        installer.rootPassword,
        installer.ownerPassword,
        installer.installerFlavor,
      ].join("|")
    )
    .digest("hex")
    .slice(0, 40);
  return `chipos_bootstrap_${digest}`;
}

export function deriveBootstrapInstallerStateSecret(
  installer: BootstrapInstallerInput
): string {
  return crypto
    .createHash("sha256")
    .update(
      [
        installer.serverHost.trim(),
        installer.ownerEmail.trim().toLowerCase(),
        installer.rootPassword,
        installer.ownerPassword,
        installer.preferredLanguage,
        installer.installerFlavor,
      ].join("|")
    )
    .digest("hex");
}

export function buildBootstrapInstallerCommandPlans(
  step: BootstrapInstallStep,
  installer: BootstrapInstallerInput
): BootstrapInstallerCommandPlan[] {
  const host = installer.serverHost;
  const ssh = `ssh root@${host}`;
  const serviceName = bootstrapInstallerRuntimeUser();
  const installRoot = bootstrapInstallerInstallRoot();
  const dataRoot = bootstrapInstallerDataRoot();
  const stateDir = bootstrapInstallerStateDir();
  const envFile = bootstrapInstallerEnvFilePath();
  const serviceUnitPath = bootstrapInstallerServiceUnitPath();
  const servicePort = bootstrapInstallerServicePort();
  const companyId = deriveBootstrapInstallerCompanyId(installer);
  const bootstrapApiKey = deriveBootstrapInstallerApiKey(installer);
  const stateSecret = deriveBootstrapInstallerStateSecret(installer);
  const secretEnvPreview = `${ssh} "cat > ${envFile} <<'ENV'\nPORT=${servicePort}\nCHIPOS_DATA_DIR=${stateDir}\nCHIPOS_STATE_SECRET=[redacted]\nCHIPOS_BOOTSTRAP_API_KEY=[redacted]\nCHIPOS_BOOTSTRAP_ROLE=company_admin\nCHIPOS_BOOTSTRAP_COMPANY_ID=${companyId}\nENV"`;
  const secretEnvExecute = `${ssh} "cat > ${envFile} <<'ENV'\nPORT=${servicePort}\nCHIPOS_DATA_DIR=${stateDir}\nCHIPOS_STATE_SECRET=${stateSecret}\nCHIPOS_BOOTSTRAP_API_KEY=${bootstrapApiKey}\nCHIPOS_BOOTSTRAP_ROLE=company_admin\nCHIPOS_BOOTSTRAP_COMPANY_ID=${companyId}\nENV"`;
  switch (step.kind) {
    case "validate_server_reachability":
      return [{ kind: "ssh", preview: `${ssh} "printf 'chipos-bootstrap-ok\\n'"` }];
    case "validate_ubuntu_compatibility":
      return [
        {
          kind: "ssh",
          preview: `${ssh} ". /etc/os-release && printf '%s %s\\n' \"$ID\" \"$VERSION_ID\""`,
        },
      ];
    case "validate_core_disk_capacity":
      return [{ kind: "ssh", preview: `${ssh} "df -Pk / /var /opt"` }];
    case "validate_core_memory_capacity":
      return [{ kind: "ssh", preview: `${ssh} "free -m"` }];
    case "validate_service_hosting":
      return [
        {
          kind: "ssh",
          preview: `${ssh} "command -v systemctl >/dev/null && command -v node >/dev/null && command -v npm >/dev/null && systemctl --version && node --version && npm --version"`,
        },
      ];
    case "create_runtime_user":
      return [
        `${ssh} "id -u ${serviceName} >/dev/null 2>&1 || useradd --system --user-group --create-home --home-dir ${dataRoot} ${serviceName}"`,
      ].map((preview) => ({ kind: "ssh" as const, preview }));
    case "install_core_app":
      return [
        { kind: "ssh", preview: `${ssh} "install -d -m 755 ${installRoot}"` },
        {
          kind: "rsync",
          preview: `rsync -az --delete --exclude node_modules --exclude runtime-state --exclude .git ./ root@${host}:${installRoot}/`,
        },
        {
          kind: "ssh",
          preview: `${ssh} "cd ${installRoot} && npm install --include=dev --no-fund --no-audit && npm run build && chown -R ${serviceName}:${serviceName} ${installRoot}"`,
        },
      ];
    case "initialize_encrypted_state":
      return [
        {
          kind: "ssh",
          preview: `${ssh} "install -d -m 700 -o ${serviceName} -g ${serviceName} ${stateDir}"`,
        },
      ];
    case "configure_service":
      return [
        { kind: "ssh", preview: `${ssh} "install -d -m 755 /etc/chipos"` },
        {
          kind: "ssh",
          execute: secretEnvExecute,
          preview: secretEnvPreview,
        },
        {
          kind: "ssh",
          preview: `${ssh} "cat > ${serviceUnitPath} <<'SERVICE'\n[Unit]\nDescription=ChipOS\nAfter=network-online.target\nWants=network-online.target\n\n[Service]\nType=simple\nUser=${serviceName}\nWorkingDirectory=${installRoot}\nEnvironmentFile=${envFile}\nExecStart=/usr/bin/env node ${installRoot}/dist/server.js\nRestart=on-failure\nRestartSec=5\n\n[Install]\nWantedBy=multi-user.target\nSERVICE"`,
        },
      ];
    case "start_service":
      return [
        {
          kind: "ssh",
          preview: `${ssh} "systemctl daemon-reload && systemctl enable --now ${serviceName} && systemctl is-active ${serviceName} || (systemctl status --no-pager ${serviceName} || true; journalctl -u ${serviceName} -n 40 --no-pager || true; exit 1)"`,
        },
      ];
    case "verify_browser_reachability":
      return [
        {
          kind: "local_shell",
          preview: `curl -fsS http://${host}:${servicePort}/health`,
        },
      ];
    case "create_owner_account":
      return [
        {
          kind: "hook",
          preview: `hook:chipos-bootstrap-owner --host ${host} --owner ${installer.ownerEmail}`,
          hookId: "owner_profile",
        },
      ];
    case "store_owner_language":
      return [
        {
          kind: "hook",
          preview: `hook:chipos-bootstrap-owner-language --host ${host} --language ${installer.preferredLanguage}`,
          hookId: "owner_language",
        },
      ];
    case "initialize_owner_login":
      return [
        {
          kind: "hook",
          preview: `hook:chipos-bootstrap-login --host ${host} --owner ${installer.ownerEmail}`,
          hookId: "owner_login",
        },
      ];
    case "connect_primary_engine":
      return [
        {
          kind: "hook",
          preview: `hook:chipos-bootstrap-engine-connect --host ${host} --flavor ${installer.installerFlavor} --auth ${installer.engineAuthMode}`,
          hookId: "engine_connect",
        },
      ];
    case "verify_primary_engine":
      return [
        {
          kind: "hook",
          preview: `hook:chipos-bootstrap-engine-verify --host ${host} --flavor ${installer.installerFlavor}`,
          hookId: "engine_verify",
        },
      ];
    case "verify_basic_task_execution":
      return [
        {
          kind: "hook",
          preview: `hook:chipos-bootstrap-basic-task --host ${host} --workspace general`,
          hookId: "basic_task_verify",
        },
      ];
    default:
      return [];
  }
}

export function bootstrapCommandPreview(
  step: BootstrapInstallStep,
  installer: BootstrapInstallerInput
): string[] {
  return buildBootstrapInstallerCommandPlans(step, installer).map((plan) => plan.preview);
}
