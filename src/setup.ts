import { spawnSync } from "node:child_process";
import type {
  EngineConnection,
  HumanLanguage,
  ProjectRoot,
  SetupLocalModelProbeArtifact,
  SetupLocalRuntimeProbeArtifact,
  SetupExecutionPlan,
  SetupExecutionMode,
  SetupLocalReadinessStatus,
  SetupStep,
  SetupStepStage,
  SetupStepKind,
  SkillPackage,
} from "./contracts.js";

export interface SetupStepTemplate {
  kind: SetupStepKind;
  stage: SetupStepStage;
  title: string;
  detail: string;
  weight: number;
  estimatedMinutes: number;
  order: number;
}

export function stageForSetupStepKind(kind: SetupStepKind): SetupStepStage {
  if (
    kind === "install_local_runtime" ||
    kind === "install_local_small_model" ||
    kind === "install_local_strong_model" ||
    kind === "prepare_starter_skills"
  ) {
    return "self_expansion";
  }
  return "bootstrap_core";
}

function localizedSetupTemplate(
  language: HumanLanguage,
  kind: SetupStepKind,
  order: number,
  weight: number,
  estimatedMinutes: number
): SetupStepTemplate {
  const stage = stageForSetupStepKind(kind);
  if (language === "de") {
    const copy: Record<SetupStepKind, { title: string; detail: string }> = {
      confirm_core_service_health: {
        title: "Core-Service bestaetigen",
        detail: "Pruefen, dass der ChipOS-Dienst stabil laeuft.",
      },
      confirm_owner_session_flow: {
        title: "Founder-Login bestaetigen",
        detail: "Pruefen, dass der Owner-Login im Browser funktioniert.",
      },
      confirm_primary_engine_health: {
        title: "Primaere Engine pruefen",
        detail: "Sicherstellen, dass Codex oder Claude verbunden und gesund ist.",
      },
      install_git_if_missing: {
        title: "Git bereitstellen",
        detail: "Git installieren, falls es auf dem Server fehlt.",
      },
      install_local_runtime: {
        title: "Lokale Runtime installieren",
        detail: "Die lokale Runtime fuer Local-fast- und Local-strong-Ausfuehrung vorbereiten.",
      },
      install_local_small_model: {
        title: "Kleines lokales Modell installieren",
        detail: "Das Local-fast-Modell fuer guenstige Routing-, Extraktions- und Prompt-Schritte bereitstellen.",
      },
      install_local_strong_model: {
        title: "Starkes lokales Modell installieren",
        detail: "Das Local-strong-Modell fuer reichere private Reasoning- und Fallback-Arbeit bereitstellen.",
      },
      scan_safe_project_roots: {
        title: "Sichere Projektpfade scannen",
        detail: "Server-Projekte in sicheren Standardpfaden erkennen.",
      },
      prepare_starter_skills: {
        title: "Starter-Skills vorbereiten",
        detail: "Erste offizielle Skills fuer spaetere Freigabe vorbereiten.",
      },
      run_environment_health_checks: {
        title: "Umgebungschecks ausfuehren",
        detail: "Basischecks fuer die Server-Umgebung sammeln.",
      },
    };
    return { kind, stage, weight, estimatedMinutes, order, ...copy[kind] };
  }

  if (language === "vi") {
    const copy: Record<SetupStepKind, { title: string; detail: string }> = {
      confirm_core_service_health: {
        title: "Xac nhan dich vu core",
        detail: "Kiem tra dich vu ChipOS dang chay on dinh.",
      },
      confirm_owner_session_flow: {
        title: "Xac nhan dang nhap founder",
        detail: "Dam bao founder co the dang nhap bang trinh duyet.",
      },
      confirm_primary_engine_health: {
        title: "Kiem tra engine chinh",
        detail: "Dam bao Codex hoac Claude dang ket noi va hoat dong tot.",
      },
      install_git_if_missing: {
        title: "Cai dat Git",
        detail: "Cai Git neu server chua co san.",
      },
      install_local_runtime: {
        title: "Cai dat local runtime",
        detail: "Chuan bi runtime cho local fast va local strong execution.",
      },
      install_local_small_model: {
        title: "Cai model local nho",
        detail: "Cai local fast model cho routing, extraction va lam sach prompt voi chi phi thap.",
      },
      install_local_strong_model: {
        title: "Cai model local manh",
        detail: "Cai local strong model cho private reasoning sau hon va fallback manh hon.",
      },
      scan_safe_project_roots: {
        title: "Quet project o vung an toan",
        detail: "Tim project trong cac duong dan server an toan mac dinh.",
      },
      prepare_starter_skills: {
        title: "Chuan bi starter skills",
        detail: "Chuan bi mot so skill chinh thuc de founder co the duyet sau.",
      },
      run_environment_health_checks: {
        title: "Chay health checks",
        detail: "Thu thap cac kiem tra co ban cho moi truong server.",
      },
    };
    return { kind, stage, weight, estimatedMinutes, order, ...copy[kind] };
  }

  const copy: Record<SetupStepKind, { title: string; detail: string }> = {
    confirm_core_service_health: {
      title: "Confirm core service health",
      detail: "Check that the ChipOS service is running stably.",
    },
    confirm_owner_session_flow: {
      title: "Confirm founder login flow",
      detail: "Make sure the owner can log in through the browser successfully.",
    },
    confirm_primary_engine_health: {
      title: "Confirm primary engine health",
      detail: "Verify that Codex or Claude is connected and healthy.",
    },
    install_git_if_missing: {
      title: "Install Git if missing",
      detail: "Install Git if the server does not already provide it.",
    },
    install_local_runtime: {
      title: "Install local runtime",
      detail: "Prepare the runtime that powers local fast and local strong execution.",
    },
    install_local_small_model: {
      title: "Install small local model",
      detail: "Install the local fast model for cheap routing, extraction, and prompt cleanup.",
    },
    install_local_strong_model: {
      title: "Install strong local model",
      detail: "Install the local strong model for richer private reasoning and stronger fallback work.",
    },
    scan_safe_project_roots: {
      title: "Scan safe project roots",
      detail: "Discover likely server projects in the default safe directories.",
    },
    prepare_starter_skills: {
      title: "Prepare starter skills",
      detail: "Prepare official starter skills for later founder approval.",
    },
    run_environment_health_checks: {
      title: "Run environment health checks",
      detail: "Collect basic health checks for the server environment.",
    },
  };
  return { kind, stage, weight, estimatedMinutes, order, ...copy[kind] };
}

