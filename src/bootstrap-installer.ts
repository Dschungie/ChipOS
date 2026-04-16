import type { EngineAuthMode, HumanLanguage, InstallerFlavor } from "./contracts.js";

export type BootstrapInstallPhase =
  | "server_validation"
  | "core_provisioning"
  | "first_access"
  | "primary_engine";

export type BootstrapInstallStatus = "planned" | "running" | "failed" | "completed";
export type BootstrapInstallStepStatus = "pending" | "running" | "completed" | "failed" | "skipped";

export type BootstrapInstallStepKind =
  | "validate_server_reachability"
  | "validate_ubuntu_compatibility"
  | "validate_core_disk_capacity"
  | "validate_core_memory_capacity"
  | "validate_service_hosting"
  | "create_runtime_user"
  | "install_core_app"
  | "initialize_encrypted_state"
  | "configure_service"
  | "start_service"
  | "verify_browser_reachability"
  | "create_owner_account"
  | "store_owner_language"
  | "initialize_owner_login"
  | "connect_primary_engine"
  | "verify_primary_engine"
  | "verify_basic_task_execution";

export interface BootstrapInstallerInput {
  serverHost: string;
  rootPassword: string;
  ownerEmail: string;
  ownerPassword: string;
  preferredLanguage: HumanLanguage;
  installerFlavor: InstallerFlavor;
  engineAuthMode: EngineAuthMode;
  engineAccountLabel?: string;
  engineApiKey?: string;
}

export interface BootstrapInstallerInputSummary {
  serverHost: string;
  ownerEmail: string;
  preferredLanguage: HumanLanguage;
  installerFlavor: InstallerFlavor;
  engineAuthMode: EngineAuthMode;
  hasEngineAccountLabel: boolean;
  hasEngineApiKey: boolean;
}

export interface BootstrapInstallerValidationIssue {
  code: string;
  field: keyof BootstrapInstallerInput | "general";
  severity: "error" | "warning";
  message: string;
}

export interface BootstrapInstallStepTemplate {
  kind: BootstrapInstallStepKind;
  phase: BootstrapInstallPhase;
  order: number;
  title: string;
  detail: string;
  progressStart: number;
  progressEnd: number;
}

export interface BootstrapInstallStep extends BootstrapInstallStepTemplate {
  stepId: string;
  status: BootstrapInstallStepStatus;
  startedAt?: string;
  completedAt?: string;
  errorSummary?: string;
}