export function buildDefaultSetupStepTemplates(language: HumanLanguage): SetupStepTemplate[] {
  return [
    localizedSetupTemplate(language, "confirm_core_service_health", 1, 10, 1),
    localizedSetupTemplate(language, "confirm_owner_session_flow", 2, 10, 1),
    localizedSetupTemplate(language, "confirm_primary_engine_health", 3, 15, 2),
    localizedSetupTemplate(language, "install_git_if_missing", 4, 10, 2),
    localizedSetupTemplate(language, "install_local_runtime", 5, 15, 4),
    localizedSetupTemplate(language, "install_local_small_model", 6, 10, 4),
    localizedSetupTemplate(language, "install_local_strong_model", 7, 10, 5),
    localizedSetupTemplate(language, "scan_safe_project_roots", 8, 10, 2),
    localizedSetupTemplate(language, "prepare_starter_skills", 9, 5, 2),
    localizedSetupTemplate(language, "run_environment_health_checks", 10, 5, 2),
  ];
}

function commandEnvironment(env?: Record<string, string | undefined>): NodeJS.ProcessEnv {
  return {
    ...process.env,
    ...(env || {}),
  };
}

function runCommand(command: string, args: string[], env?: Record<string, string | undefined>): {
  ok: boolean;
  stdout: string;
} {
  try {
    const result = spawnSync(command, args, {
      encoding: "utf8",
      env: commandEnvironment(env),
      timeout: 1500,
    });
    return {
      ok: result.status === 0,
      stdout: typeof result.stdout === "string" ? result.stdout : "",
    };
  } catch {
    return {
      ok: false,
      stdout: "",
    };
  }
}

function commandAvailable(
  command: string,
  args: string[] = ["--version"],
  env?: Record<string, string | undefined>
): boolean {
  return runCommand(command, args, env).ok;
}

function hasConnectedLocalEngine(
  engines: EngineConnection[],
  kind: Extract<EngineConnection["kind"], "local_small" | "local_strong">
): boolean {
  return engines.some((engine) => engine.kind === kind && engine.status === "connected");
}

function localEngineStatusPriority(status: SetupLocalReadinessStatus): number {
  if (status === "connected") return 5;
  if (status === "degraded") return 4;
  if (status === "installing") return 3;
  if (status === "disconnected") return 2;
  if (status === "configured") return 1;
  return 0;
}

function representativeLocalEngine(
  engines: EngineConnection[],
  kind: Extract<EngineConnection["kind"], "local_small" | "local_strong">
): EngineConnection | null {
  const matches = engines.filter((engine) => engine.kind === kind);
  if (!matches.length) return null;
  return (
    matches
      .slice()
      .sort((left, right) => {
        const rankDelta = localEngineStatusPriority(right.status) - localEngineStatusPriority(left.status);
        if (rankDelta) return rankDelta;
        return right.updatedAt.localeCompare(left.updatedAt);
      })[0] || null
  );
}

function localModelStatus(input: {
  engines: EngineConnection[];
  kind: Extract<EngineConnection["kind"], "local_small" | "local_strong">;
  configured: boolean;
  detectedInstalled: boolean;
  providerPathReady: boolean;
}): SetupLocalReadinessStatus {
  const engine = representativeLocalEngine(input.engines, input.kind);
  if (engine) {
    if (engine.status === "connected" && !input.providerPathReady) {
      return "configured";
    }
    return engine.status;
  }
  if (input.detectedInstalled && input.providerPathReady) return "connected";
  if (input.configured || input.detectedInstalled) return "configured";
  return "missing";
}

function parseOllamaModelInventory(output: string): string[] {
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !/^name\s+/i.test(line))
    .map((line) => line.split(/\s+/)[0] || "")
    .filter(Boolean);
}

function normalizedModelName(value: string | undefined): string {
  return String(value || "").trim().toLowerCase();
}

function configuredLocalVendor(env: Record<string, string | undefined>): string {
  return String(env.CHIPOS_LOCAL_VENDOR || "").trim().toLowerCase() || "ollama";
}

function configuredLocalModelName(
  env: Record<string, string | undefined>,
  kind: "local_small" | "local_strong"
): string | undefined {
  if (kind === "local_small") {
    const model = String(env.CHIPOS_LOCAL_SMALL_MODEL || env.CHIPOS_LOCAL_MODEL || "").trim();
    return model || undefined;
  }
  const model = String(env.CHIPOS_LOCAL_STRONG_MODEL || "").trim();
  return model || undefined;
}

function localProviderPathReady(
  env: Record<string, string | undefined>,
  kind: "runtime" | "local_small" | "local_strong"
): boolean {
  const vendor = configuredLocalVendor(env);
  if (vendor !== "ollama") return false;
  const readyFlag = String(env.CHIPOS_LOCAL_PROVIDER_READY || "").trim() === "1";
  const singleModelConfigured = Boolean(String(env.CHIPOS_LOCAL_MODEL || "").trim());
  if (kind === "runtime") {
    return readyFlag || singleModelConfigured;
  }
  if (kind === "local_small") {
    return readyFlag || singleModelConfigured;
  }
  return readyFlag && Boolean(configuredLocalModelName(env, "local_strong"));
}