export interface BootstrapInstallSnapshot {
  status: BootstrapInstallStatus;
  currentPercent: number;
  bootstrapCompletionPercent: number;
  backgroundExpansionReservedPercent: number;
  configuration: BootstrapInstallerInputSummary;
  steps: BootstrapInstallStep[];
  currentStepId?: string;
  founderCanOpenBrowser: boolean;
  ownerLoginReady: boolean;
  primaryEngineVerified: boolean;
  basicTaskVerified: boolean;
  readyForHandoff: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BootstrapInstallStepUpdate {
  stepId: string;
  status: BootstrapInstallStepStatus;
  at?: string;
  errorSummary?: string;
}

interface LocalizedBootstrapStepCopy {
  title: string;
  detail: string;
}

const BOOTSTRAP_COMPLETION_PERCENT = 75;
const BACKGROUND_EXPANSION_RESERVED_PERCENT = 25;

function localizedBootstrapStepCopy(
  language: HumanLanguage,
  kind: BootstrapInstallStepKind
): LocalizedBootstrapStepCopy {
  if (language === "de") {
    const copy: Record<BootstrapInstallStepKind, LocalizedBootstrapStepCopy> = {
      validate_server_reachability: {
        title: "Server erreichbar machen",
        detail: "Pruefen, dass die lokale Installation den Zielserver ueber das Netzwerk erreicht.",
      },
      validate_ubuntu_compatibility: {
        title: "Ubuntu pruefen",
        detail: "Bestaetigen, dass der Zielserver eine unterstuetzte Ubuntu-Umgebung bereitstellt.",
      },
      validate_core_disk_capacity: {
        title: "Speicher fuer Core pruefen",
        detail: "Sicherstellen, dass genug Speicherplatz fuer den ChipOS-Core vorhanden ist.",
      },
      validate_core_memory_capacity: {
        title: "Arbeitsspeicher pruefen",
        detail: "Sicherstellen, dass genug Arbeitsspeicher fuer den ChipOS-Core vorhanden ist.",
      },
      validate_service_hosting: {
        title: "Service-Hosting pruefen",
        detail: "Pruefen, dass der Server den ChipOS-Dienst hosten und starten kann.",
      },
      create_runtime_user: {
        title: "Runtime-Benutzer anlegen",
        detail: "Den lokalen chipos-Dienstbenutzer fuer die Installation vorbereiten.",
      },
      install_core_app: {
        title: "ChipOS-Core installieren",
        detail: "Die Kern-Dateien fuer ChipOS auf dem Zielserver bereitstellen.",
      },
      initialize_encrypted_state: {
        title: "Verschluesselten Zustand initialisieren",
        detail: "Den geschuetzten ChipOS-Zustand fuer Owner-, Engine- und Laufzeitdaten vorbereiten.",
      },
      configure_service: {
        title: "ChipOS-Service konfigurieren",
        detail: "Den lokalen ChipOS-Dienst mit den Bootstrap-Einstellungen konfigurieren.",
      },
      start_service: {
        title: "ChipOS-Service starten",
        detail: "Den ChipOS-Dienst starten und fuer die erste Browser-Verbindung bereitstellen.",
      },
      verify_browser_reachability: {
        title: "Browser-Zugriff pruefen",
        detail: "Bestaetigen, dass die ChipOS-Web-App vom Browser aus erreichbar ist.",
      },
      create_owner_account: {
        title: "Owner-Konto anlegen",
        detail: "Das erste Founder- oder Owner-Konto fuer diese ChipOS-Instanz anlegen.",
      },
      store_owner_language: {
        title: "Owner-Sprache speichern",
        detail: "Die gewaehlte menschliche Sprache fuer den Founder speichern.",
      },
      initialize_owner_login: {
        title: "Owner-Login vorbereiten",
        detail: "Den Browser-Login vorbereiten, damit der Founder sich direkt anmelden kann.",
      },
      connect_primary_engine: {
        title: "Primaere Engine verbinden",
        detail: "Die gewaehlte Codex- oder Claude-Engine mit ChipOS verbinden.",
      },
      verify_primary_engine: {
        title: "Primaere Engine pruefen",
        detail: "Bestaetigen, dass die primaere Engine erreichbar und fuer Aufgaben bereit ist.",
      },
      verify_basic_task_execution: {
        title: "Basis-Aufgabe ausfuehren",
        detail: "Bestaetigen, dass ChipOS eine einfache Aufgabe erfolgreich ausfuehren kann.",
      },
    };
    return copy[kind];
  }

  if (language === "vi") {
    const copy: Record<BootstrapInstallStepKind, LocalizedBootstrapStepCopy> = {
      validate_server_reachability: {
        title: "Kiem tra ket noi server",
        detail: "Xac nhan may cai dat co the ket noi den server muc tieu qua mang.",
      },
      validate_ubuntu_compatibility: {
        title: "Kiem tra Ubuntu",
        detail: "Xac nhan server dang chay phien ban Ubuntu duoc ho tro.",
      },
      validate_core_disk_capacity: {
        title: "Kiem tra dung luong core",
        detail: "Dam bao server con du dung luong cho ChipOS core.",
      },
      validate_core_memory_capacity: {
        title: "Kiem tra bo nho core",
        detail: "Dam bao server co du RAM de chay ChipOS core.",
      },
      validate_service_hosting: {
        title: "Kiem tra kha nang host service",
        detail: "Dam bao server co the host va khoi dong dich vu ChipOS.",
      },
      create_runtime_user: {
        title: "Tao runtime user",
        detail: "Chuan bi tai khoan dich vu chipos cho cai dat.",
      },
      install_core_app: {
        title: "Cai dat ChipOS core",
        detail: "Dua cac tep core cua ChipOS len server muc tieu.",
      },
      initialize_encrypted_state: {
        title: "Khoi tao state ma hoa",
        detail: "Khoi tao state bao mat cho du lieu owner, engine va runtime cua ChipOS.",
      },
      configure_service: {
        title: "Cau hinh dich vu ChipOS",
        detail: "Cau hinh dich vu ChipOS voi cac thong so bootstrap co ban.",
      },
      start_service: {
        title: "Khoi dong dich vu ChipOS",
        detail: "Khoi dong dich vu ChipOS de san sang mo trong trinh duyet.",
      },
      verify_browser_reachability: {
        title: "Kiem tra web app",
        detail: "Xac nhan giao dien web ChipOS da truy cap duoc tu trinh duyet.",
      },
      create_owner_account: {
        title: "Tao tai khoan owner",
        detail: "Tao tai khoan founder hoac owner dau tien cho ChipOS nay.",
      },
      store_owner_language: {
        title: "Luu ngon ngu owner",
        detail: "Luu ngon ngu con nguoi duoc founder chon cho ChipOS.",
      },
      initialize_owner_login: {
        title: "Khoi tao dang nhap owner",
        detail: "Chuan bi duong dang nhap trinh duyet de founder vao duoc ngay.",
      },
      connect_primary_engine: {
        title: "Ket noi engine chinh",
        detail: "Ket noi Codex hoac Claude da chon vao ChipOS.",
      },
      verify_primary_engine: {
        title: "Xac minh engine chinh",
        detail: "Xac nhan engine chinh da ket noi va san sang cho task.",
      },
      verify_basic_task_execution: {
        title: "Xac minh task co ban",
        detail: "Xac nhan ChipOS thuc hien duoc mot task co ban thanh cong.",
      },
    };
    return copy[kind];
  }

  const copy: Record<BootstrapInstallStepKind, LocalizedBootstrapStepCopy> = {
    validate_server_reachability: {
      title: "Validate server reachability",
      detail: "Confirm the local installer can reach the target server over the network.",
    },
    validate_ubuntu_compatibility: {
      title: "Validate Ubuntu compatibility",
      detail: "Confirm the target server is running a supported Ubuntu environment.",
    },
    validate_core_disk_capacity: {
      title: "Validate core disk capacity",
      detail: "Make sure the target server has enough disk for the ChipOS core install.",
    },
    validate_core_memory_capacity: {
      title: "Validate core memory capacity",
      detail: "Make sure the target server has enough memory for the ChipOS core service.",
    },
    validate_service_hosting: {
      title: "Validate service hosting",
      detail: "Check that the target server can host and start the ChipOS service.",
    },
    create_runtime_user: {
      title: "Create runtime user",
      detail: "Prepare the local chipos runtime or service user on the target server.",
    },
    install_core_app: {
      title: "Install ChipOS core",
      detail: "Place the ChipOS core files onto the target server.",
    },
    initialize_encrypted_state: {
      title: "Initialize encrypted state",
      detail: "Prepare protected ChipOS state for owner, engine, and runtime data.",
    },
    configure_service: {
      title: "Configure ChipOS service",
      detail: "Configure the ChipOS service with the bootstrap defaults.",
    },
    start_service: {
      title: "Start ChipOS service",
      detail: "Start the ChipOS service and make it ready for the first browser connection.",
    },
    verify_browser_reachability: {
      title: "Verify browser reachability",
      detail: "Confirm the ChipOS web app is reachable from the browser.",
    },
    create_owner_account: {
      title: "Create owner account",
      detail: "Create the first founder or owner account for this ChipOS instance.",
    },
    store_owner_language: {
      title: "Store owner language",
      detail: "Persist the founder's chosen human language for ChipOS.",
    },
    initialize_owner_login: {
      title: "Initialize owner login",
      detail: "Prepare the browser login path so the founder can sign in immediately.",
    },
    connect_primary_engine: {
      title: "Connect primary engine",
      detail: "Connect the chosen Codex or Claude engine to ChipOS.",
    },
    verify_primary_engine: {
      title: "Verify primary engine",
      detail: "Confirm the primary engine is reachable and ready for work.",
    },
    verify_basic_task_execution: {
      title: "Verify basic task execution",
      detail: "Confirm ChipOS can execute one basic task successfully.",
    },
  };
  return copy[kind];
}

function buildBootstrapStepTemplates(language: HumanLanguage): BootstrapInstallStepTemplate[] {
  const definitions: Array<{
    kind: BootstrapInstallStepKind;
    phase: BootstrapInstallPhase;
    progressStart: number;
    progressEnd: number;
  }> = [
    { kind: "validate_server_reachability", phase: "server_validation", progressStart: 0, progressEnd: 4 },
    { kind: "validate_ubuntu_compatibility", phase: "server_validation", progressStart: 4, progressEnd: 8 },
    { kind: "validate_core_disk_capacity", phase: "server_validation", progressStart: 8, progressEnd: 12 },
    { kind: "validate_core_memory_capacity", phase: "server_validation", progressStart: 12, progressEnd: 16 },
    { kind: "validate_service_hosting", phase: "server_validation", progressStart: 16, progressEnd: 20 },
    { kind: "create_runtime_user", phase: "core_provisioning", progressStart: 20, progressEnd: 24 },
    { kind: "install_core_app", phase: "core_provisioning", progressStart: 24, progressEnd: 29 },
    { kind: "initialize_encrypted_state", phase: "core_provisioning", progressStart: 29, progressEnd: 33 },
    { kind: "configure_service", phase: "core_provisioning", progressStart: 33, progressEnd: 37 },
    { kind: "start_service", phase: "core_provisioning", progressStart: 37, progressEnd: 41 },
    { kind: "verify_browser_reachability", phase: "core_provisioning", progressStart: 41, progressEnd: 45 },
    { kind: "create_owner_account", phase: "first_access", progressStart: 45, progressEnd: 50 },
    { kind: "store_owner_language", phase: "first_access", progressStart: 50, progressEnd: 55 },
    { kind: "initialize_owner_login", phase: "first_access", progressStart: 55, progressEnd: 60 },
    { kind: "connect_primary_engine", phase: "primary_engine", progressStart: 60, progressEnd: 65 },
    { kind: "verify_primary_engine", phase: "primary_engine", progressStart: 65, progressEnd: 70 },
    { kind: "verify_basic_task_execution", phase: "primary_engine", progressStart: 70, progressEnd: 75 },
  ];

  return definitions.map((definition, index) => ({
    ...definition,
    order: index + 1,
    ...localizedBootstrapStepCopy(language, definition.kind),
  }));
}

function summarizeBootstrapInstallerInput(
  input: BootstrapInstallerInput
): BootstrapInstallerInputSummary {
  return {
    serverHost: input.serverHost.trim(),
    ownerEmail: input.ownerEmail.trim(),
    preferredLanguage: input.preferredLanguage,
    installerFlavor: input.installerFlavor,
    engineAuthMode: input.engineAuthMode,
    hasEngineAccountLabel: Boolean(input.engineAccountLabel?.trim()),
    hasEngineApiKey: Boolean(input.engineApiKey?.trim()),
  };
}

function completedStrictly(step: BootstrapInstallStep | undefined): boolean {
  return Boolean(step && step.status === "completed");
}

function recomputeBootstrapSnapshot(snapshot: BootstrapInstallSnapshot): BootstrapInstallSnapshot {
  const currentStep = snapshot.steps.find((step) => step.status === "running");
  const nextPendingStep = snapshot.steps.find(
    (step) => step.status !== "completed" && step.status !== "skipped"
  );
  const lastSettledStep = [...snapshot.steps]
    .reverse()
    .find((step) => step.status === "completed" || step.status === "skipped");
  const hasFailure = snapshot.steps.some((step) => step.status === "failed");
  const allSettled = snapshot.steps.every(
    (step) => step.status === "completed" || step.status === "skipped"
  );
  const hasProgress = snapshot.steps.some(
    (step) => step.status === "completed" || step.status === "skipped" || step.status === "running"
  );

  const browserReachable = completedStrictly(
    snapshot.steps.find((step) => step.kind === "verify_browser_reachability")
  );
  const ownerLoginReady = completedStrictly(
    snapshot.steps.find((step) => step.kind === "initialize_owner_login")
  );
  const primaryEngineVerified = completedStrictly(
    snapshot.steps.find((step) => step.kind === "verify_primary_engine")
  );
  const basicTaskVerified = completedStrictly(
    snapshot.steps.find((step) => step.kind === "verify_basic_task_execution")
  );

  const currentPercent = currentStep
    ? currentStep.progressStart
    : lastSettledStep
      ? lastSettledStep.progressEnd
      : 0;

  return {
    ...snapshot,
    status: hasFailure ? "failed" : allSettled ? "completed" : hasProgress ? "running" : "planned",
    currentPercent,
    currentStepId: currentStep?.stepId || nextPendingStep?.stepId,
    founderCanOpenBrowser: browserReachable && ownerLoginReady,
    ownerLoginReady,
    primaryEngineVerified,
    basicTaskVerified,
    readyForHandoff: basicTaskVerified,
  };
}

export function validateBootstrapInstallerInput(
  input: BootstrapInstallerInput
): BootstrapInstallerValidationIssue[] {
  const issues: BootstrapInstallerValidationIssue[] = [];

  if (!input || typeof input !== "object") {
    issues.push({
      code: "installer_input_invalid",
      field: "general",
      severity: "error",
      message: "Installer input must be a JSON object.",
    });
    return issues;
  }

  if (!input.serverHost?.trim()) {
    issues.push({
      code: "server_host_required",
      field: "serverHost",
      severity: "error",
      message: "Server IP or domain is required for bootstrap.",
    });
  } else {
    const host = input.serverHost.trim();
    const unsafeHost = /[\s`"'$&;|<>\\]/.test(host);
    const allowedHost = /^[a-zA-Z0-9._:\-\[\]]+$/.test(host);
    const hasBracket = host.includes("[") || host.includes("]");
    const isBracketed =
      host.startsWith("[") &&
      host.endsWith("]") &&
      host.indexOf("[") === 0 &&
      host.lastIndexOf("]") === host.length - 1;
    const hasColon = host.includes(":");
    const invalidBracketUsage = hasBracket && !isBracketed;
    const invalidColonUsage = hasColon && !isBracketed;
    if (unsafeHost || !allowedHost || invalidBracketUsage || invalidColonUsage) {
      issues.push({
        code: "server_host_invalid",
        field: "serverHost",
        severity: "error",
        message:
          "Server host must be a valid hostname or IP address without spaces or shell characters. IPv6 addresses must be bracketed (for example [2001:db8::1]); port overrides are not supported.",
      });
    }
  }

  if (!input.rootPassword?.trim()) {
    issues.push({
      code: "root_password_required",
      field: "rootPassword",
      severity: "error",
      message: "Root password is required for deterministic bootstrap.",
    });
  } else if (input.rootPassword.trim().length < 8) {
    issues.push({
      code: "root_password_too_short",
      field: "rootPassword",
      severity: "error",
      message: "Root password must be at least 8 characters long.",
    });
  }

  if (!input.ownerEmail?.trim()) {
    issues.push({
      code: "owner_email_required",
      field: "ownerEmail",
      severity: "error",
      message: "Owner email is required for the first login path.",
    });
  } else if (!input.ownerEmail.includes("@")) {
    issues.push({
      code: "owner_email_invalid",
      field: "ownerEmail",
      severity: "error",
      message: "Owner email must look like a valid email address.",
    });
  }

  if (!input.ownerPassword?.trim()) {
    issues.push({
      code: "owner_password_required",
      field: "ownerPassword",
      severity: "error",
      message: "Owner password is required for bootstrap.",
    });
  } else if (input.ownerPassword.trim().length < 12) {
    issues.push({
      code: "owner_password_too_short",
      field: "ownerPassword",
      severity: "error",
      message: "Owner password must be at least 12 characters long.",
    });
  }

  if (!["en", "de", "vi"].includes(input.preferredLanguage)) {
    issues.push({
      code: "preferred_language_invalid",
      field: "preferredLanguage",
      severity: "error",
      message: "Preferred language must be one of: en, de, vi.",
    });
  }

  if (!["codex", "claude"].includes(input.installerFlavor)) {
    issues.push({
      code: "installer_flavor_invalid",
      field: "installerFlavor",
      severity: "error",
      message: "Installer flavor must be codex or claude.",
    });
  }

  if (!["account_login", "api_key"].includes(input.engineAuthMode)) {
    issues.push({
      code: "engine_auth_mode_invalid",
      field: "engineAuthMode",
      severity: "error",
      message: "Engine auth mode must be account_login or api_key.",
    });
  }

  if (input.engineAuthMode === "api_key" && !input.engineApiKey?.trim()) {
    issues.push({
      code: "engine_api_key_required",
      field: "engineApiKey",
      severity: "error",
      message: "API key engine mode requires an engine API key.",
    });
  }

  if (
    input.engineAuthMode === "account_login" &&
    !input.engineAccountLabel?.trim()
  ) {
    issues.push({
      code: "engine_account_label_missing",
      field: "engineAccountLabel",
      severity: "warning",
      message: "Subscription login works better when the installer records an account label.",
    });
  }

  return issues;
}

export function createBootstrapInstallSnapshot(
  input: BootstrapInstallerInput,
  options?: { createdAt?: string }
): BootstrapInstallSnapshot {
  const issues = validateBootstrapInstallerInput(input);
  const blockingIssue = issues.find((issue) => issue.severity === "error");
  if (blockingIssue) {
    throw new Error(blockingIssue.message);
  }

  const createdAt = options?.createdAt || new Date().toISOString();
  const steps = buildBootstrapStepTemplates(input.preferredLanguage).map((template) => ({
    ...template,
    stepId: `bootstrap_${String(template.order).padStart(2, "0")}_${template.kind}`,
    status: "pending" as BootstrapInstallStepStatus,
  }));

  return recomputeBootstrapSnapshot({
    status: "planned",
    currentPercent: 0,
    bootstrapCompletionPercent: BOOTSTRAP_COMPLETION_PERCENT,
    backgroundExpansionReservedPercent: BACKGROUND_EXPANSION_RESERVED_PERCENT,
    configuration: summarizeBootstrapInstallerInput(input),
    steps,
    currentStepId: steps[0]?.stepId,
    founderCanOpenBrowser: false,
    ownerLoginReady: false,
    primaryEngineVerified: false,
    basicTaskVerified: false,
    readyForHandoff: false,
    createdAt,
    updatedAt: createdAt,
  });
}

function ensureSequentialBootstrapStep(
  steps: BootstrapInstallStep[],
  stepIndex: number,
  nextStatus: BootstrapInstallStepStatus
): void {
  if (nextStatus === "pending") return;
  const blockingStep = steps
    .slice(0, stepIndex)
    .find((step) => step.status !== "completed" && step.status !== "skipped");
  if (blockingStep) {
    throw new Error(
      `Bootstrap is deterministic. Complete "${blockingStep.title}" before continuing.`
    );
  }
}

export function applyBootstrapInstallStepUpdate(
  snapshot: BootstrapInstallSnapshot,
  update: BootstrapInstallStepUpdate
): BootstrapInstallSnapshot {
  const stepIndex = snapshot.steps.findIndex((step) => step.stepId === update.stepId);
  if (stepIndex < 0) {
    throw new Error(`Unknown bootstrap step: ${update.stepId}`);
  }

  ensureSequentialBootstrapStep(snapshot.steps, stepIndex, update.status);

  const at = update.at || new Date().toISOString();
  const steps = snapshot.steps.map((step, index) => {
    if (index !== stepIndex) return step;
    if (update.status === "pending") {
      return {
        ...step,
        status: "pending" as BootstrapInstallStepStatus,
        startedAt: undefined,
        completedAt: undefined,
        errorSummary: undefined,
      };
    }
    if (update.status === "running") {
      return {
        ...step,
        status: "running" as BootstrapInstallStepStatus,
        startedAt: step.startedAt || at,
        completedAt: undefined,
        errorSummary: undefined,
      };
    }
    if (update.status === "failed") {
      return {
        ...step,
        status: "failed" as BootstrapInstallStepStatus,
        startedAt: step.startedAt || at,
        completedAt: undefined,
        errorSummary: update.errorSummary || "Bootstrap step failed.",
      };
    }
    return {
      ...step,
      status: update.status,
      startedAt: step.startedAt || at,
      completedAt: at,
      errorSummary: undefined,
    };
  });

  return recomputeBootstrapSnapshot({
    ...snapshot,
    steps,
    updatedAt: at,
  });
}

export interface BootstrapInstallSummary {
  status: BootstrapInstallStatus;
  progressLine: string;
  currentStepTitle: string;
  founderMessage: string;
  backgroundExpansionLine: string;
}

export function summarizeBootstrapInstallSnapshot(
  snapshot: BootstrapInstallSnapshot
): BootstrapInstallSummary {
  const currentStep =
    snapshot.steps.find((step) => step.stepId === snapshot.currentStepId) || snapshot.steps[0];

  const founderMessage = snapshot.readyForHandoff
    ? "ChipOS bootstrap reached founder handoff. The founder preview is ready and ChipOS can continue inside the live interface."
    : snapshot.founderCanOpenBrowser
      ? "ChipOS founder preview is reachable. The founder can prepare to sign in while the final bootstrap checks finish."
      : "ChipOS is still in deterministic bootstrap. The founder should wait until founder preview access is ready.";

  return {
    status: snapshot.status,
    progressLine:
      `${snapshot.currentPercent}% of bootstrap complete` +
      ` (${snapshot.bootstrapCompletionPercent}% is the bootstrap handoff target).`,
    currentStepTitle: currentStep ? currentStep.title : "Bootstrap planning",
    founderMessage,
    backgroundExpansionLine:
      `${snapshot.backgroundExpansionReservedPercent}% remains reserved for governed expansion after founder sign-in.`,
  };
}