export function probeLocalRuntimeBringup(
  envInput?: Record<string, string | undefined>
): SetupLocalRuntimeProbeArtifact {
  const env = envInput || process.env;
  const vendor = configuredLocalVendor(env);
  const configuredVendor = String(env.CHIPOS_LOCAL_VENDOR || "").trim() || undefined;
  const configuredSmallModel = configuredLocalModelName(env, "local_small");
  const configuredStrongModel = configuredLocalModelName(env, "local_strong");
  const locallyConfigured = Boolean(configuredVendor || configuredSmallModel || configuredStrongModel);
  const providerReady = localProviderPathReady(env, "runtime");

  if (vendor !== "ollama") {
    return {
      vendor,
      commandAvailable: false,
      runtimeReachable: false,
      runtimeStatus: locallyConfigured ? "configured" : "missing",
      providerPathReady: false,
      configuredVendor,
      configuredSmallModel,
      configuredStrongModel,
      installedModels: [],
      autoInstallAttempted: false,
      detail: locallyConfigured
        ? `ChipOS found a configured local vendor (${vendor}), but built-in bring-up currently supports only Ollama. No automatic install was attempted.`
        : "No supported local runtime is configured yet.",
    };
  }

  const commandPresent = commandAvailable("ollama", ["--version"], env);
  const listResult = commandPresent ? runCommand("ollama", ["list"], env) : { ok: false, stdout: "" };
  const installedModels = listResult.ok
    ? parseOllamaModelInventory(listResult.stdout).map((entry) => normalizedModelName(entry))
    : [];
  const runtimeReachable = listResult.ok;
  const runtimeStatus: SetupLocalReadinessStatus = runtimeReachable
    ? providerReady
      ? "connected"
      : "configured"
    : commandPresent || locallyConfigured
      ? "configured"
      : "missing";

  let detail = "No supported local runtime is configured yet.";
  if (runtimeReachable) {
    detail = providerReady
      ? installedModels.length
        ? `Verified the Ollama runtime and found ${installedModels.length} installed local model${installedModels.length === 1 ? "" : "s"}.`
        : "Verified the Ollama runtime. It is reachable, but no local models are installed yet."
      : "Verified the Ollama runtime, but this ChipOS process is not configured to route through it yet. Restart through the local launcher or enable the local provider path. No auto-install was attempted.";
  } else if (commandPresent) {
    detail = "Ollama is installed, but the local runtime is not reachable yet. ChipOS did not auto-start it.";
  } else if (locallyConfigured) {
    detail = "ChipOS found local runtime configuration, but Ollama is not installed or not on PATH. ChipOS did not auto-install it.";
  }

  return {
    vendor,
    commandAvailable: commandPresent,
    runtimeReachable,
    runtimeStatus,
    providerPathReady: providerReady,
    configuredVendor,
    configuredSmallModel,
    configuredStrongModel,
    installedModels,
    autoInstallAttempted: false,
    detail,
  };
}

export function probeLocalModelBringup(input: {
  env?: Record<string, string | undefined>;
  kind: "local_small" | "local_strong";
}): SetupLocalModelProbeArtifact {
  const env = input.env || process.env;
  const runtime = probeLocalRuntimeBringup(env);
  const configuredModel = configuredLocalModelName(env, input.kind);
  const normalizedConfiguredModel = normalizedModelName(configuredModel);
  const providerPathReady = localProviderPathReady(env, input.kind);
  const installed = Boolean(
    normalizedConfiguredModel &&
      runtime.runtimeReachable &&
      runtime.installedModels.includes(normalizedConfiguredModel)
  );
  const modelStatus: SetupLocalReadinessStatus = installed && providerPathReady
    ? "connected"
    : runtime.runtimeReachable
      ? configuredModel
        ? "configured"
        : "missing"
      : runtime.runtimeStatus === "missing"
        ? "missing"
        : "configured";
  const label = input.kind === "local_strong" ? "local strong" : "local fast";

  let detail = `No ${label} model is configured yet.`;
  if (!runtime.runtimeReachable) {
    detail = "The local runtime is not reachable yet, so ChipOS cannot verify this model safely.";
  } else if (!configuredModel) {
    detail = `No ${label} model is configured. ChipOS did not auto-download a default model.`;
  } else if (installed && providerPathReady) {
    detail = `Verified the ${label} model "${configuredModel}" locally through Ollama.`;
  } else if (installed) {
    detail = `The configured ${label} model "${configuredModel}" is installed locally, but this ChipOS process is not configured to route to it yet. Restart through the local launcher or enable the local provider path. ChipOS did not auto-download it.`;
  } else {
    detail = `The configured ${label} model "${configuredModel}" is not installed locally. ChipOS did not auto-download it.`;
  }

  return {
    kind: input.kind,
    vendor: runtime.vendor,
    configuredModel,
    runtimeReachable: runtime.runtimeReachable,
    modelStatus,
    providerPathReady,
    installed,
    installedModels: runtime.installedModels,
    autoInstallAttempted: false,
    detail,
  };
}

export interface SetupEnvironmentSnapshot {
  gitAvailable: boolean;
  localRuntimeAvailable: boolean;
  localSmallModelReady: boolean;
  localStrongModelReady: boolean;
  localRuntimeStatus: SetupLocalReadinessStatus;
  localSmallModelStatus: SetupLocalReadinessStatus;
  localStrongModelStatus: SetupLocalReadinessStatus;
  starterSkillsReady: boolean;
  environmentChecksRan: boolean;
}

export function detectSetupEnvironment(input: {
  env?: Record<string, string | undefined>;
  engines?: EngineConnection[];
  officialSkillPackages?: SkillPackage[];
}): SetupEnvironmentSnapshot {
  const env = input.env || process.env;
  const engines = input.engines || [];
  const gitAvailable = commandAvailable("git", ["--version"], env);
  const runtimeProbe = probeLocalRuntimeBringup(env);
  const smallProbe = probeLocalModelBringup({ env, kind: "local_small" });
  const strongProbe = probeLocalModelBringup({ env, kind: "local_strong" });
  const localRuntimeConfigured = Boolean(
    String(env.CHIPOS_LOCAL_VENDOR || "").trim() ||
      String(env.CHIPOS_LOCAL_ID || "").trim() ||
      String(env.CHIPOS_LOCAL_MODEL || "").trim() ||
      String(env.CHIPOS_LOCAL_SMALL_MODEL || "").trim() ||
      String(env.CHIPOS_LOCAL_STRONG_MODEL || "").trim()
  );
  const localSmallConfigured = Boolean(String(env.CHIPOS_LOCAL_SMALL_MODEL || env.CHIPOS_LOCAL_MODEL || "").trim());
  const localStrongConfigured = Boolean(String(env.CHIPOS_LOCAL_STRONG_MODEL || "").trim());
  const localSmallConnected = hasConnectedLocalEngine(engines, "local_small") && smallProbe.providerPathReady;
  const localStrongConnected = hasConnectedLocalEngine(engines, "local_strong") && strongProbe.providerPathReady;
  const localRuntimeStatus: SetupLocalReadinessStatus =
    localSmallConnected || localStrongConnected
      ? "connected"
      : runtimeProbe.runtimeStatus === "connected"
        ? "connected"
        : localRuntimeConfigured || runtimeProbe.commandAvailable || runtimeProbe.runtimeReachable
          ? "configured"
          : "missing";
  const localSmallModelStatus = localModelStatus({
    engines,
    kind: "local_small",
    configured: localSmallConfigured,
    detectedInstalled: smallProbe.installed,
    providerPathReady: smallProbe.providerPathReady,
  });
  const localStrongModelStatus = localModelStatus({
    engines,
    kind: "local_strong",
    configured: localStrongConfigured,
    detectedInstalled: strongProbe.installed,
    providerPathReady: strongProbe.providerPathReady,
  });
  const localRuntimeAvailable = localRuntimeStatus === "connected";
  const localSmallModelReady = localSmallModelStatus === "connected";
  const localStrongModelReady = localStrongModelStatus === "connected";

  return {
    gitAvailable,
    localRuntimeAvailable,
    localSmallModelReady,
    localStrongModelReady,
    localRuntimeStatus,
    localSmallModelStatus,
    localStrongModelStatus,
    starterSkillsReady: Boolean((input.officialSkillPackages || []).length),
    environmentChecksRan: true,
  };
}

function localizedSetupExecutionPrompt(input: {
  language: HumanLanguage;
  step: SetupStep;
  project: ProjectRoot | null;
}): string {
  const projectLabel = input.project?.label || input.project?.rootPath || "the active workspace";
  const projectRoot = input.project?.rootPath;

  switch (input.step.kind) {
    case "confirm_primary_engine_health":
      if (input.language === "de") {
        return "Pruefe die primaere Engine-Verbindung fuer ChipOS und erklaere kurz, ob Codex oder Claude gesund verbunden ist.";
      }
      if (input.language === "vi") {
        return "Hay kiem tra ket noi engine chinh cua ChipOS va giai thich ngan gon xem Codex hoac Claude da ket noi on dinh chua.";
      }
      return "Check the primary engine connection for ChipOS and briefly explain whether Codex or Claude is connected and healthy.";
    case "install_git_if_missing":
      if (input.language === "de") {
        return "Pruefe, ob Git auf dem Server verfuegbar ist. Falls Git fehlt, installiere es sicher und erklaere kurz, was geaendert wurde.";
      }
      if (input.language === "vi") {
        return "Hay kiem tra xem Git da co tren server chua. Neu chua co, hay cai dat Git an toan va giai thich ngan gon da thay doi gi.";
      }
      return "Check whether Git is available on the server. If Git is missing, install it safely and explain briefly what changed.";
    case "install_local_runtime":
      if (input.language === "de") {
        return "Bereite die lokale Runtime fuer ChipOS vor und erklaere kurz, ob Local-fast und Local-strong jetzt ausgefuehrt werden koennen.";
      }
      if (input.language === "vi") {
        return "Hay chuan bi local runtime cho ChipOS va giai thich ngan gon local fast va local strong da san sang den muc nao.";
      }
      return "Prepare the local runtime for ChipOS and explain briefly whether local fast and local strong can now run.";
    case "install_local_small_model":
      if (input.language === "de") {
        return "Installiere oder verbinde das Local-fast-Modell fuer guenstige Routing- und Extraktionsarbeit und bestaetige den aktiven Modellpfad.";
      }
      if (input.language === "vi") {
        return "Hay cai dat hoac ket noi local fast model cho routing, extraction va lam sach prompt, sau do xac nhan model dang hoat dong.";
      }
      return "Install or connect the local fast model for cheap routing, extraction, and prompt cleanup, then confirm which model path is active.";
    case "install_local_strong_model":
      if (input.language === "de") {
        return "Installiere oder verbinde das Local-strong-Modell fuer reichere private Reasoning-Arbeit in ChipOS und bestaetige den aktiven Modellpfad.";
      }
      if (input.language === "vi") {
        return "Hay cai dat hoac ket noi local strong model cho private reasoning sau hon trong ChipOS va xac nhan model dang hoat dong.";
      }
      return "Install or connect the local strong model for richer private reasoning in ChipOS and confirm which model path is active.";
    case "prepare_starter_skills":
      if (input.language === "de") {
        return `Pruefe die offiziellen Starter-Skills fuer ${projectLabel} und fasse kurz zusammen, welche Skill-Pakete als naechstes vorbereitet werden sollten.`;
      }
      if (input.language === "vi") {
        return `Hay kiem tra cac starter skill chinh thuc cho ${projectLabel} va tom tat ngan gon goi skill nao nen duoc chuan bi tiep theo.`;
      }
      return `Review the official starter skills for ${projectLabel} and summarize which skill packages should be prepared next.`;
    case "run_environment_health_checks":
      if (input.language === "de") {
        return `Fuehre kurze Basis-Checks fuer die Server-Umgebung${projectRoot ? ` bei ${projectRoot}` : ""} aus und fasse die wichtigsten Ergebnisse zusammen.`;
      }
      if (input.language === "vi") {
        return `Hay chay cac health check co ban cho moi truong server${projectRoot ? ` tai ${projectRoot}` : ""} va tom tat ket qua quan trong nhat.`;
      }
      return `Run basic health checks for the server environment${projectRoot ? ` at ${projectRoot}` : ""} and summarize the most important results.`;
    default:
      if (input.language === "de") {
        return `Arbeite den Setup-Schritt "${input.step.title}" fuer ChipOS ab und erklaere das Ergebnis klar.`;
      }
      if (input.language === "vi") {
        return `Hay xu ly buoc setup "${input.step.title}" cho ChipOS va giai thich ro ket qua.`;
      }
      return `Carry out the ChipOS setup step "${input.step.title}" and explain the result clearly.`;
  }
}

function appAndSkillForSetupStep(step: SetupStep): Pick<SetupExecutionPlan, "requestedAppId" | "requestedSkillId"> {
  if (
    step.kind === "scan_safe_project_roots" ||
    step.kind === "prepare_starter_skills" ||
    step.kind === "run_environment_health_checks"
  ) {
    return {
      requestedAppId: "general",
      requestedSkillId: "general_answer",
    };
  }
  return {
    requestedAppId: "code",
    requestedSkillId: "code_change",
  };
}

function executionModeForSetupStep(step: SetupStep): SetupExecutionMode {
  if (
    step.kind === "install_local_runtime" ||
    step.kind === "install_local_small_model" ||
    step.kind === "install_local_strong_model" ||
    step.kind === "scan_safe_project_roots" ||
    step.kind === "prepare_starter_skills" ||
    step.kind === "run_environment_health_checks"
  ) {
    return "builtin";
  }
  return "task_dispatch";
}

export function buildSetupExecutionPlan(input: {
  language: HumanLanguage;
  step: SetupStep;
  project: ProjectRoot | null;
}): SetupExecutionPlan {
  const appAndSkill = appAndSkillForSetupStep(input.step);
  return {
    setupStepId: input.step.setupStepId,
    kind: input.step.kind,
    stage: input.step.stage,
    executionMode: executionModeForSetupStep(input.step),
    title: input.step.title,
    detail: input.step.detail,
    prompt: localizedSetupExecutionPrompt(input),
    requestedAppId: appAndSkill.requestedAppId,
    requestedSkillId: appAndSkill.requestedSkillId,
  };
}
