import crypto from "node:crypto";
import path from "node:path";
import { classifyRisk, evaluateConstitution, resolveMovement } from "./constitution.js";
import type {
  ApiCredential,
  AuditEvent,
  ChannelMessage,
  ChannelMessagePage,
  ChatSessionBootstrap,
  ChatSessionGuidance,
  Channel,
  EngineConnection,
  FrontierAnalytics,
  FrontierDispatchResult,
  FrontierCoverage,
  FrontierMergeResult,
  FrontierMergeMode,
  FrontierObjective,
  FrontierRecoveryResult,
  FrontierReviewDecision,
  FrontierShard,
  FrontierSnapshot,
  FrontierStructuredRecord,
  FrontierStructuredResult,
  FrontierTriageResult,
  FrontierValidationResult,
  FrontierValidationStatus,
  GlyphSignal,
  OnboardingSnapshot,
  OwnerHandoffToken,
  OwnerProfile,
  OwnerSecret,
  OwnerSession,
  ProjectRoot,
  ProjectDiscoveryCandidate,
  RecoveryState,
  InstallReadiness,
  SetupGuidanceSummary,
  SetupDispatchResult,
  SetupExecutionPlan,
  SetupHealthCheckArtifact,
  SetupPlan,
  SetupProgressSnapshot,
  SetupPrimaryEngineProbeArtifact,
  SetupStep,
  SetupStepArtifacts,
  SetupStepStatus,
  SetupStarterSkillArtifact,
  SkillInstallation,
  StagedRevision,
  EngineVerificationResult,
  WorkspaceChannelPreference,
  PolicyDecision,
  LaneName,
  OperatingMode,
  TaskDetail,
  TaskPlan,
  TaskRecord,
  TaskRecordPage,
  TaskRequest,
  TaskStatus,
  WorkerBackend,
  WorkerSessionDetail,
  WorkerSession,
  WorkerSessionPage,
} from "./contracts.js";
import { AuditJournalStore } from "./audit-journal.js";
import {
  FileAuditDeadLetterStore,
  makeAuditMirror,
  replayAuditDeadLetters,
  type AuditDeadLetterReplayResult,
  type AuditMirror,
  type AuditMirrorFailureRecord,
} from "./audit-mirror.js";
import { AuditStore, type AuditChainVerification } from "./audit.js";
import { AuthStore, hashPassword, verifyPassword } from "./auth.js";
import { EngineAuthStateFileStore, EngineAuthStateStore } from "./engine-auth-state.js";
import {
  buildManagedAccountLoginProvider,
  detectEngineCliPathStatus,
  type EngineGatewayRunner,
  verifyAccountLoginEngineConnection,
} from "./engine-gateway.js";
import { buildSetupGlyphState, buildTaskGlyphState } from "./glyphs.js";
import { InstanceStateStore } from "./instance-state.js";
import { MemoryStore } from "./memory.js";
import {
  buildLocalizedOnboardingAction,
  buildChatSessionPrompts,
  buildChatSessionWarnings,
  buildOnboardingMessage,
  buildOnboardingNextActions,
} from "./onboarding.js";
import { CompanyPolicyStore, classifyDataSensitivity, resolvePolicyDecision } from "./policy.js";
import { OwnerAuthStateFileStore } from "./owner-auth-state.js";
import { Registry } from "./registry.js";
import { buildRetrievalPlan, executeRetrieval } from "./retrieval.js";
import { ProviderRegistry, buildManagedEngineProvider, verifyPrimaryEngineCredential } from "./providers.js";
import { discoverProjects } from "./project-discovery.js";
import { RevisionWorkspaceManager } from "./revision-workspace.js";
import { Runtime } from "./runtime.js";
import {
  buildDefaultSetupStepTemplates,
  buildSetupExecutionPlan,
  detectSetupEnvironment,
  probeLocalModelBringup,
  probeLocalRuntimeBringup,
  type SetupEnvironmentSnapshot,
} from "./setup.js";
import { KernelStateStore } from "./storage.js";
import { importOpenClawSkill as importOpenClawSkillPackage } from "./openclaw-skill-importer.js";
import { resolveCapabilityEngine } from "./decision-engine.js";

function makeTaskId(): string {
  return `task_${crypto.randomBytes(16).toString("hex")}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function plusDays(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function plusMinutes(minutes: number): string {
  return new Date(Date.now() + minutes * 60 * 1000).toISOString();
}

function positiveIntegerFromEnv(name: string): number | undefined {
  const raw = process.env[name];
  if (!raw) return undefined;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined;
  return Math.floor(parsed);
}

function discoveryRootsFromEnv(): string[] | undefined {
  const raw = process.env.CHIPOS_PROJECT_DISCOVERY_ROOTS;
  if (!raw) return undefined;
  const roots = raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  return roots.length ? roots : undefined;
}

function normalizedDiscoveryRootsFromEnv(): string[] {
  return (discoveryRootsFromEnv() || []).map((root) => path.resolve(root));
}

function isPathWithinRoot(candidatePath: string, allowedRoot: string): boolean {
  const relative = path.relative(allowedRoot, candidatePath);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function assertExistingProjectRootAllowed(rootPath: string): string {
  const configuredRoots = normalizedDiscoveryRootsFromEnv();
  if (!configuredRoots.length) {
    throw new Error(
      "CHIPOS_PROJECT_DISCOVERY_ROOTS must be configured before binding existing server projects."
    );
  }
  const normalizedRootPath = path.resolve(rootPath);
  if (!configuredRoots.some((allowedRoot) => isPathWithinRoot(normalizedRootPath, allowedRoot))) {
    throw new Error("Project root must stay within configured CHIPOS_PROJECT_DISCOVERY_ROOTS.");
  }
  return normalizedRootPath;
}

function effectiveOperatingMode(engine: EngineConnection | null): OperatingMode {
  if (!engine) return "local_fallback";
  return engine.status === "connected" ? "primary_engine" : "local_fallback";
}

function dedupeList(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

type InstallRequirementKey =
  | "owner_claim"
  | "bound_project"
  | "recovery_review"
  | "primary_engine"
  | "local_runtime"
  | "local_small_model"
  | "local_strong_model"
  | "setup_failed"
  | "setup_paused"
  | "setup_remaining";

function localizeInstallRequirement(
  language: OwnerProfile["preferredLanguage"],
  key: InstallRequirementKey
): string {
  if (language === "de") {
    if (key === "owner_claim") return "Schliesse den Owner-Claim und die Anmeldung ab.";
    if (key === "bound_project") return "Binde den Founder-Workspace an ein aktives Projekt.";
    if (key === "recovery_review") return "Pruefe zuerst den Recovery-Zustand, bevor weitere Live-Aenderungen weiterlaufen.";
    if (key === "primary_engine") return "Verbinde und pruefe eine primaere Engine.";
    if (key === "local_runtime") return "Installiere die lokale Runtime.";
    if (key === "local_small_model") return "Installiere das lokale Fast-Modell.";
    if (key === "local_strong_model") return "Installiere das lokale Strong-Modell.";
    if (key === "setup_failed") return "Behebe den fehlgeschlagenen Hintergrund-Setup-Schritt.";
    if (key === "setup_paused") return "Setze den pausierten Hintergrund-Setup-Plan fort.";
    return "Schliesse die verbleibenden Hintergrund-Setup-Schritte ab.";
  }
  if (language === "vi") {
    if (key === "owner_claim") return "Hoan tat owner claim va quy trinh dang nhap.";
    if (key === "bound_project") return "Gan founder workspace vao project dang duoc su dung.";
    if (key === "recovery_review") return "Xem lai recovery truoc khi tiep tuc cac thay doi live.";
    if (key === "primary_engine") return "Ket noi va xac minh mot primary engine.";
    if (key === "local_runtime") return "Cai dat local runtime.";
    if (key === "local_small_model") return "Cai dat local fast model.";
    if (key === "local_strong_model") return "Cai dat local strong model.";
    if (key === "setup_failed") return "Khac phuc buoc background setup bi loi.";
    if (key === "setup_paused") return "Tiep tuc background setup dang tam dung.";
    return "Hoan tat cac buoc background setup con lai.";
  }
  if (key === "owner_claim") return "Complete the owner claim and sign-in flow.";
  if (key === "bound_project") return "Bind the founder workspace to the active session project.";
  if (key === "recovery_review") return "Review recovery before more live changes continue.";
  if (key === "primary_engine") return "Connect and verify a primary engine.";
  if (key === "local_runtime") return "Install the local runtime.";
  if (key === "local_small_model") return "Install the local fast model.";
  if (key === "local_strong_model") return "Install the local strong model.";
  if (key === "setup_failed") return "Resolve the failed background setup step.";
  if (key === "setup_paused") return "Resume the paused background setup plan.";
  return "Finish the remaining background setup steps.";
}

function localizeInstallReadinessState(input: {
  language: OwnerProfile["preferredLanguage"];
  status: InstallReadiness["status"];
  primaryEngineReady: boolean;
}): Pick<InstallReadiness, "title" | "summary"> {
  const { language, status, primaryEngineReady } = input;
  if (language === "de") {
    if (status === "recovery_blocked") {
      return {
        title: "Recovery-Pruefung noetig",
        summary:
          "ChipOS ist erreichbar, aber der Recovery-Zustand muss zuerst geprueft werden, bevor diese Installation als gesund gelten kann.",
      };
    }
    if (status === "awaiting_owner") {
      return {
        title: "Owner-Handoff ausstehend",
        summary:
          "ChipOS laeuft, aber der Owner-Claim und die Anmeldung muessen noch abgeschlossen werden.",
      };
    }
    if (status === "bootstrap_incomplete") {
      return {
        title: "Bootstrap unvollstaendig",
        summary:
          "ChipOS ist live, aber der Founder-Workspace ist noch nicht wirklich an das aktive Sitzungsprojekt gebunden.",
      };
    }
    if (status === "engine_connected") {
      return {
        title: "Engine verbunden",
        summary:
          "ChipOS hat jetzt eine verifizierte primaere Engine, aber der echte lokale Runtime- und Modellpfad ist noch nicht komplett.",
      };
    }
    if (status === "local_runtime_complete") {
      return {
        title: "Lokale Runtime komplett",
        summary:
          "ChipOS hat jetzt eine verifizierte primaere Engine und einen echten lokalen Runtime-Pfad, aber das restliche Hintergrund-Setup muss noch sauber abschliessen.",
      };
    }
    if (status === "fully_ready") {
      return {
        title: "Voll bereit",
        summary:
          "ChipOS hat Owner-Zugriff, einen gebundenen Founder-Workspace, eine verifizierte primaere Engine und abgeschlossenes Hintergrund-Setup.",
      };
    }
    return {
      title: "Fallback nutzbar",
      summary: primaryEngineReady
        ? "ChipOS ist im Founder-Workspace nutzbar, aber das Hintergrund-Setup laeuft noch weiter, bevor die Installation voll bereit ist."
        : "ChipOS ist im Founder-Workspace nutzbar, laeuft aber noch im Fallback, bis primaere Engine und Hintergrund-Setup vollstaendig sind.",
    };
  }
  if (language === "vi") {
    if (status === "recovery_blocked") {
      return {
        title: "Can xem recovery",
        summary:
          "ChipOS da co the truy cap, nhung trang thai recovery can duoc xem lai truoc khi coi cai dat nay la on dinh.",
      };
    }
    if (status === "awaiting_owner") {
      return {
        title: "Dang cho owner handoff",
        summary:
          "ChipOS dang chay, nhung owner claim va dang nhap van chua hoan tat.",
      };
    }
    if (status === "bootstrap_incomplete") {
      return {
        title: "Bootstrap chua xong",
        summary:
          "ChipOS da live, nhung founder workspace van chua duoc gan dung vao project cua phien hien tai.",
      };
    }
    if (status === "engine_connected") {
      return {
        title: "Engine da ket noi",
        summary:
          "ChipOS da xac minh xong primary engine, nhung duong local runtime va model that van chua hoan tat.",
      };
    }
    if (status === "local_runtime_complete") {
      return {
        title: "Local runtime hoan tat",
        summary:
          "ChipOS da co primary engine da xac minh va duong local that, nhung background setup con lai van can hoan tat sach se.",
      };
    }
    if (status === "fully_ready") {
      return {
        title: "Da san sang day du",
        summary:
          "ChipOS da co owner access, founder workspace da duoc gan dung, primary engine da duoc xac minh, va background setup da hoan tat.",
      };
    }
    return {
      title: "Fallback co the dung",
      summary: primaryEngineReady
        ? "ChipOS co the dung trong founder workspace, nhung background setup van dang hoan tat truoc khi cai dat thuc su san sang."
        : "ChipOS co the dung trong founder workspace, nhung van dang o fallback cho den khi primary engine va background setup hoan tat.",
    };
  }
  if (status === "recovery_blocked") {
    return {
      title: "Recovery review required",
      summary: "ChipOS can be reached, but recovery must be reviewed before this install can be treated as healthy.",
    };
  }
  if (status === "awaiting_owner") {
    return {
      title: "Awaiting owner handoff",
      summary: "ChipOS is running, but the owner claim and sign-in flow still need to be completed.",
    };
  }
  if (status === "bootstrap_incomplete") {
    return {
      title: "Bootstrap incomplete",
      summary: "ChipOS is live, but the founder workspace is not actually bound to the active session project yet.",
    };
  }
  if (status === "engine_connected") {
    return {
      title: "Engine connected",
      summary: "ChipOS now has a verified primary engine, but the real local runtime and model path is not complete yet.",
    };
  }
  if (status === "local_runtime_complete") {
    return {
      title: "Local runtime complete",
      summary: "ChipOS now has a verified primary engine and a real local runtime path, but the remaining background setup still has to finish cleanly.",
    };
  }
  if (status === "fully_ready") {
    return {
      title: "Fully ready",
      summary: "ChipOS has owner access, a bound founder workspace, a verified primary engine, and completed background setup.",
    };
  }
  return {
    title: "Fallback usable",
    summary: primaryEngineReady
      ? "ChipOS is usable from the founder workspace, but background setup is still finishing before the install is fully ready."
      : "ChipOS is usable from the founder workspace, but it is still running in fallback mode until the primary engine and background setup are complete.",
  };
}

function buildEnginePathChoices(input: {
  language: OwnerProfile["preferredLanguage"];
  primaryEngine: EngineConnection | null;
  verificationStatus: SetupPrimaryEngineProbeArtifact["verificationStatus"];
  action?: SetupPrimaryEngineProbeArtifact["nextAction"];
}): SetupPrimaryEngineProbeArtifact["enginePathChoices"] {
  const { language, primaryEngine, verificationStatus, action } = input;
  const codex = detectEngineCliPathStatus("codex");
  const claude = detectEngineCliPathStatus("claude");
  const connectedFlavor = primaryEngine?.status === "connected" ? primaryEngine.installerFlavor : null;
  const connectedAuthMode = primaryEngine?.status === "connected" ? primaryEngine.authMode : null;
  const chooseTitle =
    language === "de"
      ? "Waehle, wie ChipOS denken und laufen soll"
      : language === "vi"
        ? "Chon cach ChipOS suy nghi va chay"
        : "Choose how ChipOS should think and run";
  const accountGatewayDetail = (label: string, detected: boolean, configured: boolean) => {
    if (configured) {
      return `${label} account gateway is configured. ChipOS can verify this path without asking for a raw API key.`;
    }
    if (detected) {
      return `${label} CLI is on PATH, but ChipOS still needs a safe account gateway adapter before this path can be verified.`;
    }
    return `${label} CLI is not detected on PATH yet. Install or expose the CLI, then configure the safe account gateway adapter.`;
  };
  const choices: SetupPrimaryEngineProbeArtifact["enginePathChoices"] = [
    {
      pathId: "codex_cli",
      title: "Use Codex CLI",
      detail:
        accountGatewayDetail("Codex", codex.cliDetected, codex.gatewayConfigured) +
        (!codex.gatewayConfigured && !codex.cliDetected
          ? ` ${chooseTitle} remains the next owner decision before fully_ready.`
          : ""),
      status:
        connectedFlavor === "codex" && connectedAuthMode === "account_login"
          ? "verified"
          : codex.gatewayConfigured
            ? "available"
            : "needs_setup",
      installerFlavor: "codex",
      authMode: "account_login",
      commandDetected: codex.cliDetected,
      gatewayConfigured: codex.gatewayConfigured,
      recommended: codex.gatewayConfigured || codex.cliDetected || !primaryEngine,
      nextAction: action,
    },
    {
      pathId: "claude_cli",
      title: "Use Claude CLI",
      detail: accountGatewayDetail("Claude", claude.cliDetected, claude.gatewayConfigured),
      status:
        connectedFlavor === "claude" && connectedAuthMode === "account_login"
          ? "verified"
          : claude.gatewayConfigured
            ? "available"
            : "needs_setup",
      installerFlavor: "claude",
      authMode: "account_login",
      commandDetected: claude.cliDetected,
      gatewayConfigured: claude.gatewayConfigured,
      recommended: !codex.gatewayConfigured && !codex.cliDetected && (claude.gatewayConfigured || claude.cliDetected),
      nextAction: action,
    },
    {
      pathId: "api_key",
      title: "Connect API key",
      detail: "Advanced path: verify Codex/OpenAI or Claude/Anthropic with a secret entered through the safe config or session-only form.",
      status: connectedAuthMode === "api_key" && verificationStatus === "connected" ? "verified" : "advanced",
      installerFlavor: primaryEngine?.installerFlavor || "codex",
      authMode: "api_key",
      recommended: false,
      nextAction: action,
    },
    {
      pathId: "local_model_later",
      title: "Use local model later",
      detail: "Keep the founder workspace usable in fallback while you defer primary-engine setup and local model installation.",
      status: "deferred",
      recommended: false,
    },
    {
      pathId: "human_guidance",
      title: "Get guidance",
      detail: "Branch into a managed or human-guided setup path instead of forcing an API key or unsafe local guess.",
      status: "guidance",
      recommended: false,
    },
  ];
  return choices;
}

function localizedEnginePathPrompt(language: OwnerProfile["preferredLanguage"]): string {
  if (language === "de") return "Waehle, wie ChipOS denken und laufen soll.";
  if (language === "vi") return "Chon cach ChipOS suy nghi va chay.";
  return "Choose how ChipOS should think and run.";
}

function buildPrimaryEngineProbeArtifact(input: {
  language: OwnerProfile["preferredLanguage"];
  primaryEngine: EngineConnection | null;
}): SetupPrimaryEngineProbeArtifact {
  const { language, primaryEngine } = input;
  const installerFlavor = primaryEngine?.installerFlavor || "codex";
  const kind = primaryEngine?.kind === "claude_code" ? "claude_code" : "codex";
  const authMode = primaryEngine?.authMode || "account_login";
  const connectionStatus = primaryEngine?.status || "missing";
  const verificationStatus =
    connectionStatus === "connected"
      ? "connected"
      : connectionStatus === "installing"
        ? "installing"
        : primaryEngine
          ? "reconnect_required"
          : "missing";
  const action =
    verificationStatus === "connected"
      ? undefined
      : {
          kind: "connect_engine" as const,
          ...buildLocalizedOnboardingAction(language, "connect_engine"),
        };
  const accountSummary = primaryEngine?.accountLabel ? ` (${primaryEngine.accountLabel})` : "";
  const enginePathPrompt = localizedEnginePathPrompt(language);
  const enginePathChoices = buildEnginePathChoices({
    language,
    primaryEngine,
    verificationStatus,
    action,
  });

  if (language === "de") {
    if (verificationStatus === "connected") {
      return {
        installerFlavor,
        kind,
        authMode,
        connectionStatus,
        verificationStatus,
        accountLabel: primaryEngine?.accountLabel,
        lastCheckedAt: primaryEngine?.lastCheckedAt,
        lastFailureAt: primaryEngine?.lastFailureAt,
        failureReason: primaryEngine?.failureReason,
        summary: `Primaere Engine verifiziert${accountSummary}`,
        detail:
          "ChipOS hat die primaere Engine erfolgreich verifiziert. Sobald das restliche Hintergrund-Setup abgeschlossen ist, kann diese Installation voll bereit werden.",
        ownerAction:
          "Behalte das Hintergrund-Setup im Blick, bis ChipOS von Fallback nutzbar auf voll bereit wechselt.",
        enginePathPrompt,
        enginePathChoices,
      };
    }
    if (verificationStatus === "installing") {
      return {
        installerFlavor,
        kind,
        authMode,
        connectionStatus,
        verificationStatus,
        accountLabel: primaryEngine?.accountLabel,
        lastCheckedAt: primaryEngine?.lastCheckedAt,
        lastFailureAt: primaryEngine?.lastFailureAt,
        failureReason: primaryEngine?.failureReason,
        summary: `Primaere Engine wird geprueft${accountSummary}`,
        detail:
          "ChipOS prueft gerade die primaere Engine. Der Founder-Workspace bleibt nutzbar, aber die Installation bleibt im Fallback, bis diese Pruefung erfolgreich abgeschlossen ist.",
        ownerAction: "Warte auf das Verifikationsergebnis oder pruefe spaeter erneut den Engine-Status.",
        enginePathPrompt,
        enginePathChoices,
        nextAction: action,
      };
    }
    if (verificationStatus === "reconnect_required") {
      return {
        installerFlavor,
        kind,
        authMode,
        connectionStatus,
        verificationStatus,
        accountLabel: primaryEngine?.accountLabel,
        lastCheckedAt: primaryEngine?.lastCheckedAt,
        lastFailureAt: primaryEngine?.lastFailureAt,
        failureReason: primaryEngine?.failureReason,
        summary: `Primaere Engine muss erneut verbunden werden${accountSummary}`,
        detail:
          primaryEngine?.failureReason ||
          "ChipOS konnte die primaere Engine nicht verifizieren. Der Founder-Workspace bleibt im Fallback nutzbar, bis du die Engine-Verbindung reparierst.",
        ownerAction:
          "Waehle zuerst Codex CLI, Claude CLI, API-Key, lokalen Modellpfad oder menschliche Hilfe und verifiziere danach den gewaehlten Pfad.",
        enginePathPrompt,
        enginePathChoices,
        nextAction: action,
      };
    }
    return {
      installerFlavor,
      kind,
      authMode,
      connectionStatus,
      verificationStatus,
      accountLabel: primaryEngine?.accountLabel,
      lastCheckedAt: primaryEngine?.lastCheckedAt,
      lastFailureAt: primaryEngine?.lastFailureAt,
      failureReason: primaryEngine?.failureReason,
      summary: "Primaere Engine fehlt",
      detail:
        "ChipOS kann den Founder-Workspace schon im Fallback bedienen, aber eine primaere Engine muss noch verbunden und verifiziert werden, bevor diese Installation voll bereit sein kann.",
      ownerAction: "Waehle zuerst Codex CLI, Claude CLI, API-Key, lokalen Modellpfad oder menschliche Hilfe.",
      enginePathPrompt,
      enginePathChoices,
      nextAction: action,
    };
  }

  if (language === "vi") {
    if (verificationStatus === "connected") {
      return {
        installerFlavor,
        kind,
        authMode,
        connectionStatus,
        verificationStatus,
        accountLabel: primaryEngine?.accountLabel,
        lastCheckedAt: primaryEngine?.lastCheckedAt,
        lastFailureAt: primaryEngine?.lastFailureAt,
        failureReason: primaryEngine?.failureReason,
        summary: `Primary engine da duoc xac minh${accountSummary}`,
        detail:
          "ChipOS da xac minh primary engine thanh cong. Khi background setup con lai hoan tat, cai dat nay moi co the tro thanh fully ready.",
        ownerAction:
          "Tiep tuc theo doi background setup cho toi khi ChipOS chuyen tu fallback usable sang fully ready.",
        enginePathPrompt,
        enginePathChoices,
      };
    }
    if (verificationStatus === "installing") {
      return {
        installerFlavor,
        kind,
        authMode,
        connectionStatus,
        verificationStatus,
        accountLabel: primaryEngine?.accountLabel,
        lastCheckedAt: primaryEngine?.lastCheckedAt,
        lastFailureAt: primaryEngine?.lastFailureAt,
        failureReason: primaryEngine?.failureReason,
        summary: `Dang xac minh primary engine${accountSummary}`,
        detail:
          "ChipOS dang kiem tra primary engine. Founder workspace van dung duoc, nhung cai dat se o fallback cho toi khi buoc xac minh nay thanh cong.",
        ownerAction: "Cho ket qua xac minh hoac xem lai trang thai engine sau.",
        enginePathPrompt,
        enginePathChoices,
        nextAction: action,
      };
    }
    if (verificationStatus === "reconnect_required") {
      return {
        installerFlavor,
        kind,
        authMode,
        connectionStatus,
        verificationStatus,
        accountLabel: primaryEngine?.accountLabel,
        lastCheckedAt: primaryEngine?.lastCheckedAt,
        lastFailureAt: primaryEngine?.lastFailureAt,
        failureReason: primaryEngine?.failureReason,
        summary: `Can ket noi lai primary engine${accountSummary}`,
        detail:
          primaryEngine?.failureReason ||
          "ChipOS khong the xac minh primary engine. Founder workspace van co the dung o fallback cho toi khi ban sua lai ket noi engine.",
        ownerAction:
          "Truoc tien hay chon Codex CLI, Claude CLI, API key, local model sau, hoac human guidance; sau do xac minh duong da chon.",
        enginePathPrompt,
        enginePathChoices,
        nextAction: action,
      };
    }
    return {
      installerFlavor,
      kind,
      authMode,
      connectionStatus,
      verificationStatus,
      accountLabel: primaryEngine?.accountLabel,
      lastCheckedAt: primaryEngine?.lastCheckedAt,
      lastFailureAt: primaryEngine?.lastFailureAt,
      failureReason: primaryEngine?.failureReason,
      summary: "Chua co primary engine",
      detail:
        "ChipOS da co the phuc vu founder workspace trong fallback, nhung van can ket noi va xac minh primary engine truoc khi coi cai dat nay la fully ready.",
      ownerAction: "Truoc tien hay chon Codex CLI, Claude CLI, API key, local model sau, hoac human guidance.",
      enginePathPrompt,
      enginePathChoices,
      nextAction: action,
    };
  }

  if (verificationStatus === "connected") {
    return {
      installerFlavor,
      kind,
      authMode,
      connectionStatus,
      verificationStatus,
      accountLabel: primaryEngine?.accountLabel,
      lastCheckedAt: primaryEngine?.lastCheckedAt,
      lastFailureAt: primaryEngine?.lastFailureAt,
      failureReason: primaryEngine?.failureReason,
      summary: `Primary engine verified${accountSummary}`,
      detail:
        "ChipOS has verified the primary engine successfully. Once the remaining background setup finishes, this install can become fully ready.",
      ownerAction:
        "Keep the background setup moving until ChipOS transitions from fallback usable to fully ready.",
      enginePathPrompt,
      enginePathChoices,
    };
  }
  if (verificationStatus === "installing") {
    return {
      installerFlavor,
      kind,
      authMode,
      connectionStatus,
      verificationStatus,
      accountLabel: primaryEngine?.accountLabel,
      lastCheckedAt: primaryEngine?.lastCheckedAt,
      lastFailureAt: primaryEngine?.lastFailureAt,
      failureReason: primaryEngine?.failureReason,
      summary: `Primary engine verification running${accountSummary}`,
      detail:
        "ChipOS is checking the primary engine now. The founder workspace stays usable, but the install remains in fallback until this verification succeeds.",
      ownerAction: "Wait for the verification result or review the engine state again in a moment.",
      enginePathPrompt,
      enginePathChoices,
      nextAction: action,
    };
  }
  if (verificationStatus === "reconnect_required") {
    return {
      installerFlavor,
      kind,
      authMode,
      connectionStatus,
      verificationStatus,
      accountLabel: primaryEngine?.accountLabel,
      lastCheckedAt: primaryEngine?.lastCheckedAt,
      lastFailureAt: primaryEngine?.lastFailureAt,
      failureReason: primaryEngine?.failureReason,
      summary: `Primary engine needs reconnect${accountSummary}`,
      detail:
        primaryEngine?.failureReason ||
        "ChipOS could not verify the selected execution path. The founder workspace remains usable in fallback until you choose and verify a real path.",
      ownerAction:
        "Choose Codex CLI, Claude CLI, API key, local model later, or human guidance, then verify the selected path.",
      enginePathPrompt,
      enginePathChoices,
      nextAction: action,
    };
  }
  return {
    installerFlavor,
    kind,
    authMode,
    connectionStatus,
    verificationStatus,
    accountLabel: primaryEngine?.accountLabel,
    lastCheckedAt: primaryEngine?.lastCheckedAt,
    lastFailureAt: primaryEngine?.lastFailureAt,
    failureReason: primaryEngine?.failureReason,
    summary: "Primary engine missing",
    detail:
      "ChipOS can already serve the founder workspace in fallback, but a real execution path still needs to be chosen and verified before this install can be fully ready.",
    ownerAction: "Choose Codex CLI, Claude CLI, API key, local model later, or human guidance.",
    enginePathPrompt,
    enginePathChoices,
    nextAction: action,
  };
}

function buildInstallReadinessTransition(input: {
  language: OwnerProfile["preferredLanguage"];
  status: InstallReadiness["status"];
  primaryEngineProbe: SetupPrimaryEngineProbeArtifact;
  missing: string[];
  setupStatus: SetupPlan["status"];
}): InstallReadiness["transition"] {
  const { language, status, primaryEngineProbe, missing, setupStatus } = input;
  const engineAction = primaryEngineProbe.nextAction;
  const localAction =
    status === "engine_connected"
      ? {
          kind: "finish_local_setup" as const,
          ...buildLocalizedOnboardingAction(language, "finish_local_setup"),
        }
      : undefined;
  const setupAction =
    (status === "engine_connected" || status === "local_runtime_complete") && setupStatus !== "completed"
      ? {
          kind: "review_setup" as const,
          ...buildLocalizedOnboardingAction(language, "review_setup"),
        }
      : undefined;

  if (language === "de") {
    if (status === "fully_ready") {
      return {
        targetStatus: "fully_ready",
        summary: "Diese Installation hat den Status voll bereit erreicht.",
        detail: "Owner-Zugriff, Founder-Bindung, primaere Engine und Hintergrund-Setup sind jetzt alle im gruenen Bereich.",
        blockers: [],
      };
    }
    if (status === "local_runtime_complete") {
      return {
        targetStatus: "fully_ready",
        summary: "ChipOS hat jetzt die primaere Engine und den echten lokalen Pfad, aber das restliche Hintergrund-Setup blockiert noch voll bereit.",
        detail: "Die verbleibende Arbeit liegt jetzt im restlichen Hintergrund-Setup, nicht mehr bei Engine oder lokalem Runtime-Pfad.",
        blockers: missing,
        nextAction: setupAction,
      };
    }
    if (status === "engine_connected") {
      return {
        targetStatus: "fully_ready",
        summary: "ChipOS hat jetzt eine verifizierte primaere Engine, aber der echte lokale Runtime- und Modellpfad blockiert noch voll bereit.",
        detail: "Der Founder-Workspace ist nicht mehr am Engine-Schritt blockiert. Jetzt muss der echte lokale Pfad fuer Local-fast und Local-strong sauber vervollstaendigt werden.",
        blockers: missing,
        nextAction: localAction || setupAction,
      };
    }
    if (status === "fallback_usable") {
      return {
        targetStatus: "fully_ready",
        summary: "ChipOS ist jetzt nutzbar, aber die primaere Engine blockiert weiterhin den Schritt zu voll bereit.",
        detail:
          "Der Founder-Workspace bleibt im Fallback nutzbar. Erst nach einer erfolgreich verifizierten primaeren Engine kann ChipOS in Richtung voll bereit wechseln.",
        blockers: missing,
        nextAction: engineAction,
      };
    }
    return {
      targetStatus: "fully_ready",
      summary: "ChipOS hat die Voraussetzungen fuer voll bereit noch nicht erreicht.",
      detail: "Schliesse zuerst die Owner-, Binding- oder Recovery-Voraussetzungen ab, bevor die finale Bereitschaft erreichbar wird.",
      blockers: missing,
      nextAction: engineAction,
    };
  }

  if (language === "vi") {
    if (status === "fully_ready") {
      return {
        targetStatus: "fully_ready",
        summary: "Cai dat nay da dat trang thai fully ready.",
        detail: "Owner access, founder binding, primary engine, va background setup hien deu da san sang.",
        blockers: [],
      };
    }
    if (status === "local_runtime_complete") {
      return {
        targetStatus: "fully_ready",
        summary: "ChipOS da co primary engine va duong local that, nhung background setup con lai van chan fully ready.",
        detail: "Phan viec con lai hien nam o background setup, khong con nam o engine hay local runtime nua.",
        blockers: missing,
        nextAction: setupAction,
      };
    }
    if (status === "engine_connected") {
      return {
        targetStatus: "fully_ready",
        summary: "ChipOS da xac minh primary engine, nhung duong local runtime va local model that van chan fully ready.",
        detail: "Founder workspace khong con bi chan boi engine nua. Gio can hoan tat duong local fast va local strong that mot cach sach se.",
        blockers: missing,
        nextAction: localAction || setupAction,
      };
    }
    if (status === "fallback_usable") {
      return {
        targetStatus: "fully_ready",
        summary: "ChipOS da dung duoc, nhung primary engine van dang chan buoc chuyen sang fully ready.",
        detail:
          "Founder workspace van dung duoc trong fallback. ChipOS chi co the tien toi fully ready sau khi primary engine duoc xac minh thanh cong.",
        blockers: missing,
        nextAction: engineAction,
      };
    }
    return {
      targetStatus: "fully_ready",
      summary: "ChipOS van chua dat du dieu kien de fully ready.",
      detail: "Hoan tat owner, binding, hoac recovery truoc, roi moi co the dat muc san sang cuoi cung.",
      blockers: missing,
      nextAction: engineAction,
    };
  }

  if (status === "fully_ready") {
    return {
      targetStatus: "fully_ready",
      summary: "This install has reached fully ready.",
      detail: "Owner access, founder binding, the primary engine, and background setup are all in the healthy state now.",
      blockers: [],
    };
  }
  if (status === "local_runtime_complete") {
    return {
      targetStatus: "fully_ready",
      summary: "ChipOS now has the primary engine and the real local path, but the remaining background setup is still blocking fully ready.",
      detail: "The remaining work is now in the rest of background setup, not in the engine or local runtime path anymore.",
      blockers: missing,
      nextAction: setupAction,
    };
  }
  if (status === "engine_connected") {
    return {
      targetStatus: "fully_ready",
      summary: "ChipOS now has a verified primary engine, but the real local runtime and model path is still blocking fully ready.",
      detail: "The founder workspace is no longer blocked on the engine step. The next honest gap is to finish the real local fast and local strong path cleanly.",
      blockers: missing,
      nextAction: localAction || setupAction,
    };
  }
  if (status === "fallback_usable") {
    return {
      targetStatus: "fully_ready",
      summary: "ChipOS is usable now, but the primary engine is still blocking the move to fully ready.",
      detail:
        "The founder workspace remains usable in fallback. ChipOS only moves toward fully ready after the primary engine verifies successfully.",
      blockers: missing,
      nextAction: engineAction,
    };
  }
  return {
    targetStatus: "fully_ready",
    summary: "ChipOS has not reached the prerequisites for fully ready yet.",
    detail: "Finish the owner, binding, or recovery prerequisites first before the install can advance to final readiness.",
    blockers: missing,
    nextAction: engineAction,
  };
}

function buildInstallReadinessMilestones(input: {
  language: OwnerProfile["preferredLanguage"];
  handoffReady: boolean;
  canChat: boolean;
  primaryEngineReady: boolean;
  localRuntimeComplete: boolean;
  localRuntimeAvailable: boolean;
  localSmallModelReady: boolean;
  localStrongModelReady: boolean;
  setupComplete: boolean;
  primaryEngineProbe: SetupPrimaryEngineProbeArtifact;
  transition: InstallReadiness["transition"];
}): InstallReadiness["milestones"] {
  const {
    language,
    handoffReady,
    canChat,
    primaryEngineReady,
    localRuntimeComplete,
    localRuntimeAvailable,
    localSmallModelReady,
    localStrongModelReady,
    setupComplete,
    primaryEngineProbe,
    transition,
  } = input;
  const fallbackAction = handoffReady
    ? {
        kind: "continue_chat" as const,
        ...buildLocalizedOnboardingAction(language, "continue_chat"),
      }
    : undefined;
  const localAction =
    localRuntimeComplete
      ? undefined
      : {
          kind: "finish_local_setup" as const,
          ...buildLocalizedOnboardingAction(language, "finish_local_setup"),
        };
  const setupAction =
    !setupComplete
      ? {
          kind: "review_setup" as const,
          ...buildLocalizedOnboardingAction(language, "review_setup"),
        }
      : undefined;

  if (language === "de") {
    return {
      fallbackUsable: {
        state: handoffReady && canChat ? "completed" : canChat ? "pending" : "blocked",
        title: "Fallback nutzbar",
        detail:
          handoffReady && canChat
            ? "Der Founder-Workspace ist schon nutzbar, waehrend ChipOS die restliche Installation weiter erklaert."
            : canChat
              ? "ChipOS ist erreichbar, aber der Founder-Workspace ist noch nicht sauber fuer den aktiven Installationspfad gebunden."
              : "ChipOS kann den Founder-Workspace noch nicht sicher fuer Live-Arbeit oeffnen.",
        nextAction: fallbackAction,
      },
      engineConnected: {
        state: primaryEngineReady ? "completed" : handoffReady ? "blocked" : "pending",
        title: "Engine verbunden",
        detail: primaryEngineReady
          ? "Die primaere Engine ist verifiziert und kann den Produktionspfad tragen."
          : primaryEngineProbe.detail,
        nextAction: primaryEngineProbe.nextAction,
      },
      localRuntimeComplete: {
        state: localRuntimeComplete ? "completed" : handoffReady ? "blocked" : "pending",
        title: "Lokale Runtime komplett",
        detail: localRuntimeComplete
          ? "Lokale Runtime sowie Local-fast- und Local-strong-Modelle sind bereit fuer echten lokalen Betrieb."
          : localRuntimeAvailable && (localSmallModelReady || localStrongModelReady)
            ? "ChipOS kann bereits echte lokale Pfade nutzen, aber erst mit Local-fast und Local-strong zusammen ist die lokale Installation komplett."
            : "Die echte lokale Runtime ist noch nicht komplett; ChipOS kann bis dahin weiter im Fallback landen und dort noch Mock-Lokalpfade verwenden.",
        nextAction: localAction,
      },
      fullyReady: {
        state: primaryEngineReady && localRuntimeComplete && setupComplete ? "completed" : handoffReady ? "blocked" : "pending",
        title: "Voll bereit",
        detail: transition.summary,
        nextAction: transition.nextAction || setupAction,
      },
    };
  }

  if (language === "vi") {
    return {
      fallbackUsable: {
        state: handoffReady && canChat ? "completed" : canChat ? "pending" : "blocked",
        title: "Fallback co the dung",
        detail:
          handoffReady && canChat
            ? "Founder workspace da dung duoc trong khi ChipOS tiep tuc hoan tat phan cai dat con lai."
            : canChat
              ? "ChipOS da truy cap duoc, nhung founder workspace van chua gan dung voi duong cai dat hien tai."
              : "ChipOS van chua mo duoc founder workspace mot cach an toan cho cong viec live.",
        nextAction: fallbackAction,
      },
      engineConnected: {
        state: primaryEngineReady ? "completed" : handoffReady ? "blocked" : "pending",
        title: "Engine da ket noi",
        detail: primaryEngineReady
          ? "Primary engine da duoc xac minh va co the chay duong san xuat chinh."
          : primaryEngineProbe.detail,
        nextAction: primaryEngineProbe.nextAction,
      },
      localRuntimeComplete: {
        state: localRuntimeComplete ? "completed" : handoffReady ? "blocked" : "pending",
        title: "Local runtime hoan tat",
        detail: localRuntimeComplete
          ? "Local runtime cung local fast va local strong model da san sang cho duong local that."
          : localRuntimeAvailable && (localSmallModelReady || localStrongModelReady)
            ? "ChipOS da co the dung mot so duong local that, nhung local install chi duoc coi la hoan tat khi ca local fast va local strong cung san sang."
            : "Duong local that van chua hoan tat; cho toi luc do ChipOS van co the phai dung mock local fallback.",
        nextAction: localAction,
      },
      fullyReady: {
        state: primaryEngineReady && localRuntimeComplete && setupComplete ? "completed" : handoffReady ? "blocked" : "pending",
        title: "Fully ready",
        detail: transition.summary,
        nextAction: transition.nextAction || setupAction,
      },
    };
  }

  return {
    fallbackUsable: {
      state: handoffReady && canChat ? "completed" : canChat ? "pending" : "blocked",
      title: "Fallback usable",
      detail:
        handoffReady && canChat
          ? "The founder workspace is already usable while ChipOS continues the rest of the install."
          : canChat
            ? "ChipOS can be reached, but the founder workspace is not cleanly bound to the active install path yet."
            : "ChipOS cannot safely open the founder workspace for live work yet.",
      nextAction: fallbackAction,
    },
    engineConnected: {
      state: primaryEngineReady ? "completed" : handoffReady ? "blocked" : "pending",
      title: "Engine connected",
      detail: primaryEngineReady
        ? "The primary engine is verified and can carry the non-fallback path."
        : primaryEngineProbe.detail,
      nextAction: primaryEngineProbe.nextAction,
    },
    localRuntimeComplete: {
      state: localRuntimeComplete ? "completed" : handoffReady ? "blocked" : "pending",
      title: "Local runtime complete",
      detail: localRuntimeComplete
        ? "The local runtime plus both local fast and local strong models are ready for real local-first execution."
        : localRuntimeAvailable && (localSmallModelReady || localStrongModelReady)
          ? "ChipOS can already use real local lanes, but the local install is not complete until both local fast and local strong are ready."
          : "The real local runtime path is still incomplete, so ChipOS may still rely on mock local fallback until that path is finished.",
      nextAction: localAction,
    },
    fullyReady: {
      state: primaryEngineReady && localRuntimeComplete && setupComplete ? "completed" : handoffReady ? "blocked" : "pending",
      title: "Fully ready",
      detail: transition.summary,
      nextAction: transition.nextAction || setupAction,
    },
  };
}

function deriveInstallReadiness(input: {
  language: OwnerProfile["preferredLanguage"];
  owner: OwnerProfile | null;
  recovery: RecoveryState | null;
  channel: Channel | null;
  project: ProjectRoot | null;
  primaryEngine: EngineConnection | null;
  setupStatus: SetupPlan["status"];
  setupEnvironment: SetupEnvironmentSnapshot;
}): InstallReadiness {
  const ownerClaimed = Boolean(input.owner);
  const sessionProjectBound =
    Boolean(input.channel?.boundProjectId) &&
    Boolean(input.project) &&
    input.channel?.boundProjectId === input.project?.projectId;
  const handoffReady = ownerClaimed && sessionProjectBound && input.recovery?.status !== "recovery_required";
  const canChat = ownerClaimed && input.recovery?.status !== "recovery_required";
  const primaryEngineReady = input.primaryEngine?.status === "connected";
  const setupComplete = input.setupStatus === "completed";
  const localRuntimeComplete =
    input.setupEnvironment.localRuntimeAvailable &&
    input.setupEnvironment.localSmallModelReady &&
    input.setupEnvironment.localStrongModelReady;
  const installStatus: InstallReadiness["status"] =
    input.recovery?.status === "recovery_required"
      ? "recovery_blocked"
      : !ownerClaimed
        ? "awaiting_owner"
        : !handoffReady
          ? "bootstrap_incomplete"
          : !primaryEngineReady
            ? "fallback_usable"
            : !localRuntimeComplete
              ? "engine_connected"
              : !setupComplete
                ? "local_runtime_complete"
                : "fully_ready";
  const missingKeys: InstallRequirementKey[] = [];

  if (!ownerClaimed) {
    missingKeys.push("owner_claim");
  }
  if (!sessionProjectBound) {
    missingKeys.push("bound_project");
  }
  if (input.recovery?.status === "recovery_required") {
    missingKeys.push("recovery_review");
  }
  if (handoffReady && !primaryEngineReady) {
    missingKeys.push("primary_engine");
  }
  if (handoffReady && !input.setupEnvironment.localRuntimeAvailable) {
    missingKeys.push("local_runtime");
  }
  if (handoffReady && !input.setupEnvironment.localSmallModelReady) {
    missingKeys.push("local_small_model");
  }
  if (handoffReady && !input.setupEnvironment.localStrongModelReady) {
    missingKeys.push("local_strong_model");
  }
  if (handoffReady && input.setupStatus === "failed") {
    missingKeys.push("setup_failed");
  } else if (handoffReady && input.setupStatus === "paused") {
    missingKeys.push("setup_paused");
  } else if (handoffReady && !setupComplete) {
    missingKeys.push("setup_remaining");
  }
  const localizedState = localizeInstallReadinessState({
    language: input.language,
    status: installStatus,
    primaryEngineReady,
  });
  const localizedMissing = dedupeList(
    missingKeys.map((key) => localizeInstallRequirement(input.language, key))
  );
  const primaryEngineProbe = buildPrimaryEngineProbeArtifact({
    language: input.language,
    primaryEngine: input.primaryEngine,
  });
  const transition = buildInstallReadinessTransition({
    language: input.language,
    status: installStatus,
    primaryEngineProbe,
    missing: localizedMissing,
    setupStatus: input.setupStatus,
  });
  const milestones = buildInstallReadinessMilestones({
    language: input.language,
    handoffReady,
    canChat,
    primaryEngineReady,
    localRuntimeComplete,
    localRuntimeAvailable: input.setupEnvironment.localRuntimeAvailable,
    localSmallModelReady: input.setupEnvironment.localSmallModelReady,
    localStrongModelReady: input.setupEnvironment.localStrongModelReady,
    setupComplete,
    primaryEngineProbe,
    transition,
  });

  if (input.recovery?.status === "recovery_required") {
    return {
      status: "recovery_blocked",
      title: localizedState.title,
      summary: localizedState.summary,
      ownerClaimed,
      handoffReady,
      canChat,
      fullyReady: false,
      missing: localizedMissing,
      primaryEngine: primaryEngineProbe,
      transition,
      milestones,
    };
  }

  if (!ownerClaimed) {
    return {
      status: "awaiting_owner",
      title: localizedState.title,
      summary: localizedState.summary,
      ownerClaimed,
      handoffReady,
      canChat,
      fullyReady: false,
      missing: localizedMissing,
      primaryEngine: primaryEngineProbe,
      transition,
      milestones,
    };
  }

  if (!handoffReady) {
    return {
      status: "bootstrap_incomplete",
      title: localizedState.title,
      summary: localizedState.summary,
      ownerClaimed,
      handoffReady,
      canChat,
      fullyReady: false,
      missing: localizedMissing,
      primaryEngine: primaryEngineProbe,
      transition,
      milestones,
    };
  }

  if (primaryEngineReady && localRuntimeComplete && !setupComplete) {
    return {
      status: "local_runtime_complete",
      title: localizedState.title,
      summary: localizedState.summary,
      ownerClaimed,
      handoffReady,
      canChat,
      fullyReady: false,
      missing: localizedMissing,
      primaryEngine: primaryEngineProbe,
      transition,
      milestones,
    };
  }

  if (primaryEngineReady && !localRuntimeComplete) {
    return {
      status: "engine_connected",
      title: localizedState.title,
      summary: localizedState.summary,
      ownerClaimed,
      handoffReady,
      canChat,
      fullyReady: false,
      missing: localizedMissing,
      primaryEngine: primaryEngineProbe,
      transition,
      milestones,
    };
  }

  if (primaryEngineReady && localRuntimeComplete && setupComplete) {
    return {
      status: "fully_ready",
      title: localizedState.title,
      summary: localizedState.summary,
      ownerClaimed,
      handoffReady,
      canChat,
      fullyReady: true,
      missing: [],
      primaryEngine: primaryEngineProbe,
      transition,
      milestones,
    };
  }

  return {
    status: "fallback_usable",
    title: localizedState.title,
    summary: localizedState.summary,
    ownerClaimed,
    handoffReady,
    canChat,
    fullyReady: false,
    missing: localizedMissing,
    primaryEngine: primaryEngineProbe,
    transition,
    milestones,
  };
}

function summarizeSetup(snapshot: SetupProgressSnapshot | null): SetupGuidanceSummary | null {
  if (!snapshot) return null;
  return {
    setupPlanId: snapshot.plan.setupPlanId,
    status: snapshot.plan.status,
    percentComplete: snapshot.plan.percentComplete,
    estimatedMinutesRemaining: snapshot.plan.estimatedMinutesRemaining,
    currentStepId: snapshot.plan.currentStepId,
    currentStepTitle: snapshot.plan.currentStepTitle,
    currentStage: snapshot.stageSummary.currentStage,
    lastErrorSummary: snapshot.plan.lastErrorSummary,
    founderCanChat: snapshot.founderCanChat,
    installReadiness: snapshot.installReadiness,
    stageSummary: snapshot.stageSummary,
    glyphState: snapshot.glyphState,
  };
}

function summarizeSetupStages(steps: SetupStep[], currentStep: SetupStep | null) {
  const bootstrapCoreSteps = steps.filter((step) => step.stage === "bootstrap_core");
  const selfExpansionSteps = steps.filter((step) => step.stage === "self_expansion");
  return {
    bootstrapCoreTotal: bootstrapCoreSteps.length,
    bootstrapCoreCompleted: bootstrapCoreSteps.filter((step) => isSetupStepFinished(step.status)).length,
    selfExpansionTotal: selfExpansionSteps.length,
    selfExpansionCompleted: selfExpansionSteps.filter((step) => isSetupStepFinished(step.status)).length,
    currentStage: currentStep?.stage,
  };
}

function summarizeSetupArtifacts(snapshot: SetupProgressSnapshot | null): {
  discoveredProjects: ProjectDiscoveryCandidate[];
  starterSkills: SetupStarterSkillArtifact[];
  healthChecks: SetupHealthCheckArtifact | null;
} {
  if (!snapshot) {
    return {
      discoveredProjects: [],
      starterSkills: [],
      healthChecks: null,
    };
  }

  const latestCompleted = (kind: SetupStep["kind"]) =>
    snapshot.steps
      .filter((step) => step.kind === kind && step.status === "completed" && step.artifacts)
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))[0] || null;

  const discoveredProjects =
    latestCompleted("scan_safe_project_roots")?.artifacts?.discoveredProjects || [];
  const starterSkills =
    latestCompleted("prepare_starter_skills")?.artifacts?.starterSkills || [];
  const healthChecks =
    latestCompleted("run_environment_health_checks")?.artifacts?.healthChecks || null;

  return {
    discoveredProjects,
    starterSkills,
    healthChecks,
  };
}

function filterOutstandingStarterSkills(
  starterSkills: SetupStarterSkillArtifact[],
  installations: SkillInstallation[]
): SetupStarterSkillArtifact[] {
  if (!starterSkills.length) {
    return [];
  }
  const activePackageIds = new Set(
    installations
      .filter(
        (installation) =>
          installation.source === "official" &&
          installation.status !== "failed" &&
          installation.status !== "disabled"
      )
      .map((installation) => installation.packageId)
  );
  return starterSkills.filter((skill) => !activePackageIds.has(skill.packageId));
}

function countFailedStarterSkillInstalls(
  starterSkills: SetupStarterSkillArtifact[],
  installations: SkillInstallation[]
): number {
  return listFailedStarterSkills(starterSkills, installations).length;
}

function listFailedStarterSkills(
  starterSkills: SetupStarterSkillArtifact[],
  installations: SkillInstallation[]
): SetupStarterSkillArtifact[] {
  if (!starterSkills.length) {
    return [];
  }
  const starterPackageIds = new Set(starterSkills.map((skill) => skill.packageId));
  const failedPackageIds = new Set(
    installations
      .filter(
        (installation) =>
          installation.source === "official" &&
          installation.status === "failed" &&
          starterPackageIds.has(installation.packageId)
      )
      .map((installation) => installation.packageId)
  );
  return starterSkills.filter((skill) => failedPackageIds.has(skill.packageId));
}

function isSetupStepFinished(status: SetupStepStatus): boolean {
  return status === "completed" || status === "skipped";
}

function applySetupStepStatus(
  step: SetupStep,
  status: SetupStepStatus,
  options: { errorSummary?: string; incrementRetry?: boolean } = {}
): SetupStep {
  const timestamp = nowIso();
  if (
    step.status === status &&
    (options.errorSummary ?? step.errorSummary) === step.errorSummary &&
    !options.incrementRetry
  ) {
    return step;
  }

  if (status === "completed") {
    return {
      ...step,
      status,
      updatedAt: timestamp,
      startedAt: step.startedAt || timestamp,
      completedAt: step.completedAt || timestamp,
      failedAt: undefined,
      errorSummary: undefined,
    };
  }

  if (status === "running") {
    return {
      ...step,
      status,
      updatedAt: timestamp,
      startedAt: step.startedAt || timestamp,
      failedAt: undefined,
      errorSummary: undefined,
      retryCount: options.incrementRetry ? step.retryCount + 1 : step.retryCount,
    };
  }

  if (status === "failed") {
    return {
      ...step,
      status,
      updatedAt: timestamp,
      startedAt: step.startedAt || timestamp,
      completedAt: undefined,
      failedAt: timestamp,
      errorSummary: options.errorSummary || step.errorSummary || "Setup step failed.",
      retryCount: options.incrementRetry ? step.retryCount + 1 : step.retryCount,
    };
  }

  if (status === "skipped") {
    return {
      ...step,
      status,
      updatedAt: timestamp,
      completedAt: step.completedAt || timestamp,
      failedAt: undefined,
      errorSummary: undefined,
      retryCount: options.incrementRetry ? step.retryCount + 1 : step.retryCount,
    };
  }

  return {
    ...step,
    status,
    updatedAt: timestamp,
    completedAt: undefined,
    failedAt: undefined,
    errorSummary: undefined,
    retryCount: options.incrementRetry ? step.retryCount + 1 : step.retryCount,
  };
}

function waitingReasonForStep(title: string): string {
  return `Waiting for "${title}" to finish first.`;
}

function setupTaskSummary(step: SetupStep, task: TaskRecord | null): string | undefined {
  if (task?.result?.summary) return task.result.summary;
  if (step.lastTaskSummary) return step.lastTaskSummary;
  return undefined;
}

function deriveSetupStepLastTaskRelation(input: {
  step: SetupStep;
  readiness: SetupStep["readiness"];
}): SetupStep["lastTaskRelation"] | undefined {
  const { step, readiness } = input;
  if (!step.lastTaskId) {
    return undefined;
  }
  if (step.status === "running") {
    return "active";
  }
  if (step.status === "failed") {
    return "blocking";
  }
  if (readiness === "blocked" && step.lastTaskStatus === "awaiting_approval") {
    return "blocking";
  }
  return "history";
}

function deriveSetupStepRecommendedAction(input: {
  step: SetupStep;
  language: OwnerProfile["preferredLanguage"];
  readiness: SetupStep["readiness"];
  primaryEngine: EngineConnection | null;
}): SetupStep["recommendedAction"] | undefined {
  const { step, language, readiness, primaryEngine } = input;
  const isLocalSetupStep =
    step.kind === "install_local_runtime" ||
    step.kind === "install_local_small_model" ||
    step.kind === "install_local_strong_model";

  if (step.status === "failed") {
    if (step.kind === "confirm_primary_engine_health") {
      return {
        kind: "connect_engine",
        ...buildLocalizedOnboardingAction(language, "connect_engine"),
      };
    }
    if (isLocalSetupStep) {
      return {
        kind: "repair_local_path",
        ...buildLocalizedOnboardingAction(language, "repair_local_path"),
      };
    }
    return {
      kind: "resume_setup",
      ...buildLocalizedOnboardingAction(language, "resume_setup"),
    };
  }

  if (readiness === "blocked" && step.lastTaskStatus === "awaiting_approval" && step.lastTaskId) {
    return {
      kind: "inspect_task",
      taskId: step.lastTaskId,
      ...buildLocalizedOnboardingAction(language, "inspect_task"),
    };
  }

  if (
    step.kind === "confirm_primary_engine_health" &&
    readiness === "blocked" &&
    (!primaryEngine || primaryEngine.status === "disconnected" || primaryEngine.status === "degraded")
  ) {
    return {
      kind: "connect_engine",
      ...buildLocalizedOnboardingAction(language, "connect_engine"),
    };
  }

  return undefined;
}

function canAutoRetrySetupStep(input: {
  step: SetupStep;
  maxRetries: number;
}): boolean {
  const { step, maxRetries } = input;
  if (maxRetries <= 0) return false;
  if (step.status !== "failed") return false;
  if (step.retryCount >= maxRetries) return false;
  if (step.lastTaskStatus === "awaiting_approval" || step.lastTaskStatus === "refused") return false;
  if (
    step.kind === "confirm_owner_session_flow" ||
    step.kind === "confirm_primary_engine_health" ||
    step.kind === "confirm_core_service_health"
  ) {
    return false;
  }

  const summary = String(step.errorSummary || step.lastTaskSummary || "").toLowerCase();
  if (!summary) return false;
  return (
    /timeout|timed out|temporar|temporary|network|connection reset|econn|429|502|503|busy|unavailable|download|mirror/i.test(
      summary
    ) === true
  );
}

function reconcileSetupStepTaskState(step: SetupStep, task: TaskRecord | null): SetupStep {
  if (!step.lastTaskId || !task) {
    return step;
  }

  const summary = setupTaskSummary(step, task);

  if (task.status === "completed") {
    const next = applySetupStepStatus(step, "completed");
    if (
      next === step &&
      step.lastTaskStatus === task.status &&
      step.lastTaskSummary === summary
    ) {
      return step;
    }
    return {
      ...next,
      lastTaskId: task.taskId,
      lastTaskStatus: task.status,
      lastTaskSummary: summary,
    };
  }

  if (task.status === "awaiting_approval") {
    const next = applySetupStepStatus(step, "pending");
    const pendingSummary = summary || "This setup task is waiting for explicit review in chat.";
    if (
      next === step &&
      step.lastTaskStatus === task.status &&
      step.lastTaskSummary === pendingSummary
    ) {
      return step;
    }
    return {
      ...next,
      lastTaskId: task.taskId,
      lastTaskStatus: task.status,
      lastTaskSummary: pendingSummary,
    };
  }

  if (task.status === "failed" || task.status === "refused") {
    const next = applySetupStepStatus(step, "failed", {
      errorSummary: summary || `Setup step ${step.title} failed.`,
    });
    if (
      next === step &&
      step.lastTaskStatus === task.status &&
      step.lastTaskSummary === summary
    ) {
      return step;
    }
    return {
      ...next,
      lastTaskId: task.taskId,
      lastTaskStatus: task.status,
      lastTaskSummary: summary,
    };
  }

  const next = applySetupStepStatus(step, "running");
  if (
    next === step &&
    step.lastTaskStatus === task.status &&
    step.lastTaskSummary === summary
  ) {
    return step;
  }
  return {
    ...next,
    lastTaskId: task.taskId,
    lastTaskStatus: task.status,
    lastTaskSummary: summary,
  };
}

function readinessForPendingSetupStep(input: {
  step: SetupStep;
  owner: OwnerProfile | null;
  primaryEngine: EngineConnection | null;
  setupEnvironment: ReturnType<typeof detectSetupEnvironment>;
}): { readiness: SetupStep["readiness"]; reason?: string } {
  const { step, owner, primaryEngine, setupEnvironment } = input;

  if (step.status === "failed") {
    return {
      readiness: "blocked",
      reason: step.errorSummary || "The previous attempt failed. Resume setup to continue.",
    };
  }

  if (step.status === "pending" && step.lastTaskStatus === "awaiting_approval") {
    return {
      readiness: "blocked",
      reason: step.lastTaskSummary || "The last setup task is waiting for explicit review in chat.",
    };
  }

  if (step.status === "running") {
    return {
      readiness: "ready",
      reason: "ChipOS is already working on this step in the background.",
    };
  }

  if (isSetupStepFinished(step.status)) {
    return {
      readiness: "done",
    };
  }

  if (step.kind === "confirm_owner_session_flow" && !owner) {
    return {
      readiness: "blocked",
      reason: "Create the owner account first.",
    };
  }

  if (step.kind === "confirm_primary_engine_health") {
    if (!primaryEngine) {
      return {
        readiness: "blocked",
        reason: "Connect the primary engine first.",
      };
    }
    if (primaryEngine.status === "disconnected") {
      return {
        readiness: "blocked",
        reason: primaryEngine.failureReason || "Connect the primary engine first.",
      };
    }
    if (primaryEngine.status === "degraded") {
      return {
        readiness: "blocked",
        reason: primaryEngine.failureReason || "Repair the primary engine connection first.",
      };
    }
    if (primaryEngine.status === "installing") {
      return {
        readiness: "waiting",
        reason: "Waiting for primary engine verification to finish.",
      };
    }
  }

  if (step.kind === "install_local_runtime" && !setupEnvironment.localRuntimeAvailable) {
    if (step.artifacts?.localRuntimeProbe || step.lastTaskSummary) {
      return {
        readiness: "blocked",
        reason:
          step.lastTaskSummary ||
          step.artifacts?.localRuntimeProbe?.detail ||
          "Prepare the local runtime first.",
      };
    }
    return {
      readiness: "ready",
      reason: "ChipOS can safely verify the local runtime next.",
    };
  }

  if (
    (step.kind === "install_local_small_model" || step.kind === "install_local_strong_model") &&
    !setupEnvironment.localRuntimeAvailable
  ) {
    if (step.artifacts?.localModelProbe || step.lastTaskSummary) {
      return {
        readiness: "blocked",
        reason:
          step.lastTaskSummary ||
          step.artifacts?.localModelProbe?.detail ||
          "Install the local runtime first.",
      };
    }
    return {
      readiness: "ready",
      reason: "ChipOS can verify the local runtime requirement for this model next.",
    };
  }

  if (step.kind === "install_local_small_model" && !setupEnvironment.localSmallModelReady) {
    if (step.artifacts?.localModelProbe || step.lastTaskSummary) {
      return {
        readiness: "blocked",
        reason:
          step.lastTaskSummary ||
          step.artifacts?.localModelProbe?.detail ||
          "Install or connect the local fast model first.",
      };
    }
    return {
      readiness: "ready",
      reason: "ChipOS can safely verify the local fast model next.",
    };
  }

  if (step.kind === "install_local_strong_model" && !setupEnvironment.localStrongModelReady) {
    if (step.artifacts?.localModelProbe || step.lastTaskSummary) {
      return {
        readiness: "blocked",
        reason:
          step.lastTaskSummary ||
          step.artifacts?.localModelProbe?.detail ||
          "Install or connect the local strong model first.",
      };
    }
    return {
      readiness: "ready",
      reason: "ChipOS can safely verify the local strong model next.",
    };
  }

  if (step.kind === "prepare_starter_skills" && !setupEnvironment.starterSkillsReady) {
    return {
      readiness: "blocked",
      reason: "No official starter skills are available yet.",
    };
  }

  return {
    readiness: "ready",
    reason: "ChipOS can continue this step next.",
  };
}

function annotateSetupSteps(input: {
  steps: SetupStep[];
  owner: OwnerProfile | null;
  primaryEngine: EngineConnection | null;
  setupEnvironment: ReturnType<typeof detectSetupEnvironment>;
  language: OwnerProfile["preferredLanguage"];
  autoRetryLimit: number;
}): SetupStep[] {
  const annotated: SetupStep[] = [];
  let previousOpenTitle: string | null = null;
  let actionableAssigned = false;

  for (const step of input.steps) {
    const autoRetryEligible = canAutoRetrySetupStep({
      step,
      maxRetries: input.autoRetryLimit,
    });
    const autoRetryRemaining = autoRetryEligible ? Math.max(0, input.autoRetryLimit - step.retryCount) : 0;

    if (isSetupStepFinished(step.status)) {
      annotated.push({
        ...step,
        readiness: "done",
        readinessReason: undefined,
        actionable: false,
        lastTaskRelation: deriveSetupStepLastTaskRelation({
          step,
          readiness: "done",
        }),
        autoRetryEligible: false,
        autoRetryRemaining: 0,
        needsFounderAttention: false,
        recommendedAction: undefined,
      });
      continue;
    }

    if (previousOpenTitle) {
      const readiness = step.status === "failed" ? "blocked" : "waiting";
      annotated.push({
        ...step,
        readiness,
        readinessReason:
          step.status === "failed"
            ? step.errorSummary || "The previous attempt failed. Resume setup to continue."
            : waitingReasonForStep(previousOpenTitle),
        actionable: false,
        lastTaskRelation: deriveSetupStepLastTaskRelation({
          step,
          readiness,
        }),
        autoRetryEligible,
        autoRetryRemaining,
        needsFounderAttention: !autoRetryEligible && step.status === "failed",
        recommendedAction:
          step.status === "failed"
            ? deriveSetupStepRecommendedAction({
                step,
                language: input.language,
                readiness,
                primaryEngine: input.primaryEngine,
              })
            : undefined,
      });
      continue;
    }

    const intrinsic = readinessForPendingSetupStep({
      step,
      owner: input.owner,
      primaryEngine: input.primaryEngine,
      setupEnvironment: input.setupEnvironment,
    });
    const actionable = !actionableAssigned && intrinsic.readiness === "ready" && step.status !== "running";
    const recommendedAction = deriveSetupStepRecommendedAction({
      step,
      language: input.language,
      readiness: intrinsic.readiness,
      primaryEngine: input.primaryEngine,
    });
    annotated.push({
      ...step,
      readiness: intrinsic.readiness,
      readinessReason: intrinsic.reason,
      actionable,
      lastTaskRelation: deriveSetupStepLastTaskRelation({
        step,
        readiness: intrinsic.readiness,
      }),
      autoRetryEligible,
      autoRetryRemaining,
      needsFounderAttention: !autoRetryEligible && Boolean(recommendedAction),
      recommendedAction,
    });

    previousOpenTitle = step.title;
    if (actionable) {
      actionableAssigned = true;
    }
  }

  return annotated;
}

function selectNextSetupExecution(input: {
  steps: SetupStep[];
  language: OwnerProfile["preferredLanguage"];
  project: ProjectRoot | null;
}): SetupExecutionPlan | null {
  const step = input.steps.find((entry) => entry.actionable && entry.readiness === "ready") || null;
  if (!step) return null;
  return buildSetupExecutionPlan({
    language: input.language,
    step,
    project: input.project,
  });
}

function fallbackLaneFor(lane: LaneName): LaneName {
  if (lane === "codex") return "local_model";
  if (lane === "workflow_tool") return "local_fast";
  return lane;
}

function isLocalEngineKind(kind: EngineConnection["kind"]): kind is "local_small" | "local_strong" {
  return kind === "local_small" || kind === "local_strong";
}

function isLocalSetupStepKind(kind: SetupStep["kind"]): kind is "install_local_runtime" | "install_local_small_model" | "install_local_strong_model" {
  return (
    kind === "install_local_runtime" ||
    kind === "install_local_small_model" ||
    kind === "install_local_strong_model"
  );
}

function localSetupStepLifecycleTag(step: SetupStep): "bringup" | "recovery" {
  return step.retryCount > 0 ? "recovery" : "bringup";
}

function setupOperationalMemoryTags(status: string, step?: SetupStep | null): string[] {
  const tags = ["setup", status];
  if (!step) {
    return tags;
  }
  tags.push(step.kind);
  if (isLocalSetupStepKind(step.kind)) {
    tags.push(localSetupStepLifecycleTag(step));
  }
  return tags;
}

function operationalGlyph(glyphId: string, weight: number, source: GlyphSignal["source"] = "workflow"): GlyphSignal {
  return {
    glyphId,
    weight,
    source,
  };
}

function setupOperationalMemoryGlyphs(status: string, step?: SetupStep | null): GlyphSignal[] {
  const glyphs: GlyphSignal[] = [
    operationalGlyph("residue", 0.96),
    operationalGlyph("return", 0.94),
  ];
  if (status === "awaiting_approval") {
    glyphs.push(operationalGlyph("consent", 1, "policy"), operationalGlyph("movement", 0.7));
  } else if (status === "paused") {
    glyphs.push(operationalGlyph("movement", 0.66), operationalGlyph("approximation", 0.58));
  } else if (status === "resumed") {
    glyphs.push(operationalGlyph("movement", 0.82), operationalGlyph("breath", 0.54));
  } else if (status === "completed") {
    glyphs.push(operationalGlyph("movement", 0.88), operationalGlyph("recursive_return", 0.72));
  } else if (status === "failed") {
    glyphs.push(operationalGlyph("movement", 0.68), operationalGlyph("lawful_choice", 0.56, "policy"));
  }
  if (step && isLocalSetupStepKind(step.kind)) {
    glyphs.push(operationalGlyph(localSetupStepLifecycleTag(step), 0.64));
  }
  return glyphs;
}

function localEngineLabel(kind: "local_small" | "local_strong"): string {
  return kind === "local_strong" ? "Local strong model" : "Local fast model";
}

function localEngineLifecycleTag(
  previous: EngineConnection | null,
  engine: EngineConnection
): "bringup" | "recovery" {
  if (!isLocalEngineKind(engine.kind)) {
    return "bringup";
  }
  const previousStatus = previous?.status || "missing";
  if (previousStatus === "degraded" || previousStatus === "disconnected") {
    return "recovery";
  }
  return "bringup";
}

function engineOperationalMemoryGlyphs(previous: EngineConnection | null, engine: EngineConnection): GlyphSignal[] {
  const glyphs: GlyphSignal[] = [
    operationalGlyph("residue", 0.94),
    operationalGlyph("return", 0.92),
  ];
  if (engine.status === "connected") {
    glyphs.push(operationalGlyph("movement", 0.88), operationalGlyph("recursive_return", 0.7));
  } else if (engine.status === "installing") {
    glyphs.push(operationalGlyph("movement", 0.72), operationalGlyph("breath", 0.5));
  } else {
    glyphs.push(operationalGlyph("movement", 0.62));
  }
  if (isLocalEngineKind(engine.kind)) {
    glyphs.push(operationalGlyph(localEngineLifecycleTag(previous, engine), 0.64));
  }
  return glyphs;
}

function recoveryOperationalMemoryGlyphs(status: RecoveryState["status"]): GlyphSignal[] {
  const glyphs: GlyphSignal[] = [
    operationalGlyph("residue", 0.95),
    operationalGlyph("return", 0.93),
  ];
  if (status === "recovery_required") {
    glyphs.push(operationalGlyph("consent", 1, "policy"), operationalGlyph("movement", 0.64));
  } else if (status === "rollback_available") {
    glyphs.push(operationalGlyph("movement", 0.58), operationalGlyph("wisdom", 0.62, "policy"));
  } else {
    glyphs.push(operationalGlyph("movement", 0.52), operationalGlyph("recursive_return", 0.68));
  }
  return glyphs;
}

function hasConnectedLocalEngine(
  engines: EngineConnection[],
  kind: Extract<EngineConnection["kind"], "local_small" | "local_strong">
): boolean {
  return engines.some((engine) => engine.kind === kind && engine.status === "connected");
}

function selectInstalledLocalPreferredLane(input: {
  requestedLane: LaneName;
  engines: EngineConnection[];
  localAllowed: boolean;
  executionBias: "prefer_local" | "balanced" | "prefer_cloud";
}): LaneName | null {
  if (!input.localAllowed) return null;
  if (input.executionBias === "prefer_cloud") return null;
  const localSmallReady = hasConnectedLocalEngine(input.engines, "local_small");
  const localStrongReady = hasConnectedLocalEngine(input.engines, "local_strong");
  if (!localSmallReady && !localStrongReady) return null;
  if (input.requestedLane === "codex") return null;
  if (input.requestedLane === "inline_reflex") {
    return input.executionBias === "prefer_local" ? "local_fast" : null;
  }
  if (input.requestedLane === "local_fast") {
    return input.executionBias === "prefer_local" ? "local_fast" : null;
  }
  if (input.requestedLane === "local_strong") {
    return localStrongReady ? "local_strong" : "local_fast";
  }
  if (input.requestedLane === "workflow_tool") return "workflow_tool";
  if (input.requestedLane === "local_model") return "local_model";
  return null;
}

function preferredInstalledLocalPolicyDecision(
  policyDecision: PolicyDecision,
  defaultRegion: string
): PolicyDecision {
  return {
    providerClass: "local",
    providerRegion: defaultRegion || policyDecision.providerRegion || "local",
    enforcedBy: "installed_local_model_preferred",
    requiresHumanReview: policyDecision.requiresHumanReview,
    reasonCode: "installed_local_model_preferred",
  };
}

function fallbackPolicyDecision(policyDecision: PolicyDecision): PolicyDecision {
  return {
    providerClass: "local",
    providerRegion: policyDecision.providerRegion || "local",
    enforcedBy: "primary_engine_unavailable_local_fallback",
    requiresHumanReview: policyDecision.requiresHumanReview,
    reasonCode: "primary_engine_unavailable_local_fallback",
  };
}

function workerBackendForExecution(
  primaryEngine: EngineConnection | null,
  operatingMode: OperatingMode,
  providerClass: PolicyDecision["providerClass"]
): WorkerBackend {
  if (operatingMode === "local_fallback" || providerClass === "local") {
    return "local_model";
  }
  return primaryEngine?.installerFlavor === "claude" ? "claude_code" : "codex";
}

function estimateTextTokens(value: string | undefined): number {
  if (!value) return 0;
  const normalized = value.trim();
  if (!normalized) return 0;
  return Math.max(1, Math.ceil(normalized.length / 4));
}

function frontierCoveragePercent(mergedShards: number, totalShards: number): number {
  if (totalShards <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((mergedShards / totalShards) * 100)));
}

function dedupeLimitedStrings(values: string[], limit = 24): string[] {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const raw of values) {
    const value = String(raw || "").trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    unique.push(value);
    if (unique.length >= limit) break;
  }
  return unique;
}

function reconcileFrontierObjective(frontier: FrontierObjective, shards: FrontierShard[]): FrontierObjective {
  const pendingShards = shards.filter((entry) => entry.status === "pending").length;
  const activeShards = shards.filter((entry) => entry.status === "dispatched").length;
  const completedShards = shards.filter(
    (entry) => entry.status === "completed" || entry.status === "merged"
  ).length;
  const mergedShards = shards.filter((entry) => entry.status === "merged").length;
  const failedShards = shards.filter((entry) => entry.status === "failed").length;
  const skippedShards = shards.filter((entry) => entry.status === "skipped").length;
  const totalShards = shards.length;
  const coveragePercent = frontierCoveragePercent(mergedShards, totalShards);

  let status: FrontierObjective["status"];
  if (!totalShards) {
    status = "planning";
  } else if (mergedShards + skippedShards === totalShards) {
    status = "completed";
  } else if (frontier.status === "paused") {
    status = "paused";
  } else if (failedShards > 0 && pendingShards === 0 && activeShards === 0) {
    status = "failed";
  } else {
    status = "running";
  }

  const timestamp = nowIso();
  return {
    ...frontier,
    status,
    totalShards,
    pendingShards,
    activeShards,
    completedShards,
    mergedShards,
    failedShards,
    skippedShards,
    coveragePercent,
    updatedAt: timestamp,
    startedAt: totalShards > 0 ? frontier.startedAt || timestamp : frontier.startedAt,
    completedAt: status === "completed" ? frontier.completedAt || timestamp : undefined,
    failedAt: status === "failed" ? frontier.failedAt || timestamp : undefined,
    lastErrorSummary:
      status === "failed"
        ? frontier.lastErrorSummary ||
          shards.find((entry) => entry.status === "failed")?.resultSummary ||
          "Frontier execution failed."
        : undefined,
  };
}

function buildFrontierDispatchPrompt(input: {
  frontier: FrontierObjective;
  shard: FrontierShard;
  coverage: FrontierCoverage | null;
}): string {
  const lines = [
    `Objective: ${input.frontier.objective}`,
    `Shard: ${input.shard.label}`,
    `Shard work: ${input.shard.objective}`,
    input.frontier.sourceLabel ? `Source: ${input.frontier.sourceLabel}` : "",
    input.shard.coverageKey ? `Coverage key: ${input.shard.coverageKey}` : "",
    input.coverage?.lastCursor ? `Last coverage cursor: ${input.coverage.lastCursor}` : "",
    input.coverage?.coverageHints?.length
      ? `Known coverage memory: ${input.coverage.coverageHints.slice(-6).join(", ")}`
      : "",
    input.shard.inputHints.length ? `Execution hints: ${input.shard.inputHints.join(", ")}` : "",
    "Return a bounded structured result for only this shard. Do not continue into adjacent batches or ranges.",
    "Identify duplicates and uncertain records explicitly so ChipOS can merge and validate them later.",
    "Return JSON only, either plain JSON or inside one ```json``` block, with keys:",
    JSON.stringify(
      {
        acceptedCount: 0,
        duplicateCount: 0,
        rejectedCount: 0,
        discoveredCount: 0,
        coverageHint: "string",
        nextCursor: "optional string",
        mergeSummary: "string",
        validationIssues: ["optional issue"],
      },
      null,
      2
    ),
  ].filter(Boolean);
  return lines.join("\n");
}

function parseFrontierStructuredCounts(output: string): Partial<{
  acceptedCount: number;
  duplicateCount: number;
  rejectedCount: number;
  discoveredCount: number;
  coverageHint: string;
  nextCursor: string;
  mergeSummary: string;
  validationIssues: string[];
  records: FrontierStructuredRecord[];
}> | null {
  const trimmed = String(output || "").trim();
  if (!trimmed) return null;

  const candidates = [trimmed];
  const fenced = trimmed.match(/```json\s*([\s\S]+?)```/i);
  if (fenced?.[1]) candidates.push(fenced[1].trim());
  const promptIndex = trimmed.indexOf("Prompt:");
  if (promptIndex >= 0) {
    candidates.push(trimmed.slice(promptIndex + "Prompt:".length).trim());
  }

  for (const candidate of candidates) {
    if (!candidate.startsWith("{")) continue;
    try {
      const parsed = JSON.parse(candidate) as Record<string, unknown>;
      const numberField = (key: string): number | undefined => {
        const value = parsed[key];
        return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : undefined;
      };
      const stringField = (key: string): string | undefined => {
        const value = parsed[key];
        return typeof value === "string" && value.trim() ? value.trim() : undefined;
      };
      const stringListField = (key: string): string[] | undefined => {
        const value = parsed[key];
        if (!Array.isArray(value)) return undefined;
        const values = value
          .map((entry) => (typeof entry === "string" ? entry.trim() : ""))
          .filter(Boolean);
        return values.length ? dedupeLimitedStrings(values, 12) : undefined;
      };
      const recordsField = (key: string): FrontierStructuredRecord[] | undefined => {
        const value = parsed[key];
        if (!Array.isArray(value)) return undefined;
        const records = value
          .map((entry): FrontierStructuredRecord | null => {
            if (!entry || typeof entry !== "object") return null;
            const record = entry as Record<string, unknown>;
            const title = typeof record.title === "string" && record.title.trim() ? record.title.trim() : "";
            const status =
              typeof record.status === "string" && ["accepted", "duplicate", "rejected"].includes(record.status)
                ? (record.status as FrontierStructuredRecord["status"])
                : null;
            if (!title || !status) return null;
            return {
              recordId: typeof record.recordId === "string" && record.recordId.trim() ? record.recordId.trim() : undefined,
              title,
              sourceRef:
                typeof record.sourceRef === "string" && record.sourceRef.trim() ? record.sourceRef.trim() : undefined,
              status,
              reason: typeof record.reason === "string" && record.reason.trim() ? record.reason.trim() : undefined,
            };
          })
          .filter((entry): entry is FrontierStructuredRecord => Boolean(entry));
        return records.length ? records : undefined;
      };
      return {
        acceptedCount: numberField("acceptedCount"),
        duplicateCount: numberField("duplicateCount"),
        rejectedCount: numberField("rejectedCount"),
        discoveredCount: numberField("discoveredCount"),
        coverageHint: stringField("coverageHint"),
        nextCursor: stringField("nextCursor"),
        mergeSummary: stringField("mergeSummary"),
        validationIssues: stringListField("validationIssues"),
        records: recordsField("records"),
      };
    } catch {
      continue;
    }
  }

  return null;
}

function frontierStructuredPercent(structuredMergeShards: number, mergedShards: number): number {
  if (mergedShards <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((structuredMergeShards / mergedShards) * 100)));
}

function frontierShardReviewable(shard: FrontierShard): boolean {
  return shard.status === "failed" || (shard.status === "merged" && Boolean(shard.validationStatus) && shard.validationStatus !== "validated");
}

function frontierShardNeedsFounderReview(shard: FrontierShard): boolean {
  return frontierShardReviewable(shard) && shard.reviewDecision !== "safe_to_continue";
}

function frontierReviewGateShard(shards: FrontierShard[]): FrontierShard | null {
  return shards.find((entry) => frontierShardNeedsFounderReview(entry)) || null;
}

function summarizeImportedSkillReviews(skillInstallations: SkillInstallation[]): {
  pendingCount: number;
  blockedCount: number;
  reviewInstallationId?: string;
} {
  let pendingCount = 0;
  let blockedCount = 0;
  let blockedInstallationId: string | undefined;
  let pendingInstallationId: string | undefined;

  for (const installation of skillInstallations) {
    const metadata = installation.externalMetadata;
    if (!metadata || metadata.ecosystem !== "openclaw") continue;
    if (metadata.adapterReviewStatus === "blocked") {
      blockedCount += 1;
      if (!blockedInstallationId) {
        blockedInstallationId = installation.installationId;
      }
      continue;
    }
    if (metadata.runtimeStatus === "adapter_required" && metadata.adapterReviewStatus !== "compatible") {
      pendingCount += 1;
      if (!pendingInstallationId) {
        pendingInstallationId = installation.installationId;
      }
    }
  }

  return {
    pendingCount,
    blockedCount,
    reviewInstallationId: blockedInstallationId || pendingInstallationId,
  };
}

function buildFrontierAnalytics(
  frontier: FrontierObjective,
  shards: FrontierShard[],
  coverage: FrontierCoverage | null
): FrontierAnalytics {
  const structuredMergeShards = shards.filter((entry) => entry.status === "merged" && entry.mergeMode === "structured").length;
  const heuristicMergeShards = shards.filter((entry) => entry.status === "merged" && entry.mergeMode === "heuristic").length;
  const validatedStructuredShards = shards.filter((entry) => entry.validationStatus === "validated").length;
  const structuredIssueShards = shards.filter((entry) => entry.validationStatus === "validated_with_issues").length;
  const heuristicFallbackShards = shards.filter((entry) => entry.validationStatus === "heuristic_fallback").length;
  const reviewRequiredShards = shards.filter((entry) => frontierShardNeedsFounderReview(entry)).length;
  const safeToContinueShards = shards.filter((entry) => entry.reviewDecision === "safe_to_continue").length;
  const manualFollowUpShards = shards.filter((entry) => entry.reviewDecision === "manual_follow_up").length;
  const readyToMergeShards = shards.filter((entry) => entry.status === "completed").length;
  const recentMergeIssues = dedupeLimitedStrings(
    shards.flatMap((entry) => entry.mergeIssues || []).filter(Boolean).slice(-12),
    12
  );
  const coverageHints = coverage?.coverageHints || [];
  return {
    frontierId: frontier.frontierId,
    totalShards: frontier.totalShards,
    pendingShards: frontier.pendingShards,
    activeShards: frontier.activeShards,
    readyToMergeShards,
    mergedShards: frontier.mergedShards,
    failedShards: frontier.failedShards,
    skippedShards: frontier.skippedShards,
    structuredMergeShards,
    heuristicMergeShards,
    validatedStructuredShards,
    structuredIssueShards,
    heuristicFallbackShards,
    reviewRequiredShards,
    safeToContinueShards,
    manualFollowUpShards,
    structuredMergePercent: frontierStructuredPercent(structuredMergeShards, frontier.mergedShards),
    acceptedCount: coverage?.mergedCount || 0,
    duplicateCount: coverage?.duplicateCount || 0,
    rejectedCount: coverage?.rejectedCount || 0,
    discoveredCount: coverage?.discoveredCount || 0,
    coverageHintCount: coverageHints.length,
    latestCoverageHint: coverageHints.length ? coverageHints[coverageHints.length - 1] : undefined,
    recentMergeIssues,
  };
}

function validateStructuredFrontierResult(input: {
  shard: FrontierShard;
  parsed: Partial<{
    acceptedCount: number;
    duplicateCount: number;
    rejectedCount: number;
    discoveredCount: number;
    coverageHint: string;
    nextCursor: string;
    mergeSummary: string;
    validationIssues: string[];
    records: FrontierStructuredRecord[];
  }> | null;
}):
  | {
      mergeMode: FrontierMergeMode;
      validationStatus: FrontierValidationStatus;
      validationSummary: string;
      mergeIssues: string[];
      structuredResult?: FrontierStructuredResult;
    }
  | {
      mergeMode: FrontierMergeMode;
      validationStatus: FrontierValidationStatus;
      validationSummary: string;
      mergeIssues: string[];
      structuredResult?: undefined;
    } {
  if (!input.parsed) {
    return {
      mergeMode: "heuristic",
      validationStatus: "heuristic_fallback",
      validationSummary: "ChipOS did not receive a structured shard result and fell back to heuristic merge coverage.",
      mergeIssues: ["Missing structured shard merge payload; ChipOS used heuristic coverage fallback."],
    };
  }

  const records = input.parsed.records || [];
  const recordAccepted = records.filter((entry) => entry.status === "accepted").length;
  const recordDuplicates = records.filter((entry) => entry.status === "duplicate").length;
  const recordRejected = records.filter((entry) => entry.status === "rejected").length;
  const recordDiscovered = records.length;
  const mergeIssues = [...(input.parsed.validationIssues || [])];

  const acceptedCount = records.length ? recordAccepted : input.parsed.acceptedCount ?? 0;
  const duplicateCount = records.length ? recordDuplicates : input.parsed.duplicateCount ?? 0;
  const rejectedCount = records.length ? recordRejected : input.parsed.rejectedCount ?? 0;
  let discoveredCount = input.parsed.discoveredCount ?? recordDiscovered;

  if (records.length) {
    if (input.parsed.acceptedCount !== undefined && input.parsed.acceptedCount !== acceptedCount) {
      mergeIssues.push(`acceptedCount did not match structured records; ChipOS normalized it to ${acceptedCount}.`);
    }
    if (input.parsed.duplicateCount !== undefined && input.parsed.duplicateCount !== duplicateCount) {
      mergeIssues.push(`duplicateCount did not match structured records; ChipOS normalized it to ${duplicateCount}.`);
    }
    if (input.parsed.rejectedCount !== undefined && input.parsed.rejectedCount !== rejectedCount) {
      mergeIssues.push(`rejectedCount did not match structured records; ChipOS normalized it to ${rejectedCount}.`);
    }
    if (input.parsed.discoveredCount !== undefined && input.parsed.discoveredCount !== recordDiscovered) {
      mergeIssues.push(`discoveredCount did not match structured records; ChipOS normalized it to ${Math.max(discoveredCount, recordDiscovered)}.`);
    }
    discoveredCount = Math.max(discoveredCount, recordDiscovered);
  }

  const minimumDiscovered = acceptedCount + duplicateCount + rejectedCount;
  if (discoveredCount < minimumDiscovered) {
    mergeIssues.push(`discoveredCount was smaller than accepted+duplicate+rejected; ChipOS normalized it to ${minimumDiscovered}.`);
    discoveredCount = minimumDiscovered;
  }

  const coverageHint = input.parsed.coverageHint || input.shard.coverageKey || input.shard.label;
  if (!input.parsed.coverageHint) {
    mergeIssues.push("Structured shard payload did not include coverageHint; ChipOS used shard coverage memory instead.");
  }
  const mergeSummary =
    input.parsed.mergeSummary || `Merged shard ${input.shard.label} with structured validation.`;
  if (!input.parsed.mergeSummary) {
    mergeIssues.push("Structured shard payload did not include mergeSummary; ChipOS generated one.");
  }

  const structuredResult: FrontierStructuredResult = {
    acceptedCount,
    duplicateCount,
    rejectedCount,
    discoveredCount,
    coverageHint,
    nextCursor: input.parsed.nextCursor,
    mergeSummary,
    validationIssues: dedupeLimitedStrings(mergeIssues, 12),
    records,
  };
  const validationStatus: FrontierValidationStatus = structuredResult.validationIssues.length
    ? "validated_with_issues"
    : "validated";
  return {
    mergeMode: "structured",
    validationStatus,
    validationSummary:
      validationStatus === "validated"
        ? "ChipOS validated a structured shard result."
        : `ChipOS validated a structured shard result with ${structuredResult.validationIssues.length} issue(s).`,
    mergeIssues: structuredResult.validationIssues,
    structuredResult,
  };
}

export interface ChipKernelOptions {
  persist?: boolean;
  dataDir?: string;
  fetchImpl?: typeof fetch;
  engineGatewayRunner?: EngineGatewayRunner;
  workerSessionMessageLimit?: number;
  workerSessionTaskLimit?: number;
  workerSessionApproxTokenLimit?: number;
  workerSessionNoiseTokenLimit?: number;
  automaticSetupRetryLimit?: number;
}

export interface CompanyDataExport {
  companyId: string;
  policy: ReturnType<CompanyPolicyStore["get"]>;
  owner: OwnerProfile | null;
  sessions: Array<
    Pick<
      OwnerSession,
      "sessionId" | "ownerId" | "credentialId" | "status" | "createdAt" | "updatedAt" | "lastUsedAt" | "expiresAt" | "closedAt" | "closeReason"
    >
  >;
  projects: ProjectRoot[];
  channels: Channel[];
  workspaceChannelPreferences: WorkspaceChannelPreference[];
  setupPlans: SetupPlan[];
  setupSteps: SetupStep[];
  messages: ChannelMessage[];
  workerSessions: WorkerSession[];
  frontiers: FrontierObjective[];
  frontierShards: FrontierShard[];
  frontierCoverage: FrontierCoverage[];
  engines: EngineConnection[];
  skills: SkillInstallation[];
  stagedRevisions: StagedRevision[];
  recovery: RecoveryState | null;
  credentials: Array<
    Pick<
      ApiCredential,
      | "credentialId"
      | "companyId"
      | "role"
      | "label"
      | "status"
      | "createdAt"
      | "lastUsedAt"
      | "expiresAt"
      | "disabledAt"
      | "disabledReason"
      | "replacedByCredentialId"
      | "rotatedFromCredentialId"
    >
  >;
  memory: ReturnType<MemoryStore["exportCompanyState"]>;
  tasks: TaskRecord[];
  audit: AuditEvent[];
}

export interface AutomaticSetupCycleEntry {
  companyId: string;
  workspaceId: string;
  setupPlanId: string;
  status: "skipped" | "retried" | "dispatched" | "failed";
  setupStepId?: string;
  taskId?: string;
  taskStatus?: TaskStatus;
  reason?: string;
  errorSummary?: string;
}

export interface AutomaticSetupCycleResult {
  scannedPlans: number;
  dispatchedCount: number;
  failedCount: number;
  entries: AutomaticSetupCycleEntry[];
}

export interface AutomaticSkillInstallCycleEntry {
  companyId: string;
  installationId: string;
  packageId: string;
  status: "installed" | "failed" | "skipped";
  reason?: string;
}

export interface AutomaticSkillInstallCycleResult {
  scannedInstallations: number;
  completedCount: number;
  failedCount: number;
  entries: AutomaticSkillInstallCycleEntry[];
}

export interface AutomaticFrontierCycleEntry {
  companyId: string;
  frontierId: string;
  shardId?: string;
  status: "skipped" | "dispatched" | "merged" | "failed";
  taskId?: string;
  taskStatus?: TaskStatus;
  reason?: string;
  errorSummary?: string;
}

export interface AutomaticFrontierCycleResult {
  scannedFrontiers: number;
  dispatchedCount: number;
  mergedCount: number;
  failedCount: number;
  entries: AutomaticFrontierCycleEntry[];
}

export class ChipKernel {
  private readonly registry = new Registry();
  private readonly memory = new MemoryStore();
  private readonly policies = new CompanyPolicyStore();
  private readonly auth = new AuthStore();
  private readonly audit = new AuditStore();
  private readonly providers = new ProviderRegistry();
  private readonly instance = new InstanceStateStore();
  private readonly runtime = new Runtime(this.providers);
  private readonly revisions: RevisionWorkspaceManager;
  private readonly tasks = new Map<string, TaskRecord>();
  private readonly persistence: KernelStateStore | null;
  private readonly ownerAuthPersistence: OwnerAuthStateFileStore | null;
  private readonly engineAuth = new EngineAuthStateStore();
  private readonly engineAuthPersistence: EngineAuthStateFileStore | null;
  private readonly auditJournal: AuditJournalStore | null;
  private readonly auditDeadLetters: FileAuditDeadLetterStore | null;
  private readonly auditMirror: AuditMirror;
  private readonly fetchImpl?: typeof fetch;
  private readonly engineGatewayRunner?: EngineGatewayRunner;
  private readonly workerSessionMessageLimit: number;
  private readonly workerSessionTaskLimit: number;
  private readonly workerSessionApproxTokenLimit: number;
  private readonly workerSessionNoiseTokenLimit: number;
  private readonly automaticSetupRetryLimit: number;

  constructor(options: ChipKernelOptions = {}) {
    this.fetchImpl = options.fetchImpl;
    this.engineGatewayRunner = options.engineGatewayRunner;
    this.workerSessionMessageLimit =
      options.workerSessionMessageLimit ||
      positiveIntegerFromEnv("CHIPOS_WORKER_SESSION_MESSAGE_LIMIT") ||
      12;
    this.workerSessionTaskLimit =
      options.workerSessionTaskLimit || positiveIntegerFromEnv("CHIPOS_WORKER_SESSION_TASK_LIMIT") || 6;
    this.workerSessionApproxTokenLimit =
      options.workerSessionApproxTokenLimit ||
      positiveIntegerFromEnv("CHIPOS_WORKER_SESSION_APPROX_TOKEN_LIMIT") ||
      1200;
    this.workerSessionNoiseTokenLimit =
      options.workerSessionNoiseTokenLimit ||
      positiveIntegerFromEnv("CHIPOS_WORKER_SESSION_NOISE_TOKEN_LIMIT") ||
      600;
    this.automaticSetupRetryLimit =
      options.automaticSetupRetryLimit || positiveIntegerFromEnv("CHIPOS_SETUP_AUTO_RETRY_LIMIT") || 2;
    this.revisions = new RevisionWorkspaceManager(options.dataDir);
    this.persistence = options.persist === false ? null : new KernelStateStore(options.dataDir);
    this.ownerAuthPersistence = options.persist === false ? null : new OwnerAuthStateFileStore(options.dataDir);
    this.engineAuthPersistence = options.persist === false ? null : new EngineAuthStateFileStore(options.dataDir);
    this.auditJournal = options.persist === false ? null : new AuditJournalStore(options.dataDir);
    this.auditDeadLetters = options.persist === false ? null : new FileAuditDeadLetterStore(options.dataDir);
    this.auditMirror = makeAuditMirror(options.dataDir, this.auditDeadLetters || undefined);
    const snapshot = this.persistence?.load();
    const ownerAuthSnapshot = this.ownerAuthPersistence?.load();
    const engineAuthSnapshot = this.engineAuthPersistence?.load();
    if (snapshot) {
      const {
        ownerSecrets: legacyOwnerSecrets,
        ownerSessions: legacyOwnerSessions,
        ownerHandoffTokens: legacyOwnerHandoffTokens,
        ...publicInstanceState
      } = snapshot.instanceState;
      this.policies.loadSnapshot(snapshot.policies);
      this.auth.loadSnapshot(snapshot.credentials);
      this.memory.loadSnapshot(snapshot.memory);
      this.providers.loadTelemetrySnapshot(snapshot.providerTelemetry);
      this.instance.loadSnapshot({
        ...publicInstanceState,
        ...(legacyOwnerSecrets
          ? { ownerSecrets: legacyOwnerSecrets as Record<string, OwnerSecret> }
          : {}),
        ...(legacyOwnerSessions
          ? { ownerSessions: legacyOwnerSessions as Record<string, OwnerSession> }
          : {}),
        ...(legacyOwnerHandoffTokens
          ? { ownerHandoffTokens: legacyOwnerHandoffTokens as Record<string, OwnerHandoffToken> }
          : {}),
        ...(ownerAuthSnapshot || {}),
      });
      this.engineAuth.loadSnapshot(engineAuthSnapshot);
      const journalEvents = this.auditJournal?.load() || [];
      this.audit.loadSnapshot(journalEvents.length ? journalEvents : snapshot.audit);
      if (this.auditJournal && !journalEvents.length && snapshot.audit.length) {
        this.auditJournal.replace(snapshot.audit);
      }
      for (const [taskId, task] of Object.entries(snapshot.tasks)) {
        this.tasks.set(taskId, task);
      }
    }
    this.auth.ensureBootstrapCredential();
    this.applyRetentionPolicies();
    this.persistState();
  }

  getRegistry() {
    return {
      apps: this.registry.listApps(),
      skills: this.registry.listSkills(),
      protectedCorePackages: this.registry.listProtectedCorePackages(),
      capabilitySlots: this.registry.listCapabilitySlots(),
      officialSkillPackages: this.registry.listOfficialSkillPackages(),
    };
  }

  getMemory(companyId: string) {
    return this.memory.exportCompanyState(companyId);
  }

  pageMemory(input: {
    companyId: string;
    workspaceId?: string;
    beforeNodeId?: string;
    limit?: number;
    domains?: ("kernel" | "workspace" | "relationship" | "workflow" | "experience" | "site" | "skill")[];
    workflowId?: string;
    taskId?: string;
    relationshipId?: string;
    tags?: string[];
    query?: string;
    sinceIso?: string;
    statusFacet?: "attention" | "stable";
  }) {
    return this.memory.page(input.companyId, {
      workspaceId: input.workspaceId,
      beforeNodeId: input.beforeNodeId,
      limit: input.limit,
      domains: input.domains,
      workflowId: input.workflowId,
      taskId: input.taskId,
      relationshipId: input.relationshipId,
      tags: input.tags,
      query: input.query,
      sinceIso: input.sinceIso,
      statusFacet: input.statusFacet,
    });
  }

  listProviderTelemetry() {
    return this.providers.listTelemetry();
  }

  upsertOwnerProfile(input: {
    companyId: string;
    email: string;
    preferredLanguage: "en" | "de" | "vi";
    displayName?: string;
    password?: string;
  }) {
    const owner = this.instance.upsertOwnerProfile(input);
    if (input.password) {
      this.instance.upsertOwnerSecret({
        companyId: input.companyId,
        ownerId: owner.ownerId,
        email: owner.email,
        passwordHash: hashPassword(input.password),
      });
    } else {
      this.instance.syncOwnerSecretEmail(input.companyId, owner.ownerId, owner.email);
    }
    this.persistState();
    return owner;
  }

  getOwnerProfile(companyId: string) {
    return this.instance.getOwnerProfile(companyId);
  }

  private resolveOwnerLogin(input: { companyId: string; email: string; password: string }) {
    const owner = this.instance.getOwnerProfile(input.companyId);
    const secret = this.instance.getOwnerSecret(input.companyId);
    if (!owner || !secret) {
      throw new Error("Owner login is not configured for this company");
    }
    if (owner.email !== input.email || secret.email !== input.email) {
      throw new Error("Invalid owner email or password");
    }
    if (!verifyPassword(input.password, secret.passwordHash)) {
      throw new Error("Invalid owner email or password");
    }
    return owner;
  }

  verifyOwnerLogin(input: { companyId: string; email: string; password: string }) {
    return {
      owner: this.resolveOwnerLogin(input),
    };
  }

  loginOwner(input: { companyId: string; email: string; password: string }) {
    const owner = this.resolveOwnerLogin(input);
    const issued = this.auth.issueCredential({
      companyId: input.companyId,
      role: "company_admin",
      label: "owner session",
      expiresAt: plusDays(14),
    });
    const session = this.instance.createOwnerSession({
      companyId: input.companyId,
      ownerId: owner.ownerId,
      credentialId: issued.credential.credentialId,
      expiresAt: issued.credential.expiresAt,
    });
    this.persistState();
    return {
      owner,
      session,
      credential: issued.credential,
    };
  }

  issueOwnerHandoffToken(input: { companyId: string; email: string; password: string }) {
    const owner = this.resolveOwnerLogin(input);
    const token = this.instance.createOwnerHandoffToken({
      companyId: input.companyId,
      ownerId: owner.ownerId,
      expiresAt: plusMinutes(10),
    });
    this.persistState();
    return {
      owner,
      token,
    };
  }

  exchangeOwnerHandoffToken(handoffTokenId: string) {
    const token = this.instance.getOwnerHandoffToken(handoffTokenId);
    if (!token || token.status !== "active") {
      throw new Error("Owner handoff token is invalid or expired");
    }
    const owner = this.instance.getOwnerProfile(token.companyId);
    if (!owner || owner.ownerId !== token.ownerId) {
      this.instance.closeOwnerHandoffToken(handoffTokenId, "revoked");
      this.persistState();
      throw new Error("Owner handoff token is no longer valid");
    }
    const issued = this.auth.issueCredential({
      companyId: token.companyId,
      role: "company_admin",
      label: "owner session",
      expiresAt: plusDays(14),
    });
    const session = this.instance.createOwnerSession({
      companyId: token.companyId,
      ownerId: owner.ownerId,
      credentialId: issued.credential.credentialId,
      expiresAt: issued.credential.expiresAt,
    });
    this.instance.consumeOwnerHandoffToken(handoffTokenId, session.sessionId);
    this.persistState();
    return {
      owner,
      session,
      credential: issued.credential,
    };
  }

  createProjectRoot(input: {
    companyId: string;
    workspaceId: string;
    label: string;
    rootPath: string;
    source: "server_existing" | "server_created" | "github";
    programmingLanguage?: string;
    framework?: string;
    gitInitialized: boolean;
    repoUrl?: string;
  }) {
    const rootPath =
      input.source === "server_existing" ? assertExistingProjectRootAllowed(input.rootPath) : path.resolve(input.rootPath);
    const project = this.instance.createProjectRoot({
      ...input,
      rootPath,
    });
    this.persistState();
    return project;
  }

  listProjectRoots(companyId: string, workspaceId?: string) {
    return this.instance.listProjectRoots(companyId, workspaceId);
  }

  getProjectRoot(projectId: string) {
    return this.instance.getProjectRoot(projectId);
  }

  discoverProjectCandidates(input: {
    companyId: string;
    workspaceId?: string;
    roots?: string[];
    limit?: number;
    maxDepth?: number;
  }): ProjectDiscoveryCandidate[] {
    return this.discoverProjectCandidateSnapshot(input).candidates;
  }

  private discoverProjectCandidateSnapshot(input: {
    companyId: string;
    workspaceId?: string;
    roots?: string[];
    limit?: number;
    maxDepth?: number;
  }): { candidates: ProjectDiscoveryCandidate[]; hasMore: boolean } {
    const configuredRoots = discoveryRootsFromEnv();
    if (!configuredRoots?.length) {
      return {
        candidates: [],
        hasMore: false,
      };
    }
    const effectiveLimit = Math.min(
      Math.max(input.limit || positiveIntegerFromEnv("CHIPOS_PROJECT_DISCOVERY_LIMIT") || 20, 1),
      100
    );
    const existingPaths = new Set(
      this.instance
        .listProjectRoots(input.companyId, input.workspaceId)
        .map((project) => path.resolve(project.rootPath))
    );
    const discovered = discoverProjects({
      roots: configuredRoots,
      maxDepth: input.maxDepth || positiveIntegerFromEnv("CHIPOS_PROJECT_DISCOVERY_MAX_DEPTH"),
      limit: Math.max((effectiveLimit + 1) * 3, effectiveLimit + 1),
    });

    const filtered = discovered.filter((candidate) => !existingPaths.has(path.resolve(candidate.rootPath)));
    return {
      candidates: filtered.slice(0, effectiveLimit),
      hasMore: filtered.length > effectiveLimit,
    };
  }

  createChannel(input: {
    companyId: string;
    workspaceId: string;
    kind: "general" | "project";
    name: string;
    boundProjectId: string;
    parentChannelId?: string;
  }) {
    const channel = this.instance.createChannel(input);
    this.persistState();
    return channel;
  }

  activateChannel(input: {
    companyId: string;
    workspaceId: string;
    channelId: string;
  }): { channel: Channel; project: ProjectRoot } {
    const channel = this.instance.getChannel(input.channelId);
    if (!channel || channel.companyId !== input.companyId || channel.workspaceId !== input.workspaceId) {
      throw new Error("Unknown company channel");
    }
    const project = this.instance.getProjectRoot(channel.boundProjectId);
    if (!project || project.companyId !== input.companyId || project.workspaceId !== input.workspaceId) {
      throw new Error("Channel is not bound to a valid company project");
    }
    this.instance.upsertWorkspaceChannelPreference({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      lastActiveChannelId: channel.channelId,
    });
    this.persistState();
    return { channel, project };
  }

  listChannels(companyId: string, workspaceId?: string) {
    return this.instance.listChannels(companyId, workspaceId);
  }

  getChannel(channelId: string) {
    return this.instance.getChannel(channelId);
  }

  createFrontierObjective(input: {
    companyId: string;
    workspaceId: string;
    kind: FrontierObjective["kind"];
    title: string;
    objective: string;
    shardStrategy: FrontierObjective["shardStrategy"];
    sourceLabel?: string;
  }): FrontierObjective {
    const frontier = this.instance.createFrontier({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      kind: input.kind,
      title: input.title,
      objective: input.objective,
      sourceLabel: input.sourceLabel,
      shardStrategy: input.shardStrategy,
      status: "planning",
      totalShards: 0,
      pendingShards: 0,
      activeShards: 0,
      completedShards: 0,
      mergedShards: 0,
      failedShards: 0,
      skippedShards: 0,
      coveragePercent: 0,
    });
    this.instance.upsertFrontierCoverage({
      frontierId: frontier.frontierId,
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      coverageHints: [],
      mergedCount: 0,
      structuredMergeCount: 0,
      heuristicMergeCount: 0,
      duplicateCount: 0,
      rejectedCount: 0,
      discoveredCount: 0,
    });
    this.persistState();
    return frontier;
  }

  getFrontierObjective(frontierId: string): FrontierObjective | null {
    return this.instance.getFrontier(frontierId);
  }

  listFrontierObjectives(companyId: string, workspaceId?: string): FrontierObjective[] {
    return this.instance.listFrontiers(companyId, workspaceId);
  }

  listFrontierShards(input: { companyId: string; frontierId: string }): FrontierShard[] {
    return this.instance.listFrontierShards(input.companyId, input.frontierId);
  }

  getFrontierCoverage(frontierId: string): FrontierCoverage | null {
    return this.instance.getFrontierCoverage(frontierId);
  }

  planFrontierShards(input: {
    companyId: string;
    frontierId: string;
    shards: Array<{
      label: string;
      objective: string;
      coverageKey?: string;
      cursor?: string;
      inputHints?: string[];
    }>;
  }): {
    frontier: FrontierObjective;
    shards: FrontierShard[];
    coverage: FrontierCoverage;
  } {
    const frontier = this.instance.getFrontier(input.frontierId);
    if (!frontier || frontier.companyId !== input.companyId) {
      throw new Error("Unknown company frontier");
    }
    const existingShards = this.instance.listFrontierShards(input.companyId, frontier.frontierId);
    const existingCoverageKeys = new Set(
      existingShards.map((entry) => String(entry.coverageKey || "").trim()).filter(Boolean)
    );
    const newCoverageKeys = new Set<string>();
    for (const shard of input.shards) {
      const key = String(shard.coverageKey || "").trim();
      if (!key) continue;
      if (existingCoverageKeys.has(key) || newCoverageKeys.has(key)) {
        throw new Error(`Duplicate frontier coverage key: ${key}`);
      }
      newCoverageKeys.add(key);
    }

    const nextOrder = existingShards.reduce((max, entry) => Math.max(max, entry.order), -1) + 1;
    const planned = input.shards.map((entry, index) =>
      this.instance.createFrontierShard({
        frontierId: frontier.frontierId,
        companyId: frontier.companyId,
        workspaceId: frontier.workspaceId,
        order: nextOrder + index,
        label: entry.label,
        objective: entry.objective,
        status: "pending",
        coverageKey: entry.coverageKey,
        cursor: entry.cursor,
        inputHints: dedupeLimitedStrings(entry.inputHints || [entry.label], 12),
        retryCount: 0,
        mergeIssues: [],
        acceptedCount: 0,
        duplicateCount: 0,
        rejectedCount: 0,
        discoveredCount: 0,
      })
    );
    const reconciled = reconcileFrontierObjective(frontier, existingShards.concat(planned));
    this.instance.upsertFrontier(reconciled);
    const coverage =
      this.instance.getFrontierCoverage(frontier.frontierId) ||
      this.instance.upsertFrontierCoverage({
        frontierId: frontier.frontierId,
        companyId: frontier.companyId,
        workspaceId: frontier.workspaceId,
        coverageHints: [],
        mergedCount: 0,
        structuredMergeCount: 0,
        heuristicMergeCount: 0,
        duplicateCount: 0,
        rejectedCount: 0,
        discoveredCount: 0,
      });
    this.persistState();
    return {
      frontier: reconciled,
      shards: planned,
      coverage,
    };
  }

  markFrontierShardDispatched(input: {
    companyId: string;
    frontierId: string;
    shardId: string;
    taskId: string;
    workerSessionId?: string;
  }): {
    frontier: FrontierObjective;
    shard: FrontierShard;
    coverage: FrontierCoverage;
  } {
    const frontier = this.instance.getFrontier(input.frontierId);
    const shard = this.instance.getFrontierShard(input.shardId);
    if (!frontier || frontier.companyId !== input.companyId) {
      throw new Error("Unknown company frontier");
    }
    if (!shard || shard.companyId !== input.companyId || shard.frontierId !== frontier.frontierId) {
      throw new Error("Unknown company frontier shard");
    }
    const updatedShard = this.instance.upsertFrontierShard({
      ...shard,
      status: "dispatched",
      lastTaskId: input.taskId,
      workerSessionId: input.workerSessionId,
      retryCount: shard.status === "failed" ? shard.retryCount + 1 : shard.retryCount,
      startedAt: shard.startedAt || nowIso(),
      completedAt: undefined,
      failedAt: undefined,
    });
    const reconciled = reconcileFrontierObjective(frontier, this.instance.listFrontierShards(input.companyId, frontier.frontierId));
    this.instance.upsertFrontier(reconciled);
    const coverage =
      this.instance.getFrontierCoverage(frontier.frontierId) ||
      this.instance.upsertFrontierCoverage({
        frontierId: frontier.frontierId,
        companyId: frontier.companyId,
        workspaceId: frontier.workspaceId,
        coverageHints: [],
        mergedCount: 0,
        structuredMergeCount: 0,
        heuristicMergeCount: 0,
        duplicateCount: 0,
        rejectedCount: 0,
        discoveredCount: 0,
      });
    this.persistState();
    return {
      frontier: reconciled,
      shard: updatedShard,
      coverage,
    };
  }

  recordFrontierShardOutcome(input: {
    companyId: string;
    frontierId: string;
    shardId: string;
    status: Extract<FrontierShard["status"], "completed" | "merged" | "failed" | "skipped">;
    summary?: string;
    mergeSummary?: string;
    mergeMode?: FrontierMergeMode;
    validationStatus?: FrontierValidationStatus;
    validationSummary?: string;
    structuredResult?: FrontierStructuredResult;
    validatedAt?: string;
    mergeIssues?: string[];
    lastTaskId?: string;
    workerSessionId?: string;
    acceptedCount?: number;
    duplicateCount?: number;
    rejectedCount?: number;
    discoveredCount?: number;
    coverageHint?: string;
    nextCursor?: string;
  }): {
    frontier: FrontierObjective;
    shard: FrontierShard;
    coverage: FrontierCoverage;
  } {
    const frontier = this.instance.getFrontier(input.frontierId);
    const shard = this.instance.getFrontierShard(input.shardId);
    if (!frontier || frontier.companyId !== input.companyId) {
      throw new Error("Unknown company frontier");
    }
    if (!shard || shard.companyId !== input.companyId || shard.frontierId !== frontier.frontierId) {
      throw new Error("Unknown company frontier shard");
    }

    const acceptedCount = input.status === "merged" ? Math.max(0, input.acceptedCount || 0) : 0;
    const duplicateCount = input.status === "merged" ? Math.max(0, input.duplicateCount || 0) : 0;
    const rejectedCount = input.status === "merged" ? Math.max(0, input.rejectedCount || 0) : 0;
    const discoveredCount = input.status === "merged" ? Math.max(0, input.discoveredCount || 0) : 0;
    const timestamp = nowIso();
    const updatedShard = this.instance.upsertFrontierShard({
      ...shard,
      status: input.status,
      lastTaskId: input.lastTaskId || shard.lastTaskId,
      workerSessionId: input.workerSessionId || shard.workerSessionId,
      resultSummary: input.summary || input.mergeSummary || shard.resultSummary,
      mergeSummary: input.status === "merged" ? input.mergeSummary || input.summary || shard.mergeSummary : undefined,
      mergeMode: input.status === "merged" ? input.mergeMode || "heuristic" : undefined,
      validationStatus: input.validationStatus || (input.status === "merged" ? shard.validationStatus : undefined),
      validationSummary: input.validationSummary || (input.status === "merged" ? shard.validationSummary : undefined),
      structuredResult: input.structuredResult || (input.status === "merged" ? shard.structuredResult : undefined),
      validatedAt: input.validatedAt || (input.status === "merged" ? shard.validatedAt : undefined),
      reviewDecision:
        input.status === "merged" || input.status === "failed"
          ? undefined
          : input.status === "completed"
            ? shard.reviewDecision
            : undefined,
      reviewNote:
        input.status === "merged" || input.status === "failed"
          ? undefined
          : input.status === "completed"
            ? shard.reviewNote
            : undefined,
      reviewedAt:
        input.status === "merged" || input.status === "failed"
          ? undefined
          : input.status === "completed"
            ? shard.reviewedAt
            : undefined,
      mergeIssues: input.status === "merged" ? dedupeLimitedStrings(input.mergeIssues || [], 12) : [],
      acceptedCount,
      duplicateCount,
      rejectedCount,
      discoveredCount,
      startedAt: shard.startedAt || timestamp,
      completedAt:
        input.status === "completed" || input.status === "merged" || input.status === "skipped"
          ? timestamp
          : undefined,
      failedAt: input.status === "failed" ? timestamp : undefined,
    });

    const existingCoverage =
      this.instance.getFrontierCoverage(frontier.frontierId) ||
      this.instance.upsertFrontierCoverage({
        frontierId: frontier.frontierId,
        companyId: frontier.companyId,
        workspaceId: frontier.workspaceId,
        coverageHints: [],
        mergedCount: 0,
        structuredMergeCount: 0,
        heuristicMergeCount: 0,
        duplicateCount: 0,
        rejectedCount: 0,
        discoveredCount: 0,
      });

    const coverageDeltaAccepted = acceptedCount - (shard.acceptedCount || 0);
    const coverageDeltaDuplicates = duplicateCount - (shard.duplicateCount || 0);
    const coverageDeltaRejected = rejectedCount - (shard.rejectedCount || 0);
    const coverageDeltaDiscovered = discoveredCount - (shard.discoveredCount || 0);
    const structuredMergeDelta =
      (input.status === "merged" && (input.mergeMode || "heuristic") === "structured" ? 1 : 0) -
      (shard.mergeMode === "structured" ? 1 : 0);
    const heuristicMergeDelta =
      (input.status === "merged" && (input.mergeMode || "heuristic") === "heuristic" ? 1 : 0) -
      (shard.mergeMode === "heuristic" ? 1 : 0);
    const updatedCoverage =
      input.status === "merged"
        ? this.instance.upsertFrontierCoverage({
            ...existingCoverage,
            coverageHints: dedupeLimitedStrings(
              [
                ...existingCoverage.coverageHints,
                updatedShard.coverageKey || "",
                input.coverageHint || "",
              ],
              24
            ),
            lastCursor: input.nextCursor || existingCoverage.lastCursor,
            mergedCount: Math.max(0, existingCoverage.mergedCount + coverageDeltaAccepted),
            structuredMergeCount: Math.max(0, existingCoverage.structuredMergeCount + structuredMergeDelta),
            heuristicMergeCount: Math.max(0, existingCoverage.heuristicMergeCount + heuristicMergeDelta),
            duplicateCount: Math.max(0, existingCoverage.duplicateCount + coverageDeltaDuplicates),
            rejectedCount: Math.max(0, existingCoverage.rejectedCount + coverageDeltaRejected),
            discoveredCount: Math.max(0, existingCoverage.discoveredCount + coverageDeltaDiscovered),
          })
        : existingCoverage;

    const reconciled = reconcileFrontierObjective(frontier, this.instance.listFrontierShards(input.companyId, frontier.frontierId));
    this.instance.upsertFrontier({
      ...reconciled,
      lastErrorSummary: input.status === "failed" ? input.summary || updatedShard.resultSummary : reconciled.lastErrorSummary,
    });
    this.persistState();
    return {
      frontier: this.instance.getFrontier(frontier.frontierId)!,
      shard: updatedShard,
      coverage: updatedCoverage,
    };
  }

  getFrontierSnapshot(input: { companyId: string; frontierId: string }): FrontierSnapshot {
    const frontier = this.instance.getFrontier(input.frontierId);
    if (!frontier || frontier.companyId !== input.companyId) {
      throw new Error("Unknown company frontier");
    }
    const shards = this.instance.listFrontierShards(input.companyId, frontier.frontierId);
    const reconciled = reconcileFrontierObjective(frontier, shards);
    const storedFrontier =
      JSON.stringify(reconciled) === JSON.stringify(frontier)
        ? frontier
        : this.instance.upsertFrontier(reconciled);
    if (storedFrontier !== frontier) {
      this.persistState();
    }
    const coverage = this.instance.getFrontierCoverage(frontier.frontierId);
    const nextShard = shards.find((entry) => entry.status === "pending") || null;
    return {
      frontier: storedFrontier,
      shards,
      coverage,
      nextShard,
      analytics: buildFrontierAnalytics(storedFrontier, shards, coverage),
    };
  }

  validateCompletedFrontierShard(input: {
    companyId: string;
    frontierId: string;
    shardId?: string;
  }): FrontierValidationResult {
    const snapshot = this.getFrontierSnapshot(input);
    const shard =
      (input.shardId
        ? snapshot.shards.find((entry) => entry.shardId === input.shardId)
        : snapshot.shards.find((entry) => entry.status === "completed")) || null;
    if (!shard) {
      throw new Error("No completed frontier shard is ready for validation");
    }
    if (shard.status !== "completed") {
      throw new Error("Only completed frontier shards can be validated");
    }
    if (!shard.lastTaskId) {
      throw new Error("Completed frontier shard has no linked task to validate");
    }
    const task = this.getTask(shard.lastTaskId);
    if (!task || task.request.company.companyId !== input.companyId) {
      throw new Error("Unknown frontier task");
    }
    if (task.status !== "completed" || !task.result?.success) {
      throw new Error("Frontier shard task is not ready for validation");
    }

    const validated = validateStructuredFrontierResult({
      shard,
      parsed: parseFrontierStructuredCounts(task.result.output),
    });
    const updatedShard = this.instance.upsertFrontierShard({
      ...shard,
      validationStatus: validated.validationStatus,
      validationSummary: validated.validationSummary,
      structuredResult: validated.structuredResult,
      mergeIssues: validated.mergeIssues,
      validatedAt: nowIso(),
    });
    this.persistState();
    const latestSnapshot = this.getFrontierSnapshot({
      companyId: input.companyId,
      frontierId: input.frontierId,
    });
    return {
      frontier: latestSnapshot.frontier,
      shard: latestSnapshot.shards.find((entry) => entry.shardId === updatedShard.shardId) || updatedShard,
      task,
      analytics: latestSnapshot.analytics,
      validationStatus: validated.validationStatus,
      validationSummary: validated.validationSummary,
      mergeIssues: validated.mergeIssues,
      structuredResult: validated.structuredResult,
    };
  }

  mergeCompletedFrontierShard(input: {
    companyId: string;
    frontierId: string;
    shardId?: string;
  }): FrontierMergeResult {
    const snapshot = this.getFrontierSnapshot(input);
    const shard =
      (input.shardId
        ? snapshot.shards.find((entry) => entry.shardId === input.shardId)
        : snapshot.shards.find((entry) => entry.status === "completed")) || null;
    if (!shard) {
      throw new Error("No completed frontier shard is ready for merge");
    }
    if (shard.status !== "completed") {
      throw new Error("Only completed frontier shards can be merged");
    }
    if (!shard.lastTaskId) {
      throw new Error("Completed frontier shard has no linked task to validate");
    }
    const task = this.getTask(shard.lastTaskId);
    if (!task || task.request.company.companyId !== input.companyId) {
      throw new Error("Unknown frontier task");
    }
    if (task.status !== "completed" || !task.result?.success) {
      throw new Error("Frontier shard task is not ready for merge");
    }

    const validated =
      shard.validationStatus && shard.validatedAt
        ? {
            validationStatus: shard.validationStatus,
            validationSummary:
              shard.validationSummary ||
              (shard.validationStatus === "heuristic_fallback"
                ? "ChipOS did not receive a structured shard result and fell back to heuristic merge coverage."
                : "ChipOS validated a structured shard result."),
            mergeIssues: dedupeLimitedStrings(shard.mergeIssues || [], 12),
            structuredResult: shard.structuredResult,
            mergeMode: shard.mergeMode || (shard.validationStatus === "heuristic_fallback" ? "heuristic" : "structured"),
          }
        : validateStructuredFrontierResult({
            shard,
            parsed: parseFrontierStructuredCounts(task.result.output),
          });
    const merged = this.recordFrontierShardOutcome({
      companyId: input.companyId,
      frontierId: input.frontierId,
      shardId: shard.shardId,
      status: "merged",
      summary: task.result.summary,
      mergeSummary:
        validated.structuredResult?.mergeSummary ||
        `Merged shard ${shard.label} with ${validated.mergeMode === "structured" ? "structured" : "heuristic"} validation.`,
      mergeMode: validated.mergeMode,
      validationStatus: validated.validationStatus,
      validationSummary: validated.validationSummary,
      structuredResult: validated.structuredResult,
      validatedAt: shard.validatedAt || nowIso(),
      mergeIssues: validated.mergeIssues,
      lastTaskId: task.taskId,
      workerSessionId: task.workerSessionId,
      acceptedCount: validated.structuredResult?.acceptedCount || 0,
      duplicateCount: validated.structuredResult?.duplicateCount || 0,
      rejectedCount: validated.structuredResult?.rejectedCount || 0,
      discoveredCount: validated.structuredResult?.discoveredCount || 0,
      coverageHint: validated.structuredResult?.coverageHint || shard.coverageKey || shard.label,
      nextCursor: validated.structuredResult?.nextCursor,
    });
    return {
      frontier: merged.frontier,
      shard: merged.shard,
      task,
      coverage: merged.coverage,
      analytics: buildFrontierAnalytics(
        merged.frontier,
        this.instance.listFrontierShards(input.companyId, input.frontierId),
        merged.coverage
      ),
    };
  }

  retryFailedFrontierShard(input: {
    companyId: string;
    frontierId: string;
    shardId?: string;
  }): FrontierRecoveryResult {
    const snapshot = this.getFrontierSnapshot(input);
    const shard =
      (input.shardId
        ? snapshot.shards.find((entry) => entry.shardId === input.shardId)
        : snapshot.shards.find((entry) => entry.status === "failed")) || null;
    if (!shard) {
      throw new Error("No failed frontier shard is ready for retry");
    }
    if (shard.status !== "failed") {
      throw new Error("Only failed frontier shards can be retried");
    }

    const updatedShard = this.instance.upsertFrontierShard({
      ...shard,
      status: "pending",
      retryCount: shard.retryCount + 1,
      resultSummary: "Retry queued after the previous frontier failure.",
      mergeSummary: undefined,
      mergeMode: undefined,
      validationStatus: undefined,
      validationSummary: undefined,
      validatedAt: undefined,
      reviewDecision: undefined,
      reviewNote: undefined,
      reviewedAt: undefined,
      structuredResult: undefined,
      mergeIssues: [],
      acceptedCount: 0,
      duplicateCount: 0,
      rejectedCount: 0,
      discoveredCount: 0,
      startedAt: undefined,
      completedAt: undefined,
      failedAt: undefined,
    });
    const reconciled = reconcileFrontierObjective(
      snapshot.frontier,
      this.instance.listFrontierShards(input.companyId, input.frontierId)
    );
    this.instance.upsertFrontier({
      ...reconciled,
      lastErrorSummary: undefined,
    });
    this.persistState();
    const latestSnapshot = this.getFrontierSnapshot({
      companyId: input.companyId,
      frontierId: input.frontierId,
    });
    return {
      frontier: latestSnapshot.frontier,
      shard: latestSnapshot.shards.find((entry) => entry.shardId === updatedShard.shardId) || updatedShard,
      coverage: latestSnapshot.coverage,
      analytics: latestSnapshot.analytics,
    };
  }

  skipFrontierShard(input: {
    companyId: string;
    frontierId: string;
    shardId?: string;
  }): FrontierRecoveryResult {
    const snapshot = this.getFrontierSnapshot(input);
    const shard =
      (input.shardId
        ? snapshot.shards.find((entry) => entry.shardId === input.shardId)
        : snapshot.shards.find((entry) => entry.status === "failed") ||
          snapshot.shards.find((entry) => entry.status === "pending")) || null;
    if (!shard) {
      throw new Error("No frontier shard is ready to skip");
    }
    if (shard.status !== "failed" && shard.status !== "pending") {
      throw new Error("Only failed or pending frontier shards can be skipped");
    }

    const skipped = this.recordFrontierShardOutcome({
      companyId: input.companyId,
      frontierId: input.frontierId,
      shardId: shard.shardId,
      status: "skipped",
      summary:
        shard.status === "failed"
          ? "Founder skipped this frontier shard after a failed attempt."
          : "Founder skipped this frontier shard before dispatch.",
      lastTaskId: shard.lastTaskId,
      workerSessionId: shard.workerSessionId,
    });
    return {
      frontier: skipped.frontier,
      shard: skipped.shard,
      coverage: skipped.coverage,
      analytics: buildFrontierAnalytics(
        skipped.frontier,
        this.instance.listFrontierShards(input.companyId, input.frontierId),
        skipped.coverage
      ),
    };
  }

  triageFrontierShard(input: {
    companyId: string;
    frontierId: string;
    shardId: string;
    reviewDecision: FrontierReviewDecision;
    reviewNote?: string;
  }): FrontierTriageResult {
    const snapshot = this.getFrontierSnapshot(input);
    const shard = snapshot.shards.find((entry) => entry.shardId === input.shardId) || null;
    if (!shard) {
      throw new Error("Unknown company frontier shard");
    }
    if (!frontierShardReviewable(shard)) {
      throw new Error("Only failed or review-gated merged frontier shards can be triaged");
    }
    const reviewNote = String(input.reviewNote || "").trim() || undefined;

    const updatedShard = this.instance.upsertFrontierShard({
      ...shard,
      reviewDecision: input.reviewDecision,
      reviewNote,
      reviewedAt: nowIso(),
    });
    this.recordOperationalMemory(input.companyId, {
      domain: "workflow",
      companyId: input.companyId,
      workspaceId: updatedShard.workspaceId,
      taskId: updatedShard.lastTaskId,
      workflowId: input.frontierId,
      relationshipId: updatedShard.shardId,
      title:
        input.reviewDecision === "manual_follow_up"
          ? `Frontier follow-up required: ${updatedShard.label}`
          : `Frontier cleared to continue: ${updatedShard.label}`,
      body:
        input.reviewDecision === "manual_follow_up"
          ? `Founder marked frontier shard "${updatedShard.label}" as needing manual follow-up before broader trust in this result. ${reviewNote || "No follow-up note was recorded."}`
          : `Founder marked frontier shard "${updatedShard.label}" as safe to continue after review. ${reviewNote || "No founder note was recorded."}`,
      tags: [
        "frontier",
        "review",
        input.reviewDecision === "manual_follow_up" ? "manual_follow_up" : "safe_to_continue",
        updatedShard.coverageKey ? `coverage:${updatedShard.coverageKey}` : `shard:${updatedShard.shardId}`,
      ],
      glyphs: [],
      confidence: 0.96,
    });
    this.pruneRetentionForCompany(input.companyId);
    this.persistState();
    const latestSnapshot = this.getFrontierSnapshot({
      companyId: input.companyId,
      frontierId: input.frontierId,
    });
    return {
      frontier: latestSnapshot.frontier,
      shard: latestSnapshot.shards.find((entry) => entry.shardId === updatedShard.shardId) || updatedShard,
      coverage: latestSnapshot.coverage,
      analytics: latestSnapshot.analytics,
    };
  }

  pauseFrontierObjective(input: {
    companyId: string;
    frontierId: string;
  }): FrontierSnapshot {
    const frontier = this.instance.getFrontier(input.frontierId);
    if (!frontier || frontier.companyId !== input.companyId) {
      throw new Error("Unknown company frontier");
    }
    if (frontier.status === "completed" || frontier.status === "failed") {
      throw new Error("Only active frontier work can be paused");
    }
    if (frontier.status !== "paused") {
      this.instance.upsertFrontier({
        ...frontier,
        status: "paused",
      });
      this.persistState();
    }
    return this.getFrontierSnapshot(input);
  }

  resumeFrontierObjective(input: {
    companyId: string;
    frontierId: string;
  }): FrontierSnapshot {
    const frontier = this.instance.getFrontier(input.frontierId);
    if (!frontier || frontier.companyId !== input.companyId) {
      throw new Error("Unknown company frontier");
    }
    if (frontier.status !== "paused") {
      throw new Error("Only paused frontier work can be resumed");
    }
    const shards = this.instance.listFrontierShards(input.companyId, input.frontierId);
    this.instance.upsertFrontier({
      ...frontier,
      status: shards.length ? "running" : "planning",
    });
    this.persistState();
    return this.getFrontierSnapshot(input);
  }

  async dispatchNextFrontierExecution(input: {
    companyId: string;
    frontierId: string;
    channelId?: string;
    automatic?: boolean;
  }): Promise<FrontierDispatchResult> {
    const snapshot = this.getFrontierSnapshot(input);
    if (snapshot.frontier.status === "paused") {
      throw new Error("This frontier is paused and must be resumed before it can dispatch more shard work");
    }
    if (frontierReviewGateShard(snapshot.shards)) {
      throw new Error("A frontier shard still needs founder review before ChipOS can continue bounded shard work");
    }
    const shard = snapshot.nextShard;
    if (!shard) {
      throw new Error("No pending frontier shard is ready for execution");
    }
    if (snapshot.shards.some((entry) => entry.status === "completed")) {
      throw new Error("A completed frontier shard is waiting to be merged");
    }
    if (snapshot.shards.some((entry) => entry.status === "dispatched")) {
      throw new Error("An active frontier shard is already running for this frontier");
    }

    const owner = this.instance.getOwnerProfile(input.companyId);
    const companyPolicy = this.policies.getOrCreate({
      companyId: input.companyId,
      name: input.companyId,
    });
    const { channel, project } = this.resolveChatSessionContext({
      companyId: input.companyId,
      workspaceId: snapshot.frontier.workspaceId,
      channelId: input.channelId,
    });
    if (!channel || !project) {
      throw new Error("A bound channel and active project are required before frontier execution can start");
    }

    const task = await this.handleTask({
      company: {
        companyId: input.companyId,
        name: input.companyId,
        primaryJurisdiction: companyPolicy.primaryJurisdiction,
      },
      workspace: {
        workspaceId: snapshot.frontier.workspaceId,
        companyId: input.companyId,
        name: snapshot.frontier.workspaceId,
      },
      actor: {
        actorId: owner?.ownerId || "owner_frontier",
        workspaceId: snapshot.frontier.workspaceId,
        name: owner?.displayName || owner?.email || "Owner",
        role: "owner",
        isOwner: true,
      },
      channelId: channel.channelId,
      projectId: project.projectId,
      input: {
        text: buildFrontierDispatchPrompt({
          frontier: snapshot.frontier,
          shard,
          coverage: snapshot.coverage,
        }),
        requestedAppId: "general",
        dataClassification: "public",
      },
      metadata: {
        source: "frontier_dispatch",
        frontierId: snapshot.frontier.frontierId,
        frontierKind: snapshot.frontier.kind,
        frontierAutomaticDispatch: Boolean(input.automatic),
        shardId: shard.shardId,
        shardLabel: shard.label,
        coverageKey: shard.coverageKey || null,
      },
    });

    let updatedShard: FrontierShard;
    if (task.status === "completed") {
      updatedShard = this.recordFrontierShardOutcome({
        companyId: input.companyId,
        frontierId: snapshot.frontier.frontierId,
        shardId: shard.shardId,
        status: "completed",
        summary: task.result?.summary,
        lastTaskId: task.taskId,
        workerSessionId: task.workerSessionId,
      }).shard;
    } else if (task.status === "awaiting_approval" || task.status === "planned" || task.status === "executing") {
      updatedShard = this.instance.upsertFrontierShard({
        ...shard,
        status: "dispatched",
        lastTaskId: task.taskId,
        workerSessionId: task.workerSessionId,
        resultSummary: task.result?.summary || shard.resultSummary,
        startedAt: shard.startedAt || nowIso(),
      });
      const reconciled = reconcileFrontierObjective(
        snapshot.frontier,
        this.instance.listFrontierShards(input.companyId, snapshot.frontier.frontierId)
      );
      this.instance.upsertFrontier(reconciled);
      this.persistState();
    } else {
      updatedShard = this.recordFrontierShardOutcome({
        companyId: input.companyId,
        frontierId: snapshot.frontier.frontierId,
        shardId: shard.shardId,
        status: "failed",
        summary: task.result?.summary || `Frontier shard ${shard.label} failed.`,
        lastTaskId: task.taskId,
        workerSessionId: task.workerSessionId,
      }).shard;
    }

    const latestSnapshot = this.getFrontierSnapshot({
      companyId: input.companyId,
      frontierId: snapshot.frontier.frontierId,
    });
    return {
      frontier: latestSnapshot.frontier,
      shard: latestSnapshot.shards.find((entry) => entry.shardId === updatedShard.shardId) || updatedShard,
      task,
      coverage: latestSnapshot.coverage,
    };
  }

  async runAutomaticFrontierCycle(limit?: number): Promise<AutomaticFrontierCycleResult> {
    const boundedLimit = limit && limit > 0 ? limit : 1;
    const entries: AutomaticFrontierCycleEntry[] = [];
    let dispatchedCount = 0;
    let mergedCount = 0;
    let failedCount = 0;
    const frontiers = this.instance.listFrontiers().filter(
      (entry) => entry.status !== "paused" && entry.status !== "completed" && entry.status !== "failed"
    );

    for (const frontier of frontiers) {
      if (dispatchedCount + mergedCount >= boundedLimit) break;
      try {
        const snapshot = this.getFrontierSnapshot({
          companyId: frontier.companyId,
          frontierId: frontier.frontierId,
        });
        const completedShard = snapshot.shards.find((entry) => entry.status === "completed") || null;
        if (completedShard) {
          const merged = this.mergeCompletedFrontierShard({
            companyId: frontier.companyId,
            frontierId: frontier.frontierId,
            shardId: completedShard.shardId,
          });
          mergedCount += 1;
          entries.push({
            companyId: frontier.companyId,
            frontierId: frontier.frontierId,
            shardId: merged.shard.shardId,
            status: "merged",
            taskId: merged.task.taskId,
            taskStatus: merged.task.status,
          });
          this.audit.append({
            companyId: frontier.companyId,
            category: "runtime",
            action: "frontier_auto_merged",
            outcome: "success",
            targetType: "frontier_shard",
            targetId: merged.shard.shardId,
            details: {
              frontierId: frontier.frontierId,
              taskId: merged.task.taskId,
            },
          });
          continue;
        }
        const reviewGate = frontierReviewGateShard(snapshot.shards);
        if (reviewGate) {
          entries.push({
            companyId: frontier.companyId,
            frontierId: frontier.frontierId,
            shardId: reviewGate.shardId,
            status: "skipped",
            reason: "A frontier shard still needs founder review before more bounded shard work can continue.",
          });
          continue;
        }
        if (!snapshot.nextShard) {
          entries.push({
            companyId: frontier.companyId,
            frontierId: frontier.frontierId,
            status: "skipped",
            reason: "No pending frontier shards were ready.",
          });
          continue;
        }
        const dispatched = await this.dispatchNextFrontierExecution({
          companyId: frontier.companyId,
          frontierId: frontier.frontierId,
          automatic: true,
        });
        dispatchedCount += 1;
        entries.push({
          companyId: frontier.companyId,
          frontierId: frontier.frontierId,
          shardId: dispatched.shard.shardId,
          status: "dispatched",
          taskId: dispatched.task.taskId,
          taskStatus: dispatched.task.status,
        });
        this.audit.append({
          companyId: frontier.companyId,
          category: "runtime",
          action: "frontier_auto_dispatched",
          outcome: "success",
          targetType: "frontier_shard",
          targetId: dispatched.shard.shardId,
          details: {
            frontierId: frontier.frontierId,
            taskId: dispatched.task.taskId,
            taskStatus: dispatched.task.status,
          },
        });
      } catch (error) {
        failedCount += 1;
        entries.push({
          companyId: frontier.companyId,
          frontierId: frontier.frontierId,
          status: "failed",
          errorSummary: error instanceof Error ? error.message : "Automatic frontier dispatch failed.",
        });
      }
    }

    if (entries.length) {
      this.persistState();
    }

    return {
      scannedFrontiers: frontiers.length,
      dispatchedCount,
      mergedCount,
      failedCount,
      entries,
    };
  }

  private ensureSetupPlan(input: {
    companyId: string;
    workspaceId: string;
    preferredLanguage: OwnerProfile["preferredLanguage"];
  }): SetupPlan {
    const existing = this.instance.getSetupPlan(input.companyId, input.workspaceId);
    if (existing) return existing;

    const plan = this.instance.createSetupPlan({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      phase: "background_expansion",
      status: "running",
      founderCanChat: true,
      percentComplete: 0,
      estimatedMinutesRemaining: 0,
      startedAt: nowIso(),
    });

    for (const template of buildDefaultSetupStepTemplates(input.preferredLanguage)) {
      this.instance.createSetupStep({
        setupPlanId: plan.setupPlanId,
        companyId: input.companyId,
        workspaceId: input.workspaceId,
        kind: template.kind,
        stage: template.stage,
        title: template.title,
        detail: template.detail,
        status: "pending",
        order: template.order,
        weight: template.weight,
        estimatedMinutes: template.estimatedMinutes,
        retryCount: 0,
      });
    }

    return plan;
  }

  getSetupProgress(input: {
    companyId: string;
    workspaceId: string;
    roots?: string[];
    maxDepth?: number;
  }): SetupProgressSnapshot {
    const owner = this.instance.getOwnerProfile(input.companyId);
    const preferredLanguage = owner?.preferredLanguage || "en";
    let plan = this.ensureSetupPlan({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      preferredLanguage,
    });
    const primaryEngine = this.instance.getPrimaryEngineConnection(input.companyId);
    const engines = this.instance.listEngineConnections(input.companyId);
    const projects = this.instance.listProjectRoots(input.companyId, input.workspaceId);
    const channels = this.instance.listChannels(input.companyId, input.workspaceId);
    const preferredChannelPreference = this.instance.getWorkspaceChannelPreference(input.companyId, input.workspaceId);
    const preferredChannel = preferredChannelPreference
      ? this.instance.getChannel(preferredChannelPreference.lastActiveChannelId)
      : null;
    const activeChannel =
      (preferredChannel &&
      preferredChannel.companyId === input.companyId &&
      preferredChannel.workspaceId === input.workspaceId
        ? preferredChannel
        : null) ||
      channels.find((channel) => channel.kind === "general") ||
      channels[0] ||
      null;
    const boundActiveProject =
      activeChannel?.boundProjectId ? this.instance.getProjectRoot(activeChannel.boundProjectId) : null;
    const activeProject =
      boundActiveProject || projects[0] || null;
    const setupEnvironment = detectSetupEnvironment({
      env: process.env,
      engines,
      officialSkillPackages: this.registry.listOfficialSkillPackages(),
    });
    const primaryEngineProbe = buildPrimaryEngineProbeArtifact({
      language: preferredLanguage,
      primaryEngine,
    });

    let changed = false;
    const rawSteps = this.instance
      .listSetupSteps(input.companyId, input.workspaceId, plan.setupPlanId)
      .map((step) => {
        let next = reconcileSetupStepTaskState(step, step.lastTaskId ? this.getTask(step.lastTaskId) : null);
        if (step.kind === "confirm_primary_engine_health") {
          const existingProbe = next.artifacts?.primaryEngineProbe;
          const probeChanged =
            !existingProbe ||
            existingProbe.verificationStatus !== primaryEngineProbe.verificationStatus ||
            existingProbe.connectionStatus !== primaryEngineProbe.connectionStatus ||
            existingProbe.summary !== primaryEngineProbe.summary ||
            existingProbe.detail !== primaryEngineProbe.detail ||
            existingProbe.ownerAction !== primaryEngineProbe.ownerAction ||
            existingProbe.failureReason !== primaryEngineProbe.failureReason ||
            existingProbe.lastCheckedAt !== primaryEngineProbe.lastCheckedAt ||
            existingProbe.lastFailureAt !== primaryEngineProbe.lastFailureAt ||
            existingProbe.accountLabel !== primaryEngineProbe.accountLabel;
          if (probeChanged) {
            next = {
              ...next,
              artifacts: {
                ...(next.artifacts || {}),
                primaryEngineProbe,
              },
            };
          }
        }

        if (step.kind === "confirm_core_service_health" && step.status !== "completed") {
          next = applySetupStepStatus(next, "completed");
        } else if (step.kind === "confirm_owner_session_flow" && owner && step.status !== "completed") {
          next = applySetupStepStatus(next, "completed");
        } else if (step.kind === "confirm_primary_engine_health" && step.status !== "completed") {
          if (primaryEngine?.status === "connected") {
            next = applySetupStepStatus(next, "completed");
          } else if (primaryEngine?.status === "installing" && step.status !== "running") {
            next = applySetupStepStatus(next, "running");
          } else if (
            (primaryEngine?.status === "disconnected" || primaryEngine?.status === "degraded") &&
            (primaryEngine.failureReason || step.errorSummary)
          ) {
            const errorSummary =
              primaryEngine.failureReason ||
              step.errorSummary ||
              "Primary engine verification failed.";
            const failed = applySetupStepStatus(next, "failed", {
              errorSummary,
            });
            next =
              failed === next && next.lastTaskSummary === errorSummary
                ? next
                : {
                    ...failed,
                    lastTaskSummary: errorSummary,
                  };
          } else if (step.status === "failed" || step.status === "running") {
            next =
              next.status === "pending" && !next.errorSummary && !next.lastTaskSummary
                ? next
                : {
                    ...applySetupStepStatus(next, "pending"),
                    lastTaskSummary: undefined,
                  };
          }
        } else if (step.kind === "install_git_if_missing" && step.status !== "completed" && setupEnvironment.gitAvailable) {
          next = applySetupStepStatus(next, "completed");
        } else if (
          step.kind === "install_local_runtime" &&
          step.status !== "completed" &&
          setupEnvironment.localRuntimeAvailable
        ) {
          next = applySetupStepStatus(next, "completed");
        } else if (
          step.kind === "install_local_small_model" &&
          step.status !== "completed" &&
          setupEnvironment.localSmallModelReady
        ) {
          next = applySetupStepStatus(next, "completed");
        } else if (
          step.kind === "install_local_strong_model" &&
          step.status !== "completed" &&
          setupEnvironment.localStrongModelReady
        ) {
          next = applySetupStepStatus(next, "completed");
        }

        if (next !== step) {
          changed = true;
          return this.instance.upsertSetupStep(next);
        }
        return next;
      });

    const steps = annotateSetupSteps({
      steps: rawSteps,
      owner,
      primaryEngine,
      setupEnvironment,
      language: owner?.preferredLanguage || "en",
      autoRetryLimit: this.automaticSetupRetryLimit,
    });

    const totalWeight = steps.reduce((sum, step) => sum + step.weight, 0) || 1;
    const completedWeight = steps.reduce(
      (sum, step) => sum + (isSetupStepFinished(step.status) ? step.weight : 0),
      0
    );
    const failedStep = steps.find((step) => step.status === "failed") || null;
    const currentStep =
      failedStep ||
      steps.find((step) => step.status === "running") ||
      steps.find((step) => step.status === "pending") ||
      null;
    const percentComplete = Math.max(0, Math.min(100, Math.round((completedWeight / totalWeight) * 100)));
    const estimatedMinutesRemaining = steps.reduce(
      (sum, step) => sum + (isSetupStepFinished(step.status) ? 0 : step.estimatedMinutes),
      0
    );
    const derivedStatus = failedStep ? "failed" : currentStep ? "running" : "completed";
    const status = plan.status === "paused" && derivedStatus === "running" ? "paused" : derivedStatus;
    const lastErrorSummary = failedStep?.errorSummary;
    const completedAt = status === "completed" ? plan.completedAt || nowIso() : undefined;
    const failedAt = status === "failed" ? plan.failedAt || nowIso() : undefined;
    const recovery = this.instance.getRecoveryState(input.companyId);
    const installReadiness = deriveInstallReadiness({
      language: preferredLanguage,
      owner,
      recovery,
      channel: activeChannel,
      project: boundActiveProject,
      primaryEngine,
      setupStatus: status,
      setupEnvironment,
    });

    if (
      plan.status !== status ||
      plan.percentComplete !== percentComplete ||
      plan.estimatedMinutesRemaining !== estimatedMinutesRemaining ||
      plan.currentStepId !== currentStep?.setupStepId ||
      plan.currentStepTitle !== currentStep?.title ||
      plan.founderCanChat !== installReadiness.canChat ||
      plan.completedAt !== completedAt ||
      plan.failedAt !== failedAt ||
      plan.lastErrorSummary !== lastErrorSummary
    ) {
      plan = this.instance.upsertSetupPlan({
        ...plan,
        status,
        founderCanChat: installReadiness.canChat,
        percentComplete,
        estimatedMinutesRemaining,
        currentStepId: currentStep?.setupStepId,
        currentStepTitle: currentStep?.title,
        completedAt,
        failedAt,
        lastErrorSummary,
      });
      changed = true;
    }

    if (changed) this.persistState();

    const nextExecution = selectNextSetupExecution({
      steps,
      language: preferredLanguage,
      project: activeProject,
    });
    const stageSummary = summarizeSetupStages(steps, currentStep);

    return {
      plan,
      currentStep,
      steps,
      nextExecution,
      founderCanChat: installReadiness.canChat,
      installReadiness,
      stageSummary,
      glyphState: buildSetupGlyphState({
        plan,
        currentStep,
        steps,
        nextExecution,
        founderCanChat: installReadiness.canChat,
        stageSummary,
      }),
    };
  }

  updateSetupStep(input: {
    companyId: string;
    workspaceId: string;
    setupStepId: string;
    status: SetupStepStatus;
    errorSummary?: string;
  }): SetupProgressSnapshot {
    const snapshot = this.getSetupProgress({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
    });
    const step = this.instance.getSetupStep(input.setupStepId);
    if (
      !step ||
      step.companyId !== input.companyId ||
      step.workspaceId !== input.workspaceId ||
      step.setupPlanId !== snapshot.plan.setupPlanId
    ) {
      throw new Error("Unknown workspace setup step");
    }

    const updated = this.instance.upsertSetupStep(
      applySetupStepStatus(step, input.status, {
        errorSummary: input.errorSummary,
        incrementRetry: input.status === "running" && step.status === "failed",
      })
    );
    if (updated !== step) {
      this.persistState();
    }
    return this.getSetupProgress({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
    });
  }

  resumeSetup(input: {
    companyId: string;
    workspaceId: string;
  }): SetupProgressSnapshot {
    const snapshot = this.getSetupProgress(input);
    const failedSteps = snapshot.steps.filter((step) => step.status === "failed");
    const resumedSteps: SetupStep[] = [];
    let changed = false;

    for (const step of failedSteps) {
      this.instance.upsertSetupStep(
        applySetupStepStatus(step, "pending", {
          incrementRetry: true,
        })
      );
      resumedSteps.push(this.instance.getSetupStep(step.setupStepId) || step);
      changed = true;
    }

    if (snapshot.plan.status !== "running" || snapshot.plan.lastErrorSummary || snapshot.plan.failedAt) {
      this.instance.upsertSetupPlan({
        ...snapshot.plan,
        status: snapshot.plan.status === "completed" ? "completed" : "running",
        failedAt: undefined,
        lastErrorSummary: undefined,
      });
      changed = true;
    }

    if (changed) {
      this.recordOperationalMemory(input.companyId, {
        domain: "workflow",
        companyId: input.companyId,
        workspaceId: input.workspaceId,
        workflowId: `setup:${input.workspaceId}`,
        relationshipId: resumedSteps[0]?.setupStepId || failedSteps[0]?.setupStepId,
        taskId: resumedSteps[0]?.lastTaskId || failedSteps[0]?.lastTaskId,
        title: "Background setup resumed",
        body:
          failedSteps.length > 0
            ? `ChipOS reset ${failedSteps.length} failed setup step${failedSteps.length === 1 ? "" : "s"} and resumed background setup for this workspace.`
            : "ChipOS resumed background setup for this workspace.",
        tags: setupOperationalMemoryTags("resumed", resumedSteps[0] || snapshot.currentStep),
        glyphs: setupOperationalMemoryGlyphs("resumed", resumedSteps[0] || snapshot.currentStep),
        confidence: 0.92,
      });
      this.persistState();
    }

    return this.getSetupProgress(input);
  }

  pauseSetup(input: {
    companyId: string;
    workspaceId: string;
  }): SetupProgressSnapshot {
    const snapshot = this.getSetupProgress(input);
    if (snapshot.plan.status !== "running") {
      return snapshot;
    }
    this.instance.upsertSetupPlan({
      ...snapshot.plan,
      status: "paused",
    });
    this.recordOperationalMemory(input.companyId, {
      domain: "workflow",
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      workflowId: `setup:${input.workspaceId}`,
      relationshipId: snapshot.currentStep?.setupStepId,
      taskId: snapshot.currentStep?.lastTaskId,
      title: "Background setup paused",
      body: snapshot.currentStep
        ? `ChipOS paused background setup while "${snapshot.currentStep.title}" was the active step.`
        : "ChipOS paused background setup for this workspace.",
      tags: setupOperationalMemoryTags("paused", snapshot.currentStep),
      glyphs: setupOperationalMemoryGlyphs("paused", snapshot.currentStep),
      confidence: 0.92,
    });
    this.persistState();
    return this.getSetupProgress(input);
  }

  private autoRetrySetupStep(input: {
    companyId: string;
    workspaceId: string;
    step: SetupStep;
    plan: SetupPlan;
  }): SetupProgressSnapshot {
    this.instance.upsertSetupStep(
      applySetupStepStatus(input.step, "pending", {
        incrementRetry: true,
      })
    );
    this.instance.upsertSetupPlan({
      ...input.plan,
      status: "running",
      failedAt: undefined,
      lastErrorSummary: undefined,
    });
    this.persistState();
    return this.getSetupProgress({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
    });
  }

  private executeBuiltInSetupStep(input: {
    companyId: string;
    workspaceId: string;
    language: OwnerProfile["preferredLanguage"];
    execution: SetupExecutionPlan;
    project: ProjectRoot | null;
  }): { status: "completed" | "pending"; summary: string; output: string; artifacts?: SetupStepArtifacts } {
    const setupEnvironment = detectSetupEnvironment({
      env: process.env,
      engines: this.instance.listEngineConnections(input.companyId),
      officialSkillPackages: this.registry.listOfficialSkillPackages(),
    });
    const primaryEngine = this.instance.getPrimaryEngineConnection(input.companyId);
    const installerFlavor = primaryEngine?.installerFlavor || "codex";
    const syncLocalEngine = (
      kind: "local_small" | "local_strong",
      status: "connected" | "disconnected",
      accountLabel: string | undefined,
      failureReason?: string
    ) => {
      const previous =
        this.instance
          .listEngineConnections(input.companyId)
          .filter((entry) => entry.kind === kind)
          .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))[0] || null;
      if (!previous && status !== "connected") {
        return null;
      }
      return this.upsertEngineConnection({
        engineId: previous?.engineId,
        companyId: input.companyId,
        installerFlavor: previous?.installerFlavor || installerFlavor,
        kind,
        authMode: previous?.authMode || "account_login",
        status,
        accountLabel: accountLabel || previous?.accountLabel,
        lastCheckedAt: nowIso(),
        lastFailureAt: status === "connected" ? undefined : nowIso(),
        failureReason: status === "connected" ? undefined : failureReason,
      });
    };

    if (input.execution.kind === "scan_safe_project_roots") {
      const discovery = this.discoverProjectCandidateSnapshot({
        companyId: input.companyId,
        workspaceId: input.workspaceId,
        limit: 5,
      });
      const topLabels = discovery.candidates.slice(0, 3).map((candidate) => candidate.label || candidate.rootPath);
      if (input.language === "de") {
        return discovery.candidates.length
          ? {
              status: "completed",
              summary: `Sichere Projektpfade gescannt. ${discovery.candidates.length} neue Projektkandidaten gefunden.`,
              output: `Gefundene Kandidaten: ${topLabels.join(", ")}${discovery.hasMore ? ", und weitere." : "."}`,
              artifacts: {
                discoveredProjects: discovery.candidates,
              },
            }
          : {
              status: "completed",
              summary: "Sichere Projektpfade gescannt. Keine neuen Projektkandidaten gefunden.",
              output: "ChipOS hat die sicheren Standardpfade geprueft und aktuell keine weiteren Server-Projekte entdeckt.",
              artifacts: {
                discoveredProjects: [],
              },
            };
      }
      if (input.language === "vi") {
        return discovery.candidates.length
          ? {
              status: "completed",
              summary: `Da quet cac vung project an toan. Tim thay ${discovery.candidates.length} project moi.`,
              output: `Project tim thay: ${topLabels.join(", ")}${discovery.hasMore ? ", va con nua." : "."}`,
              artifacts: {
                discoveredProjects: discovery.candidates,
              },
            }
          : {
              status: "completed",
              summary: "Da quet cac vung project an toan. Chua tim thay project moi.",
              output: "ChipOS da kiem tra cac duong dan an toan mac dinh va hien chua co them project server nao.",
              artifacts: {
                discoveredProjects: [],
              },
            };
      }
      return discovery.candidates.length
        ? {
            status: "completed",
            summary: `Scanned the safe project roots and found ${discovery.candidates.length} new project candidate${discovery.candidates.length === 1 ? "" : "s"}.`,
            output: `Discovered candidates: ${topLabels.join(", ")}${discovery.hasMore ? ", and more." : "."}`,
            artifacts: {
              discoveredProjects: discovery.candidates,
            },
          }
        : {
            status: "completed",
            summary: "Scanned the safe project roots and found no new project candidates.",
            output: "ChipOS checked the default safe server paths and did not find any additional adoptable projects yet.",
            artifacts: {
              discoveredProjects: [],
            },
          };
    }

    if (input.execution.kind === "prepare_starter_skills") {
      const packages = this.registry.listOfficialSkillPackages().slice(0, 5);
      const titles = packages.slice(0, 3).map((entry) => entry.title);
      const artifacts = {
        starterSkills: packages.map((entry) => ({
          packageId: entry.packageId,
          title: entry.title,
          summary: entry.summary,
        })),
      };
      if (input.language === "de") {
        return packages.length
          ? {
              status: "completed",
              summary: `Offizielle Starter-Skills geprueft. ${packages.length} Skill-Pakete koennen spaeter vorbereitet werden.`,
              output: `Naechste Skill-Pakete fuer ${input.project?.label || "diesen Workspace"}: ${titles.join(", ")}${packages.length > titles.length ? ", und weitere." : "."}`,
              artifacts,
            }
          : {
              status: "completed",
              summary: "Offizielle Starter-Skills geprueft. Aktuell sind keine Skill-Pakete verfuegbar.",
              output: "ChipOS hat den offiziellen Skill-Katalog geprueft und derzeit keine Starter-Skills gefunden.",
              artifacts,
            };
      }
      if (input.language === "vi") {
        return packages.length
          ? {
              status: "completed",
              summary: `Da kiem tra starter skills chinh thuc. Co ${packages.length} goi skill co the chuan bi tiep.`,
              output: `Cac skill tiep theo cho ${input.project?.label || "workspace nay"}: ${titles.join(", ")}${packages.length > titles.length ? ", va con nua." : "."}`,
              artifacts,
            }
          : {
              status: "completed",
              summary: "Da kiem tra starter skills chinh thuc. Hien chua co goi skill nao.",
              output: "ChipOS da kiem tra skill catalog chinh thuc va hien chua thay starter skill phu hop.",
              artifacts,
            };
      }
      return packages.length
        ? {
            status: "completed",
            summary: `Reviewed the official starter skills. ${packages.length} package${packages.length === 1 ? " is" : "s are"} ready for later founder approval.`,
            output: `Recommended starter skills for ${input.project?.label || "this workspace"}: ${titles.join(", ")}${packages.length > titles.length ? ", and more." : "."}`,
            artifacts,
          }
        : {
            status: "completed",
            summary: "Reviewed the official starter skills. No starter skill packages are available right now.",
            output: "ChipOS checked the official skill catalog and did not find any starter packages to prepare yet.",
            artifacts,
          };
    }

    if (input.execution.kind === "install_local_runtime") {
      const runtimeProbe = probeLocalRuntimeBringup(process.env);
      const artifacts: SetupStepArtifacts = {
        localRuntimeProbe: runtimeProbe,
      };
      if (runtimeProbe.runtimeReachable) {
        return {
          status: "completed",
          summary: runtimeProbe.detail,
          output: runtimeProbe.installedModels.length
            ? `Local runtime verified with installed models: ${runtimeProbe.installedModels.join(", ")}.`
            : "Local runtime verified. No local models are installed yet.",
          artifacts,
        };
      }
      syncLocalEngine("local_small", "disconnected", runtimeProbe.configuredSmallModel, runtimeProbe.detail);
      syncLocalEngine("local_strong", "disconnected", runtimeProbe.configuredStrongModel, runtimeProbe.detail);
      return {
        status: "pending",
        summary: runtimeProbe.detail,
        output: "ChipOS verified the local runtime path safely and did not auto-install or auto-start it.",
        artifacts,
      };
    }

    if (input.execution.kind === "install_local_small_model" || input.execution.kind === "install_local_strong_model") {
      const kind = input.execution.kind === "install_local_strong_model" ? "local_strong" : "local_small";
      const label = kind === "local_strong" ? "local strong" : "local fast";
      const modelProbe = probeLocalModelBringup({
        env: process.env,
        kind,
      });
      const artifacts: SetupStepArtifacts = {
        localModelProbe: modelProbe,
      };
      if (modelProbe.installed && modelProbe.runtimeReachable) {
        syncLocalEngine(kind, "connected", modelProbe.configuredModel);
        return {
          status: "completed",
          summary: modelProbe.detail,
          output: `Verified the ${label} model path: ${modelProbe.configuredModel || "configured model"}.`,
          artifacts,
        };
      }
      syncLocalEngine(kind, "disconnected", modelProbe.configuredModel, modelProbe.detail);
      return {
        status: "pending",
        summary: modelProbe.detail,
        output: "ChipOS verified the local model path safely and did not auto-download any model weights.",
        artifacts,
      };
    }

    if (input.execution.kind === "run_environment_health_checks") {
      const statuses = [
        setupEnvironment.gitAvailable ? "Git ready" : "Git missing",
        "local runtime " + setupEnvironment.localRuntimeStatus,
        "local fast " + setupEnvironment.localSmallModelStatus,
        "local strong " + setupEnvironment.localStrongModelStatus,
      ];
      const artifacts = {
        healthChecks: {
          gitAvailable: setupEnvironment.gitAvailable,
          localRuntimeAvailable: setupEnvironment.localRuntimeAvailable,
          localSmallModelReady: setupEnvironment.localSmallModelReady,
          localStrongModelReady: setupEnvironment.localStrongModelReady,
          localRuntimeStatus: setupEnvironment.localRuntimeStatus,
          localSmallModelStatus: setupEnvironment.localSmallModelStatus,
          localStrongModelStatus: setupEnvironment.localStrongModelStatus,
          nodeVersion: process.version,
          platform: process.platform,
          arch: process.arch,
        },
      };
      if (input.language === "de") {
        return {
          status: "completed",
          summary: "Basis-Checks fuer die Server-Umgebung wurden ausgefuehrt.",
          output: `Status: ${statuses.join(", ")}. Node ${process.version} auf ${process.platform}/${process.arch}.`,
          artifacts,
        };
      }
      if (input.language === "vi") {
        return {
          status: "completed",
          summary: "Da chay cac health check co ban cho moi truong server.",
          output: `Trang thai: ${statuses.join(", ")}. Node ${process.version} tren ${process.platform}/${process.arch}.`,
          artifacts,
        };
      }
      return {
        status: "completed",
        summary: "Ran the basic server environment health checks.",
        output: `Status: ${statuses.join(", ")}. Node ${process.version} on ${process.platform}/${process.arch}.`,
        artifacts,
      };
    }

    return {
      status: "completed",
      summary: `Completed the built-in setup step "${input.execution.title}".`,
      output: input.execution.detail,
    };
  }

  async dispatchNextSetupExecution(input: {
    companyId: string;
    workspaceId: string;
    channelId?: string;
    automatic?: boolean;
  }): Promise<SetupDispatchResult> {
    const snapshot = this.getSetupProgress(input);
    const execution = snapshot.nextExecution;
    if (!execution) {
      throw new Error("No actionable setup step is ready for execution");
    }

    const step = this.instance.getSetupStep(execution.setupStepId);
    if (!step || step.companyId !== input.companyId || step.workspaceId !== input.workspaceId) {
      throw new Error("Unknown workspace setup step");
    }

    const owner = this.instance.getOwnerProfile(input.companyId);
    const setupPolicy = this.policies.getOrCreate({
      companyId: input.companyId,
      name: input.companyId,
    });
    const { channel, project } = this.resolveChatSessionContext({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      channelId: input.channelId,
    });

    this.instance.upsertSetupStep({
      ...applySetupStepStatus(step, "running"),
      lastTaskId: undefined,
      lastTaskStatus: undefined,
      lastTaskSummary: undefined,
    });
    this.persistState();

    try {
      if (execution.executionMode === "builtin") {
        const result = this.executeBuiltInSetupStep({
          companyId: input.companyId,
          workspaceId: input.workspaceId,
          language: owner?.preferredLanguage || "en",
          execution,
          project,
        });
        const latestStep = this.instance.getSetupStep(step.setupStepId) || step;
        this.instance.upsertSetupStep({
          ...applySetupStepStatus(latestStep, result.status === "completed" ? "completed" : "pending"),
          lastTaskId: undefined,
          lastTaskStatus: undefined,
          lastTaskSummary: result.summary,
          artifacts: result.artifacts,
        });
        this.recordOperationalMemory(input.companyId, {
          domain: "workflow",
          companyId: input.companyId,
          workspaceId: input.workspaceId,
          workflowId: `setup:${input.workspaceId}`,
          relationshipId: latestStep.setupStepId,
          title:
            result.status === "completed"
              ? `Setup step completed: ${latestStep.title}`
              : `Setup step checked: ${latestStep.title}`,
          body: result.summary,
          tags: setupOperationalMemoryTags(result.status === "completed" ? "completed" : "checked", latestStep),
          glyphs: setupOperationalMemoryGlyphs(result.status === "completed" ? "completed" : "paused", latestStep),
          confidence: 0.88,
        });
        this.persistState();
        return {
          execution,
          task: null,
          snapshot: this.getSetupProgress(input),
        };
      }

      const task = await this.handleTask({
        company: {
          companyId: input.companyId,
          name: input.companyId,
          primaryJurisdiction: setupPolicy.primaryJurisdiction,
        },
        workspace: {
          workspaceId: input.workspaceId,
          companyId: input.companyId,
          name: input.workspaceId,
        },
        actor: {
          actorId: owner?.ownerId || "owner_setup",
          workspaceId: input.workspaceId,
          name: owner?.displayName || owner?.email || "Owner",
          role: "owner",
          isOwner: true,
        },
        channelId: channel?.channelId,
        projectId: project?.projectId,
        input: {
          text: execution.prompt,
          requestedAppId: execution.requestedAppId,
          requestedSkillId: execution.requestedSkillId,
          dataClassification: "confidential",
        },
        metadata: {
          source: "setup_dispatch",
          setupStepId: step.setupStepId,
          setupStepKind: step.kind,
          setupAutomaticDispatch: Boolean(input.automatic),
        },
      });

      const latestStep = this.instance.getSetupStep(step.setupStepId) || step;
      let updatedStep: SetupStep;
      if (task.status === "completed") {
        updatedStep = {
          ...applySetupStepStatus(latestStep, "completed"),
          lastTaskId: task.taskId,
          lastTaskStatus: task.status,
          lastTaskSummary: task.result?.summary,
        };
      } else if (task.status === "awaiting_approval") {
        updatedStep = {
          ...applySetupStepStatus(latestStep, "pending"),
          lastTaskId: task.taskId,
          lastTaskStatus: task.status,
          lastTaskSummary: task.result?.summary || "This setup task is waiting for explicit review in chat.",
        };
      } else {
        updatedStep = {
          ...applySetupStepStatus(latestStep, "failed", {
            errorSummary: task.result?.summary || `Setup step ${step.title} failed.`,
          }),
          lastTaskId: task.taskId,
          lastTaskStatus: task.status,
          lastTaskSummary: task.result?.summary,
        };
      }
      this.instance.upsertSetupStep(updatedStep);
      this.recordOperationalMemory(input.companyId, {
        domain: "workflow",
        companyId: input.companyId,
        workspaceId: input.workspaceId,
        workflowId: `setup:${input.workspaceId}`,
        relationshipId: updatedStep.setupStepId,
        taskId: task.taskId,
        title:
          task.status === "completed"
            ? `Setup step completed: ${updatedStep.title}`
            : task.status === "awaiting_approval"
              ? `Setup review required: ${updatedStep.title}`
              : `Setup step failed: ${updatedStep.title}`,
        body:
          updatedStep.lastTaskSummary ||
          (task.status === "awaiting_approval"
            ? "This setup task is waiting for explicit founder approval."
            : `Setup step ${updatedStep.title} changed state.`),
        tags: setupOperationalMemoryTags(
          task.status === "completed" ? "completed" : task.status === "awaiting_approval" ? "awaiting_approval" : "failed",
          updatedStep
        ),
        glyphs: setupOperationalMemoryGlyphs(
          task.status === "completed" ? "completed" : task.status === "awaiting_approval" ? "awaiting_approval" : "failed",
          updatedStep
        ),
        confidence: 0.88,
      });
      this.persistState();

      return {
        execution,
        task,
        snapshot: this.getSetupProgress(input),
      };
    } catch (error) {
      const latestStep = this.instance.getSetupStep(step.setupStepId) || step;
      this.instance.upsertSetupStep({
        ...applySetupStepStatus(latestStep, "failed", {
          errorSummary: error instanceof Error ? error.message : "Setup dispatch failed.",
        }),
        lastTaskSummary: error instanceof Error ? error.message : "Setup dispatch failed.",
      });
      this.recordOperationalMemory(input.companyId, {
        domain: "workflow",
        companyId: input.companyId,
        workspaceId: input.workspaceId,
        workflowId: `setup:${input.workspaceId}`,
        relationshipId: latestStep.setupStepId,
        title: `Setup step failed: ${latestStep.title}`,
        body: error instanceof Error ? error.message : "Setup dispatch failed.",
        tags: setupOperationalMemoryTags("failed", latestStep),
        glyphs: setupOperationalMemoryGlyphs("failed", latestStep),
        confidence: 0.86,
      });
      this.persistState();
      throw error;
    }
  }

  async runAutomaticSetupCycle(limit?: number): Promise<AutomaticSetupCycleResult> {
    const boundedLimit = Math.min(Math.max(limit || 1, 1), 50);
    const plans = this.instance
      .listSetupPlans()
      .filter((plan) => plan.status === "running" || plan.status === "failed")
      .sort((left, right) => left.updatedAt.localeCompare(right.updatedAt));

    const entries: AutomaticSetupCycleEntry[] = [];
    let dispatchedCount = 0;
    let failedCount = 0;

    for (const plan of plans) {
      if (dispatchedCount >= boundedLimit) break;

      let snapshot = this.getSetupProgress({
        companyId: plan.companyId,
        workspaceId: plan.workspaceId,
      });

      if (
        snapshot.plan.status === "failed" &&
        snapshot.currentStep &&
        canAutoRetrySetupStep({
          step: snapshot.currentStep,
          maxRetries: this.automaticSetupRetryLimit,
        })
      ) {
        snapshot = this.autoRetrySetupStep({
          companyId: plan.companyId,
          workspaceId: plan.workspaceId,
          step: snapshot.currentStep,
          plan: snapshot.plan,
        });
        entries.push({
          companyId: plan.companyId,
          workspaceId: plan.workspaceId,
          setupPlanId: snapshot.plan.setupPlanId,
          status: "retried",
          setupStepId: snapshot.currentStep?.setupStepId,
          reason: "ChipOS automatically retried a transient setup failure.",
        });
        this.recordAuditEvent({
          companyId: plan.companyId,
          category: "tenant",
          action: "setup_auto_retried",
          outcome: "success",
          targetType: "setup_step",
          targetId: snapshot.currentStep?.setupStepId,
          details: {
            workspaceId: plan.workspaceId,
            setupPlanId: snapshot.plan.setupPlanId,
            retryCount: snapshot.currentStep?.retryCount,
          },
        });
      }

      if (snapshot.plan.status !== "running") {
        entries.push({
          companyId: plan.companyId,
          workspaceId: plan.workspaceId,
          setupPlanId: snapshot.plan.setupPlanId,
          status: "skipped",
          reason: `Background setup is ${snapshot.plan.status}.`,
        });
        continue;
      }

      if (!snapshot.nextExecution) {
        entries.push({
          companyId: plan.companyId,
          workspaceId: plan.workspaceId,
          setupPlanId: snapshot.plan.setupPlanId,
          status: "skipped",
          reason:
            snapshot.currentStep?.status === "running"
              ? `Waiting for "${snapshot.currentStep.title}" to finish first.`
              : "No safe actionable setup step is ready.",
        });
        continue;
      }

      try {
        const dispatched = await this.dispatchNextSetupExecution({
          companyId: plan.companyId,
          workspaceId: plan.workspaceId,
          automatic: true,
        });
        dispatchedCount += 1;
        entries.push({
          companyId: plan.companyId,
          workspaceId: plan.workspaceId,
          setupPlanId: dispatched.snapshot.plan.setupPlanId,
          status: "dispatched",
          setupStepId: dispatched.execution.setupStepId,
          taskId: dispatched.task?.taskId,
          taskStatus: dispatched.task?.status,
        });
        this.recordAuditEvent({
          companyId: plan.companyId,
          category: "tenant",
          action: "setup_auto_dispatched",
          outcome: "success",
          targetType: "setup_step",
          targetId: dispatched.execution.setupStepId,
          details: {
            workspaceId: plan.workspaceId,
            setupPlanId: dispatched.snapshot.plan.setupPlanId,
            taskId: dispatched.task?.taskId || null,
            taskStatus: dispatched.task?.status || "completed",
            executionMode: dispatched.execution.executionMode,
          },
        });
      } catch (error) {
        failedCount += 1;
        const errorSummary = error instanceof Error ? error.message : "Automatic setup dispatch failed.";
        entries.push({
          companyId: plan.companyId,
          workspaceId: plan.workspaceId,
          setupPlanId: snapshot.plan.setupPlanId,
          status: "failed",
          setupStepId: snapshot.nextExecution.setupStepId,
          errorSummary,
        });
        this.recordAuditEvent({
          companyId: plan.companyId,
          category: "tenant",
          action: "setup_auto_dispatched",
          outcome: "failure",
          targetType: "setup_step",
          targetId: snapshot.nextExecution.setupStepId,
          details: {
            workspaceId: plan.workspaceId,
            setupPlanId: snapshot.plan.setupPlanId,
            errorSummary,
          },
        });
      }
    }

    return {
      scannedPlans: plans.length,
      dispatchedCount,
      failedCount,
      entries,
    };
  }

  listChannelMessages(input: {
    companyId: string;
    workspaceId?: string;
    channelId?: string;
    projectId?: string;
    workerSessionId?: string;
    taskId?: string;
    limit?: number;
  }) {
    return this.instance.listChannelMessages(input);
  }

  listWorkerSessions(companyId: string, channelId?: string) {
    return this.instance.listWorkerSessions(companyId, channelId);
  }

  pageChannelMessages(input: {
    companyId: string;
    workspaceId?: string;
    channelId: string;
    projectId?: string;
    workerSessionId?: string;
    limit?: number;
    beforeMessageId?: string;
  }): ChannelMessagePage {
    if (input.beforeMessageId) {
      const cursor = this.instance.getChannelMessage(input.beforeMessageId);
      if (
        !cursor ||
        cursor.companyId !== input.companyId ||
        cursor.channelId !== input.channelId ||
        (input.workspaceId && cursor.workspaceId !== input.workspaceId) ||
        (input.projectId && cursor.projectId !== input.projectId) ||
        (input.workerSessionId && cursor.workerSessionId !== input.workerSessionId)
      ) {
        throw new Error("Unknown channel message cursor");
      }
    }
    return this.instance.pageChannelMessages(input);
  }

  pageWorkerSessions(input: {
    companyId: string;
    channelId: string;
    limit?: number;
    beforeWorkerSessionId?: string;
  }): WorkerSessionPage {
    if (input.beforeWorkerSessionId) {
      const cursor = this.instance.getWorkerSession(input.beforeWorkerSessionId);
      if (!cursor || cursor.companyId !== input.companyId || cursor.channelId !== input.channelId) {
        throw new Error("Unknown worker session cursor");
      }
    }
    return this.instance.pageWorkerSessions(input);
  }

  activateProject(input: {
    companyId: string;
    workspaceId: string;
    projectId: string;
    channelName?: string;
  }): { project: ProjectRoot; channel: Channel } {
    const project = this.instance.getProjectRoot(input.projectId);
    if (!project || project.companyId !== input.companyId || project.workspaceId !== input.workspaceId) {
      throw new Error("Unknown company project");
    }
    const existingGeneral =
      this.instance
        .listChannels(input.companyId, input.workspaceId)
        .find((channel) => channel.kind === "general") || null;
    const channel = existingGeneral
      ? this.instance.upsertChannel({
          ...existingGeneral,
          name: input.channelName || existingGeneral.name,
          boundProjectId: project.projectId,
          parentChannelId: undefined,
        })
      : this.instance.createChannel({
          companyId: input.companyId,
          workspaceId: input.workspaceId,
          kind: "general",
          name: input.channelName || "General",
          boundProjectId: project.projectId,
          parentChannelId: undefined,
        });
    this.instance.upsertWorkspaceChannelPreference({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      lastActiveChannelId: channel.channelId,
    });
    const owner = this.instance.getOwnerProfile(input.companyId);
    this.ensureSetupPlan({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      preferredLanguage: owner?.preferredLanguage || "en",
    });
    this.persistState();
    return { project, channel };
  }

  adoptDiscoveredProject(input: {
    companyId: string;
    workspaceId: string;
    rootPath: string;
    label?: string;
    channelName?: string;
  }): { project: ProjectRoot; channel: Channel } {
    const normalizedRootPath = path.resolve(input.rootPath);
    const existing =
      this.instance
        .listProjectRoots(input.companyId, input.workspaceId)
        .find((project) => path.resolve(project.rootPath) === normalizedRootPath) || null;
    if (existing) {
      return this.activateProject({
        companyId: input.companyId,
        workspaceId: input.workspaceId,
        projectId: existing.projectId,
        channelName: input.channelName,
      });
    }

    const candidate =
      this.discoverProjectCandidates({
        companyId: input.companyId,
        workspaceId: input.workspaceId,
      }).find((entry) => path.resolve(entry.rootPath) === normalizedRootPath) || null;
    if (!candidate) {
      throw new Error("Discovered project candidate not found");
    }

    const project = this.createProjectRoot({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      label: input.label || candidate.label,
      rootPath: candidate.rootPath,
      source: candidate.source,
      programmingLanguage: candidate.programmingLanguage,
      framework: candidate.framework,
      gitInitialized: candidate.gitInitialized,
    });
    const activated = this.activateProject({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      projectId: project.projectId,
      channelName: input.channelName,
    });
    this.persistState();
    return activated;
  }

  getOnboardingSnapshot(input: {
    companyId: string;
    workspaceId: string;
    roots?: string[];
    limit?: number;
    discoveryLimit?: number;
    maxDepth?: number;
  }): OnboardingSnapshot {
    const owner = this.instance.getOwnerProfile(input.companyId);
    const preferredLanguage = owner?.preferredLanguage || "en";
    const setupSnapshot = this.getSetupProgress({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      roots: input.roots,
      maxDepth: input.maxDepth,
    });
    const setup = summarizeSetup(setupSnapshot);
    const setupArtifacts = summarizeSetupArtifacts(setupSnapshot);
    const skillInstallations = this.instance.listSkillInstallations(input.companyId);
    const importedSkillReview = summarizeImportedSkillReviews(skillInstallations);
    const outstandingStarterSkills = filterOutstandingStarterSkills(
      setupArtifacts.starterSkills,
      skillInstallations
    );
    const failedStarterSkills = listFailedStarterSkills(
      setupArtifacts.starterSkills,
      skillInstallations
    );
    const failedStarterSkillCount = countFailedStarterSkillInstalls(
      setupArtifacts.starterSkills,
      skillInstallations
    );
    const primaryEngine = this.instance.getPrimaryEngineConnection(input.companyId);
    const engines = this.instance.listEngineConnections(input.companyId);
    const companyPolicy = this.getCompanyPolicy(input.companyId);
    const operatingMode = effectiveOperatingMode(primaryEngine);
    const recovery = this.instance.getRecoveryState(input.companyId);
    const projects = this.instance.listProjectRoots(input.companyId, input.workspaceId);
    const channels = this.instance.listChannels(input.companyId, input.workspaceId);
    const preferredChannelPreference = this.instance.getWorkspaceChannelPreference(input.companyId, input.workspaceId);
    const preferredChannel = preferredChannelPreference
      ? this.instance.getChannel(preferredChannelPreference.lastActiveChannelId)
      : null;
    const activeChannel =
      (preferredChannel &&
      preferredChannel.companyId === input.companyId &&
      preferredChannel.workspaceId === input.workspaceId
        ? preferredChannel
        : null) ||
      channels.find((channel) => channel.kind === "general") ||
      channels[0] ||
      null;
    const boundActiveProject =
      activeChannel?.boundProjectId ? this.instance.getProjectRoot(activeChannel.boundProjectId) : null;
    const discoveryLimit = Math.min(
      Math.max(input.discoveryLimit || input.limit || positiveIntegerFromEnv("CHIPOS_PROJECT_DISCOVERY_LIMIT") || 20, 1),
      100
    );
    const installReadiness = setup?.installReadiness || deriveInstallReadiness({
      language: preferredLanguage,
      owner,
      recovery,
      channel: activeChannel,
      project: boundActiveProject,
      primaryEngine,
      setupStatus: setup?.status || "running",
      setupEnvironment: detectSetupEnvironment({
        env: process.env,
        engines,
        officialSkillPackages: this.registry.listOfficialSkillPackages(),
      }),
    });
    const existingProjectPaths = new Set(projects.map((project) => path.resolve(project.rootPath)));
    const artifactDiscoveredProjects = setupArtifacts.discoveredProjects.filter(
      (candidate) => !existingProjectPaths.has(path.resolve(candidate.rootPath))
    );
    const discovery = artifactDiscoveredProjects.length
      ? {
          candidates: artifactDiscoveredProjects.slice(0, discoveryLimit),
          hasMore: artifactDiscoveredProjects.length > discoveryLimit,
        }
      : this.discoverProjectCandidateSnapshot({
          companyId: input.companyId,
          workspaceId: input.workspaceId,
          roots: input.roots,
          limit: discoveryLimit,
          maxDepth: input.maxDepth,
        });
    const discoveredProjects = discovery.candidates;
    const frontierSnapshots = this.instance
      .listFrontiers(input.companyId, input.workspaceId)
      .map((frontier) =>
        this.getFrontierSnapshot({
          companyId: input.companyId,
          frontierId: frontier.frontierId,
        })
      );
    const retryFrontierTarget =
      frontierSnapshots
        .map((snapshot) => {
          const failedShard = snapshot.shards.find((entry) => entry.status === "failed");
          if (failedShard) {
            return {
              frontierId: snapshot.frontier.frontierId,
              shardId: failedShard.shardId,
            };
          }
          return null;
        })
        .find(Boolean) || null;
    const pausedFrontier =
      frontierSnapshots.find((snapshot) => snapshot.frontier.status === "paused") || null;
    const reviewFrontierTarget =
      frontierSnapshots
        .map((snapshot) => {
          const reviewShard = snapshot.shards.find((entry) => frontierShardNeedsFounderReview(entry));
          if (reviewShard) {
            return {
              frontierId: snapshot.frontier.frontierId,
              frontierTitle: snapshot.frontier.title,
              shardId: reviewShard.shardId,
              shardLabel: reviewShard.label,
              reviewNote: reviewShard.reviewNote,
              taskId: reviewShard.lastTaskId,
            };
          }
          return null;
        })
        .find(Boolean) || null;
    const runnableFrontier =
      frontierSnapshots.find(
        (snapshot) =>
          snapshot.frontier.status !== "paused" &&
          snapshot.frontier.status !== "completed" &&
          snapshot.frontier.status !== "failed" &&
          !frontierReviewGateShard(snapshot.shards) &&
          Boolean(snapshot.nextShard) &&
          snapshot.analytics.activeShards === 0 &&
          snapshot.analytics.readyToMergeShards === 0
      ) || null;

    return {
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      preferredLanguage,
      owner,
      primaryEngine,
      engines,
      executionBias: companyPolicy.executionBias,
      operatingMode,
      recovery,
      installReadiness,
      projects,
      channels,
      activeChannel,
      discoveredProjects,
      hasMoreDiscoveredProjects: discovery.hasMore,
      setup,
      message: buildOnboardingMessage({
        language: preferredLanguage,
        operatingMode,
        primaryEngine,
        engines,
        executionBias: companyPolicy.executionBias,
        healthChecks: setupArtifacts.healthChecks,
        projectCount: projects.length,
        channelCount: channels.length,
        discoveredCount: discoveredProjects.length,
        recovery,
        setup,
      }),
      nextActions: buildOnboardingNextActions({
        language: preferredLanguage,
        primaryEngine,
        engines,
        executionBias: companyPolicy.executionBias,
        projects,
        channels,
        discoveredProjects,
        recovery,
        setup,
        healthChecks: setupArtifacts.healthChecks,
        starterSkillCount: outstandingStarterSkills.length,
        failedStarterSkillCount,
        failedStarterSkillPackageId: failedStarterSkills[0]?.packageId,
        failedStarterSkillTitle: failedStarterSkills[0]?.title,
        retryFrontierId: retryFrontierTarget?.frontierId,
        retryFrontierShardId: retryFrontierTarget?.shardId,
        pausedFrontierId: pausedFrontier?.frontier.frontierId,
        reviewFrontierId: reviewFrontierTarget?.frontierId,
        reviewFrontierTitle: reviewFrontierTarget?.frontierTitle,
        reviewFrontierShardId: reviewFrontierTarget?.shardId,
        reviewFrontierShardLabel: reviewFrontierTarget?.shardLabel,
        reviewFrontierTaskId: reviewFrontierTarget?.taskId,
        reviewFrontierNote: reviewFrontierTarget?.reviewNote,
        runnableFrontierId: runnableFrontier?.frontier.frontierId,
        pendingImportedSkillReviewCount: importedSkillReview.pendingCount,
        blockedImportedSkillReviewCount: importedSkillReview.blockedCount,
        reviewImportedSkillInstallationId: importedSkillReview.reviewInstallationId,
      }),
    };
  }

  private resolveChatSessionContext(input: {
    companyId: string;
    workspaceId: string;
    channelId?: string;
    roots?: string[];
    discoveryLimit?: number;
    maxDepth?: number;
  }): {
    onboarding: OnboardingSnapshot;
    channel: Channel | null;
    project: ProjectRoot | null;
    workerSession: WorkerSession | null;
  } {
    const onboarding = this.getOnboardingSnapshot({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      roots: input.roots,
      discoveryLimit: input.discoveryLimit,
      maxDepth: input.maxDepth,
    });
    const requestedChannel = input.channelId ? this.instance.getChannel(input.channelId) : null;

    if (input.channelId && !requestedChannel) {
      throw new Error("Unknown company channel");
    }

    const channel = requestedChannel || onboarding.activeChannel;
    if (channel && channel.companyId !== input.companyId) {
      throw new Error("channelId does not belong to the request company");
    }
    if (channel && channel.workspaceId !== input.workspaceId) {
      throw new Error("channelId does not belong to the request workspace");
    }

    const project =
      (channel?.boundProjectId ? this.instance.getProjectRoot(channel.boundProjectId) : null) ||
      (onboarding.projects.length === 1 ? onboarding.projects[0] || null : null);
    const workerSession = channel ? this.instance.getActiveWorkerSession(input.companyId, channel.channelId) : null;

    return {
      onboarding,
      channel,
      project,
      workerSession,
    };
  }

  getChatSessionGuidance(input: {
    companyId: string;
    workspaceId: string;
    channelId?: string;
    roots?: string[];
    discoveryLimit?: number;
    maxDepth?: number;
  }): ChatSessionGuidance {
    const { onboarding, channel, project } = this.resolveChatSessionContext(input);
    const setupSnapshot = this.getSetupProgress({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      roots: input.roots,
      maxDepth: input.maxDepth,
    });
    const setupArtifacts = summarizeSetupArtifacts(setupSnapshot);
    const skillInstallations = this.instance.listSkillInstallations(input.companyId);
    const importedSkillReview = summarizeImportedSkillReviews(skillInstallations);
    const outstandingStarterSkills = filterOutstandingStarterSkills(
      setupArtifacts.starterSkills,
      skillInstallations
    );
    const failedStarterSkillCount = countFailedStarterSkillInstalls(
      setupArtifacts.starterSkills,
      skillInstallations
    );

    return {
      companyId: onboarding.companyId,
      workspaceId: onboarding.workspaceId,
      preferredLanguage: onboarding.preferredLanguage,
      setup: onboarding.setup,
      message: onboarding.message,
      nextActions: onboarding.nextActions,
      warnings: buildChatSessionWarnings({
        language: onboarding.preferredLanguage,
        operatingMode: onboarding.operatingMode,
        primaryEngine: onboarding.primaryEngine,
        engines: onboarding.engines,
        executionBias: onboarding.executionBias,
        recovery: onboarding.recovery,
        channel,
        project,
        setup: onboarding.setup,
        healthChecks: setupArtifacts.healthChecks,
        failedStarterSkillCount,
        pendingImportedSkillReviewCount: importedSkillReview.pendingCount,
        blockedImportedSkillReviewCount: importedSkillReview.blockedCount,
      }),
      suggestedPrompts: buildChatSessionPrompts({
        language: onboarding.preferredLanguage,
        channel,
        project,
        discoveredProjects: onboarding.discoveredProjects,
        operatingMode: onboarding.operatingMode,
        engines: onboarding.engines,
        executionBias: onboarding.executionBias,
        recovery: onboarding.recovery,
        setup: onboarding.setup,
        healthChecks: setupArtifacts.healthChecks,
        starterSkillCount: outstandingStarterSkills.length,
        failedStarterSkillCount,
      }),
      discoveredProjects: onboarding.discoveredProjects,
      hasMoreDiscoveredProjects: onboarding.hasMoreDiscoveredProjects,
    };
  }

  getChatSessionBootstrap(input: {
    companyId: string;
    workspaceId: string;
    channelId?: string;
    roots?: string[];
    limit?: number;
    discoveryLimit?: number;
    maxDepth?: number;
    taskLimit?: number;
    includeHistory?: boolean;
  }): ChatSessionBootstrap {
    const { onboarding, channel, project, workerSession } = this.resolveChatSessionContext(input);
    const includeHistory = input.includeHistory !== false;
    const messagePage =
      includeHistory && channel
        ? this.pageChannelMessages({
            companyId: onboarding.companyId,
            workspaceId: onboarding.workspaceId,
            channelId: channel.channelId,
            projectId: project?.projectId,
            limit: input.limit || 6,
          })
        : { messages: [], hasMore: false };
    const taskPage =
      includeHistory && channel && project
        ? this.pageTasks({
            companyId: onboarding.companyId,
            workspaceId: onboarding.workspaceId,
            channelId: channel.channelId,
            projectId: project.projectId,
            limit: input.taskLimit || 6,
          })
        : { tasks: [], hasMore: false };

    return {
      companyId: onboarding.companyId,
      workspaceId: onboarding.workspaceId,
      preferredLanguage: onboarding.preferredLanguage,
      owner: onboarding.owner,
      primaryEngine: onboarding.primaryEngine,
      engines: this.instance.listEngineConnections(onboarding.companyId),
      operatingMode: onboarding.operatingMode,
      recovery: onboarding.recovery,
      installReadiness: onboarding.installReadiness,
      channel,
      project,
      workerSession,
      messages: messagePage.messages,
      hasOlderMessages: messagePage.hasMore,
      recentTasks: taskPage.tasks,
      hasOlderTasks: taskPage.hasMore,
      ready: Boolean(onboarding.installReadiness.handoffReady && onboarding.installReadiness.canChat),
    };
  }

  private buildWorkerSessionHandoff(input: {
    companyId: string;
    workspaceId: string;
    channel: Channel;
    project: ProjectRoot;
    previousSession?: WorkerSession | null;
  }): string {
    const recentMessages = this.instance.listChannelMessages({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      channelId: input.channel.channelId,
      projectId: input.project.projectId,
      limit: 6,
    });
    const recentTasks = this.listTasks({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      channelId: input.channel.channelId,
      projectId: input.project.projectId,
      limit: 3,
    });
    const messageSummary = recentMessages.length
      ? recentMessages
          .map((entry) => `${entry.role}: ${entry.body}`)
          .join("\n")
      : "No prior visible channel messages.";
    const taskSummary = recentTasks.length
      ? recentTasks
          .map((entry) => `${entry.status}: ${entry.request.input.text}`)
          .join("\n")
      : "No prior task records.";
    return [
      `Channel: ${input.channel.name}`,
      `Project: ${input.project.label} (${input.project.rootPath})`,
      input.previousSession
        ? `Previous worker session: ${input.previousSession.workerSessionId} (${input.previousSession.backendSessionId})`
        : "Previous worker session: none",
      "Recent visible messages:",
      messageSummary,
      "Recent task records:",
      taskSummary,
    ].join("\n");
  }

  private countWorkerSessionMessages(input: {
    companyId: string;
    workspaceId: string;
    workerSessionId: string;
  }): number {
    return this.instance.listChannelMessages({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      workerSessionId: input.workerSessionId,
      limit: this.workerSessionMessageLimit + 1,
    }).length;
  }

  private countWorkerSessionTasks(workerSessionId: string): number {
    let total = 0;
    for (const record of this.tasks.values()) {
      if (record.workerSessionId === workerSessionId) total += 1;
      if (total > this.workerSessionTaskLimit) break;
    }
    return total;
  }

  private estimateWorkerSessionContext(input: {
    companyId: string;
    workspaceId: string;
    workerSession: WorkerSession;
  }): { approxTokens: number; noiseTokens: number } {
    const messages = this.instance.listChannelMessages({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      workerSessionId: input.workerSession.workerSessionId,
      limit: 200,
    });
    let userTokens = 0;
    let nonUserTokens = estimateTextTokens(input.workerSession.handoffSummary);
    for (const entry of messages) {
      const tokens = estimateTextTokens(entry.body);
      if (entry.role === "user") {
        userTokens += tokens;
      } else {
        nonUserTokens += tokens;
      }
    }
    return {
      approxTokens: userTokens + nonUserTokens,
      noiseTokens: Math.max(0, nonUserTokens - userTokens),
    };
  }

  private ensureWorkerSession(input: {
    companyId: string;
    workspaceId: string;
    channel: Channel;
    project: ProjectRoot;
    primaryEngine: EngineConnection | null;
    operatingMode: OperatingMode;
    providerClass: PolicyDecision["providerClass"];
  }): WorkerSession {
    const backend = workerBackendForExecution(input.primaryEngine, input.operatingMode, input.providerClass);
    const active = this.instance.getActiveWorkerSession(input.companyId, input.channel.channelId);
    const expectedEngineId =
      input.operatingMode === "primary_engine" && input.providerClass !== "local"
        ? input.primaryEngine?.engineId
        : undefined;
    const activeMatches = active
      ? active.projectId === input.project.projectId &&
        active.backend === backend &&
        active.engineId === expectedEngineId
      : false;
    const activeContext =
      active && activeMatches
        ? this.estimateWorkerSessionContext({
            companyId: input.companyId,
            workspaceId: input.workspaceId,
            workerSession: active,
          })
        : null;
    if (
      active &&
      activeMatches &&
      this.countWorkerSessionMessages({
        companyId: input.companyId,
        workspaceId: input.workspaceId,
        workerSessionId: active.workerSessionId,
      }) < this.workerSessionMessageLimit &&
      this.countWorkerSessionTasks(active.workerSessionId) < this.workerSessionTaskLimit &&
      (activeContext?.approxTokens || 0) < this.workerSessionApproxTokenLimit &&
      (activeContext?.noiseTokens || 0) < this.workerSessionNoiseTokenLimit
    ) {
      return this.instance.upsertWorkerSession({
        ...active,
      });
    }

    let previousSession: WorkerSession | null = null;
    if (active) {
      previousSession = this.instance.upsertWorkerSession({
        ...active,
        status: "rotated",
        closedAt: nowIso(),
        closeReason:
          active.projectId !== input.project.projectId
            ? "project_changed"
            : active.engineId !== expectedEngineId
              ? "engine_changed"
              : "rotated",
      });
    }

    return this.instance.createWorkerSession({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      channelId: input.channel.channelId,
      projectId: input.project.projectId,
      backend,
      engineId: expectedEngineId,
      previousWorkerSessionId: previousSession?.workerSessionId,
      rolloverCount: previousSession ? previousSession.rolloverCount + 1 : 0,
      handoffSummary: this.buildWorkerSessionHandoff({
        ...input,
        previousSession,
      }),
    });
  }

  private appendChannelMessage(input: {
    companyId: string;
    workspaceId: string;
    channelId: string;
    projectId?: string;
    workerSessionId?: string;
    taskId?: string;
    role: ChannelMessage["role"];
    authorLabel?: string;
    body: string;
  }): ChannelMessage {
    return this.instance.createChannelMessage({
      companyId: input.companyId,
      workspaceId: input.workspaceId,
      channelId: input.channelId,
      projectId: input.projectId,
      workerSessionId: input.workerSessionId,
      taskId: input.taskId,
      role: input.role,
      authorLabel: input.authorLabel,
      body: input.body,
    });
  }

  private syncWorkerSessionBackendSession(
    workerSession: WorkerSession | null,
    backendSessionId: string | undefined
  ): WorkerSession | null {
    if (!workerSession || !backendSessionId || workerSession.backendSessionId === backendSessionId) {
      return workerSession;
    }
    return this.instance.upsertWorkerSession({
      ...workerSession,
      backendSessionId,
    });
  }

  upsertEngineConnection(input: {
    engineId?: string;
    companyId: string;
    installerFlavor: "codex" | "claude";
    kind: "codex" | "claude_code" | "local_small" | "local_strong";
    authMode: "account_login" | "api_key";
    status: "connected" | "degraded" | "disconnected" | "installing";
    accountLabel?: string;
    lastCheckedAt?: string;
    lastFailureAt?: string;
    failureReason?: string;
  }) {
    const previous = input.engineId
      ? this.instance
          .listEngineConnections(input.companyId)
          .find((entry) => entry.engineId === input.engineId) || null
      : null;
    const engine = this.instance.upsertEngineConnection(input);
    this.recordEngineOperationalMemory(input.companyId, previous, engine);
    if (engine.authMode !== "api_key") {
      this.engineAuth.deleteEngineSecret(engine.engineId);
    }
    this.persistState();
    return engine;
  }

  async verifyEngineConnection(input: {
    companyId: string;
    engineId?: string;
    installerFlavor: "codex" | "claude";
    authMode: "account_login" | "api_key";
    accountLabel?: string;
    apiKey?: string;
  }): Promise<{ engine: EngineConnection; verification: EngineVerificationResult }> {
    const previous = input.engineId
      ? this.instance
          .listEngineConnections(input.companyId)
          .find((entry) => entry.engineId === input.engineId) || null
      : null;
    try {
      const verification =
        input.authMode === "api_key"
          ? await (() => {
              if (!input.apiKey?.trim()) {
                throw new Error("An API key is required to verify the primary engine.");
              }
              return verifyPrimaryEngineCredential({
                installerFlavor: input.installerFlavor,
                apiKey: input.apiKey.trim(),
                companyId: input.companyId,
                accountLabel: input.accountLabel,
                fetchImpl: this.fetchImpl,
              });
            })()
          : await verifyAccountLoginEngineConnection({
              installerFlavor: input.installerFlavor,
              companyId: input.companyId,
              accountLabel: input.accountLabel,
              gatewayRunner: this.engineGatewayRunner,
            });
      const engine = this.instance.upsertEngineConnection({
        engineId: input.engineId,
        companyId: input.companyId,
        installerFlavor: input.installerFlavor,
        kind: input.installerFlavor === "claude" ? "claude_code" : "codex",
        authMode: input.authMode,
        status: "connected",
        accountLabel: verification.accountLabel || input.accountLabel,
        lastCheckedAt: verification.checkedAt,
        lastFailureAt: undefined,
        failureReason: undefined,
        });
      if (input.authMode === "api_key") {
        this.engineAuth.upsertEngineSecret({
          engineId: engine.engineId,
          companyId: input.companyId,
          authMode: "api_key",
          apiKey: input.apiKey!.trim(),
        });
      } else {
        this.engineAuth.deleteEngineSecret(engine.engineId);
      }
      this.recordEngineOperationalMemory(input.companyId, previous, engine);
      this.persistState();
      return { engine, verification };
    } catch (error) {
      const timestamp = nowIso();
      const engine = this.instance.upsertEngineConnection({
        engineId: input.engineId,
        companyId: input.companyId,
        installerFlavor: input.installerFlavor,
        kind: input.installerFlavor === "claude" ? "claude_code" : "codex",
        authMode: input.authMode,
        status: "disconnected",
        accountLabel: input.accountLabel,
        lastCheckedAt: timestamp,
        lastFailureAt: timestamp,
        failureReason: error instanceof Error ? error.message : "Engine verification failed",
      });
      this.recordEngineOperationalMemory(input.companyId, previous, engine);
      this.persistState();
      throw Object.assign(new Error(engine.failureReason || "Engine verification failed"), {
        engine,
      });
    }
  }

  listEngineConnections(companyId: string) {
    return this.instance.listEngineConnections(companyId);
  }

  getPrimaryEngineConnection(companyId: string) {
    return this.instance.getPrimaryEngineConnection(companyId);
  }

  async importOpenClawSkill(input: {
    companyId: string;
    reference: string;
    packageId?: string;
    title?: string;
    summary?: string;
  }): Promise<SkillInstallation> {
    const imported = await importOpenClawSkillPackage(
      {
        reference: input.reference,
        packageId: input.packageId,
        title: input.title,
        summary: input.summary,
      },
      this.fetchImpl || fetch
    );
    const installation = this.installSkillPackage({
      companyId: input.companyId,
      packageId: imported.packageId,
      source: "custom",
      title: imported.title,
      summary: `${imported.summary} Imported from OpenClaw. Execution still requires a dedicated ChipOS adapter review.`,
      status: "pending_approval",
      externalMetadata: imported.externalMetadata,
    });
    return installation;
  }

  private evaluateImportedSkillAdapter(installation: SkillInstallation): {
    adapterReviewStatus: "compatible" | "blocked";
    runtimeStatus: "compatible_metadata_only" | "adapter_required";
    adapterReviewSummary: string;
    mappedAppId?: string;
    mappedSkillId?: string;
    mappedLane?: LaneName;
    adapterReviewNotes?: string[];
  } {
    const metadata = installation.externalMetadata;
    if (!metadata || metadata.ecosystem !== "openclaw") {
      throw new Error("Only imported OpenClaw skills can be reviewed through the adapter path.");
    }

    const permissionAppMap = new Map<string, string>([
      ["browser:use", "browser"],
      ["mail:use", "mail"],
      ["contracts:use", "contracts"],
      ["code:use", "code"],
    ]);
    const requiredPermissions = Array.isArray(metadata.requiredPermissions) ? metadata.requiredPermissions : [];
    const unknownPermissions = requiredPermissions.filter((permission) => !permissionAppMap.has(permission));
    const mappedAppIds = [...new Set(requiredPermissions.map((permission) => permissionAppMap.get(permission)).filter(Boolean))] as string[];
    const adapterReviewNotes: string[] = [];

    if (unknownPermissions.length) {
      adapterReviewNotes.push(`Unknown permission requirements: ${unknownPermissions.join(", ")}.`);
    }
    if (mappedAppIds.length > 1) {
      adapterReviewNotes.push(`Multiple ChipOS app domains were requested: ${mappedAppIds.join(", ")}.`);
    }
    if (!metadata.entrypoint && !metadata.documentationPath) {
      adapterReviewNotes.push("No entrypoint or documentation path was provided in the imported metadata.");
    }

    if (adapterReviewNotes.length) {
      return {
        adapterReviewStatus: "blocked",
        runtimeStatus: "adapter_required",
        adapterReviewSummary: `ChipOS could not adapt this imported OpenClaw skill yet. ${adapterReviewNotes.join(" ")}`,
        adapterReviewNotes,
      };
    }

    const descriptor = [installation.title, installation.summary, installation.packageId].filter(Boolean).join(" ");
    const mappedApp =
      (mappedAppIds[0] && this.registry.getApp(mappedAppIds[0])) ||
      this.registry.resolveApp(descriptor || installation.packageId);
    const mappedSkill = this.registry.resolveSkill(mappedApp.appId, descriptor || installation.packageId);
    const summary = `ChipOS mapped this imported OpenClaw skill into the ${mappedApp.name} app on the ${mappedApp.defaultLane} lane.`;
    if (requiredPermissions.length) {
      adapterReviewNotes.push(`Mapped permissions: ${requiredPermissions.join(", ")}.`);
    }
    return {
      adapterReviewStatus: "compatible",
      runtimeStatus: "compatible_metadata_only",
      adapterReviewSummary: summary,
      mappedAppId: mappedApp.appId,
      mappedSkillId: mappedSkill.skillId,
      mappedLane: mappedApp.defaultLane,
      adapterReviewNotes,
    };
  }

  reviewImportedSkillAdapter(input: {
    companyId: string;
    installationId: string;
    promoteInstalled?: boolean;
  }): SkillInstallation {
    const existing = this.instance.getSkillInstallation(input.installationId);
    if (!existing || existing.companyId !== input.companyId) {
      throw new Error("Unknown company skill installation");
    }
    if (!existing.externalMetadata || existing.externalMetadata.ecosystem !== "openclaw") {
      throw new Error("This skill is not an imported OpenClaw installation.");
    }

    const reviewedAt = nowIso();
    const adapterReview = this.evaluateImportedSkillAdapter(existing);
    const compatible = adapterReview.adapterReviewStatus === "compatible";
    return this.updateSkillInstallation({
      companyId: input.companyId,
      installationId: existing.installationId,
      status: compatible && input.promoteInstalled !== false ? "installed" : compatible ? "pending_approval" : "failed",
      approvedAt:
        compatible && input.promoteInstalled !== false
          ? existing.approvedAt || reviewedAt
          : existing.approvedAt,
      installedAt: compatible && input.promoteInstalled !== false ? reviewedAt : undefined,
      failureReason: compatible ? null : adapterReview.adapterReviewSummary,
      externalMetadata: {
        ...existing.externalMetadata,
        runtimeStatus: adapterReview.runtimeStatus,
        adapterReviewStatus: adapterReview.adapterReviewStatus,
        adapterReviewSummary: adapterReview.adapterReviewSummary,
        mappedAppId: adapterReview.mappedAppId,
        mappedSkillId: adapterReview.mappedSkillId,
        mappedLane: adapterReview.mappedLane,
        adapterReviewNotes: adapterReview.adapterReviewNotes,
        reviewedAt,
      },
    });
  }

  installSkillPackage(input: {
    companyId: string;
    packageId: string;
    source: "official" | "custom";
    title?: string;
    summary?: string;
    status?: "pending_approval" | "installing" | "installed" | "failed" | "disabled";
    approvedAt?: string;
    installedAt?: string;
    failureReason?: string;
    externalMetadata?: SkillInstallation["externalMetadata"];
  }): SkillInstallation {
    const officialPackage = input.source === "official" ? this.registry.getOfficialSkillPackage(input.packageId) : null;
    if (input.source === "official" && !officialPackage) {
      throw new Error("Unknown official skill package");
    }
    const existingInstallations = this.instance
      .listSkillInstallations(input.companyId)
      .filter((entry) => entry.packageId === input.packageId && entry.source === input.source);
    const activeInstallation =
      existingInstallations.find((entry) =>
        entry.status === "pending_approval" || entry.status === "installing" || entry.status === "installed"
      ) || null;
    if (activeInstallation) {
      if (
        input.status &&
        input.status !== activeInstallation.status &&
        activeInstallation.status !== "installed"
      ) {
        return this.updateSkillInstallation({
          companyId: input.companyId,
          installationId: activeInstallation.installationId,
          status: input.status,
          approvedAt:
            input.status === "pending_approval"
              ? activeInstallation.approvedAt
              : activeInstallation.approvedAt || nowIso(),
          failureReason: input.failureReason,
        });
      }
      return activeInstallation;
    }
    const retryableInstallation =
      existingInstallations.find((entry) => entry.status === "failed" || entry.status === "disabled") || null;
    const effectiveStatus = input.status || "pending_approval";
    const capabilityTypes = officialPackage?.capabilityTypes || ["skill_package"];
    const trustZone = officialPackage?.trustZone || (input.source === "official" ? "official_package" : "custom_package");
    const runtime =
      officialPackage?.runtime ||
      (input.externalMetadata?.runtimeStatus ? "metadata_only" : "worker");
    const slot = officialPackage?.slot;
    const entrypoint = officialPackage?.entrypoint || input.externalMetadata?.entrypoint;
    const installation = this.instance.upsertSkillInstallation({
      installationId: retryableInstallation?.installationId,
      companyId: input.companyId,
      packageId: input.packageId,
      source: input.source,
      trustLevel: input.source === "official" ? "official" : "custom",
      trustZone,
      title: officialPackage?.title || input.title || input.packageId,
      summary: officialPackage?.summary || input.summary || input.packageId,
      capabilityTypes,
      runtime,
      slot,
      entrypoint,
      status: effectiveStatus,
      externalMetadata: input.externalMetadata,
      approvedAt:
        effectiveStatus === "pending_approval"
          ? input.approvedAt ?? retryableInstallation?.approvedAt
          : input.approvedAt || retryableInstallation?.approvedAt || nowIso(),
      installedAt: input.installedAt,
      lastFailureAt: input.failureReason ? nowIso() : undefined,
      failureReason: input.failureReason,
    });
    this.recordOperationalMemory(input.companyId, {
      domain: "skill",
      companyId: input.companyId,
      relationshipId: installation.installationId,
      title:
        effectiveStatus === "pending_approval"
          ? `Skill ready for approval: ${installation.title}`
          : effectiveStatus === "installing"
            ? `Skill installation started: ${installation.title}`
            : effectiveStatus === "installed"
              ? `Skill installed: ${installation.title}`
              : effectiveStatus === "failed"
                ? `Skill installation failed: ${installation.title}`
                : `Skill disabled: ${installation.title}`,
      body:
        installation.failureReason ||
        installation.summary ||
        `${installation.title} changed to ${effectiveStatus}.`,
      tags: [
        "skill",
        installation.source,
        effectiveStatus,
        ...(installation.externalMetadata ? [installation.externalMetadata.ecosystem] : []),
      ],
      glyphs: [],
      confidence: 0.84,
    });
    this.persistState();
    return installation;
  }

  updateSkillInstallation(input: {
    companyId: string;
    installationId: string;
    status: "pending_approval" | "installing" | "installed" | "failed" | "disabled";
    approvedAt?: string;
    installedAt?: string;
    failureReason?: string | null;
    externalMetadata?: SkillInstallation["externalMetadata"];
  }): SkillInstallation {
    const existing = this.instance.getSkillInstallation(input.installationId);
    if (!existing || existing.companyId !== input.companyId) {
      throw new Error("Unknown company skill installation");
    }
    const installation = this.instance.upsertSkillInstallation({
      ...existing,
      status: input.status,
      approvedAt: input.approvedAt ?? existing.approvedAt,
      installedAt:
        input.status === "installed"
          ? input.installedAt || existing.installedAt || nowIso()
          : input.installedAt ?? existing.installedAt,
      lastFailureAt: input.status === "failed" ? nowIso() : existing.lastFailureAt,
      failureReason: input.failureReason === undefined ? existing.failureReason : input.failureReason || undefined,
      externalMetadata: input.externalMetadata ?? existing.externalMetadata,
    });
    if (existing.status !== installation.status || existing.failureReason !== installation.failureReason) {
      this.recordOperationalMemory(input.companyId, {
        domain: "skill",
        companyId: input.companyId,
        relationshipId: installation.installationId,
        title:
          installation.status === "pending_approval"
            ? `Skill ready for approval: ${installation.title}`
            : installation.status === "installing"
              ? `Skill installation started: ${installation.title}`
              : installation.status === "installed"
                ? `Skill installed: ${installation.title}`
                : installation.status === "failed"
                  ? `Skill installation failed: ${installation.title}`
                  : `Skill disabled: ${installation.title}`,
        body:
          installation.failureReason ||
          installation.summary ||
          `${installation.title} changed to ${installation.status}.`,
        tags: [
          "skill",
          installation.source,
          installation.status,
          ...(installation.externalMetadata ? [installation.externalMetadata.ecosystem] : []),
        ],
        glyphs: [],
        confidence: 0.84,
      });
    }
    this.persistState();
    return installation;
  }

  listSkillInstallations(companyId: string) {
    return this.instance.listSkillInstallations(companyId);
  }

  getSkillInstallation(installationId: string) {
    return this.instance.getSkillInstallation(installationId);
  }

  runAutomaticSkillInstallCycle(limit?: number): AutomaticSkillInstallCycleResult {
    const boundedLimit = Math.min(Math.max(limit || 1, 1), 50);
    const queued = this.instance
      .listAllSkillInstallations()
      .filter((installation) => installation.status === "installing")
      .sort((left, right) => left.updatedAt.localeCompare(right.updatedAt));

    const entries: AutomaticSkillInstallCycleEntry[] = [];
    let completedCount = 0;
    let failedCount = 0;

    for (const installation of queued) {
      if (completedCount + failedCount >= boundedLimit) break;

      if (installation.source !== "official") {
        const failureReason =
          installation.externalMetadata?.ecosystem === "openclaw" &&
          installation.externalMetadata.runtimeStatus === "adapter_required"
            ? "Imported OpenClaw skills require a dedicated ChipOS adapter before installation can complete."
            : "Custom skill installation requires a dedicated installer path.";
        const failed = this.updateSkillInstallation({
          companyId: installation.companyId,
          installationId: installation.installationId,
          status: "failed",
          failureReason,
        });
        failedCount += 1;
        entries.push({
          companyId: failed.companyId,
          installationId: failed.installationId,
          packageId: failed.packageId,
          status: "failed",
          reason: failed.failureReason,
        });
        this.recordAuditEvent({
          companyId: failed.companyId,
          category: "tenant",
          action: "skill_installation_auto_processed",
          outcome: "failure",
          targetType: "skill_installation",
          targetId: failed.installationId,
          details: {
            packageId: failed.packageId,
            reason: failed.failureReason,
          },
        });
        continue;
      }

      const officialPackage = this.registry.getOfficialSkillPackage(installation.packageId);
      if (!officialPackage) {
        const failed = this.updateSkillInstallation({
          companyId: installation.companyId,
          installationId: installation.installationId,
          status: "failed",
          failureReason: "Unknown official skill package.",
        });
        failedCount += 1;
        entries.push({
          companyId: failed.companyId,
          installationId: failed.installationId,
          packageId: failed.packageId,
          status: "failed",
          reason: failed.failureReason,
        });
        this.recordAuditEvent({
          companyId: failed.companyId,
          category: "tenant",
          action: "skill_installation_auto_processed",
          outcome: "failure",
          targetType: "skill_installation",
          targetId: failed.installationId,
          details: {
            packageId: failed.packageId,
            reason: failed.failureReason,
          },
        });
        continue;
      }

      const installed = this.updateSkillInstallation({
        companyId: installation.companyId,
        installationId: installation.installationId,
        status: "installed",
        approvedAt: installation.approvedAt || nowIso(),
        installedAt: nowIso(),
      });
      completedCount += 1;
      entries.push({
        companyId: installed.companyId,
        installationId: installed.installationId,
        packageId: installed.packageId,
        status: "installed",
      });
      this.recordAuditEvent({
        companyId: installed.companyId,
        category: "tenant",
        action: "skill_installation_auto_processed",
        outcome: "success",
        targetType: "skill_installation",
        targetId: installed.installationId,
        details: {
          packageId: installed.packageId,
          title: officialPackage.title,
          status: installed.status,
        },
      });
    }

    return {
      scannedInstallations: queued.length,
      completedCount,
      failedCount,
      entries,
    };
  }

  createStagedRevision(input: {
    companyId: string;
    workspaceId: string;
    channelId?: string;
    projectId?: string;
    scope: "ui" | "application" | "system";
    summary: string;
    rootPath: string;
    sourceTaskId?: string;
    previousRevisionId?: string;
    status: "staged" | "validated" | "promoted" | "rejected" | "rolled_back";
  }) {
    const revision = this.instance.createStagedRevision(input);
    this.persistState();
    return revision;
  }

  listStagedRevisions(companyId: string, projectId?: string) {
    return this.instance.listStagedRevisions(companyId, projectId);
  }

  getStagedRevision(revisionId: string) {
    return this.instance.getStagedRevision(revisionId);
  }

  prepareStagedRevision(companyId: string, revisionId: string) {
    const revision = this.instance.getStagedRevision(revisionId);
    if (!revision || revision.companyId !== companyId) {
      throw new Error("Unknown company revision");
    }
    const project = revision.projectId ? this.instance.getProjectRoot(revision.projectId) : null;
    if (!project || project.companyId !== companyId) {
      throw new Error("Revision project is missing");
    }
    const safeProject =
      project.source === "server_existing"
        ? {
            ...project,
            rootPath: assertExistingProjectRootAllowed(project.rootPath),
          }
        : {
            ...project,
            rootPath: path.resolve(project.rootPath),
          };
    const prepared = this.revisions.prepare(safeProject, revision);
    const updated = this.instance.upsertStagedRevision({
      ...revision,
      rootPath: safeProject.rootPath,
      stagingRootPath: prepared.stagingRootPath,
      status: "staged",
    });
    this.persistState();
    return updated;
  }

  validateStagedRevision(companyId: string, revisionId: string) {
    const revision = this.instance.getStagedRevision(revisionId);
    if (!revision || revision.companyId !== companyId) {
      throw new Error("Unknown company revision");
    }
    const validated = this.revisions.validate(revision);
    const updated = this.instance.upsertStagedRevision({
      ...revision,
      stagingRootPath: validated.stagingRootPath,
      status: "validated",
      validatedAt: nowIso(),
    });
    this.persistState();
    return updated;
  }

  promoteStagedRevision(companyId: string, revisionId: string) {
    const revision = this.instance.getStagedRevision(revisionId);
    if (!revision || revision.companyId !== companyId) {
      throw new Error("Unknown company revision");
    }
    if (revision.status !== "validated") {
      throw new Error("Revision must be validated before promotion");
    }
    const project = revision.projectId ? this.instance.getProjectRoot(revision.projectId) : null;
    if (!project || project.companyId !== companyId) {
      throw new Error("Revision project is missing");
    }
    const safeProject =
      project.source === "server_existing"
        ? {
            ...project,
            rootPath: assertExistingProjectRootAllowed(project.rootPath),
          }
        : {
            ...project,
            rootPath: path.resolve(project.rootPath),
          };
    const promoted = this.revisions.promote(safeProject, revision);
    const updated = this.instance.upsertStagedRevision({
      ...revision,
      rootPath: safeProject.rootPath,
      stagingRootPath: promoted.stagingRootPath,
      backupRootPath: promoted.backupRootPath,
      status: "promoted",
      promotedAt: nowIso(),
    });
    this.upsertRecoveryState({
      companyId,
      status: "rollback_available",
      activeRevisionId: updated.revisionId,
      rollbackRevisionId: updated.revisionId,
      recoveryPageEnabled: true,
      lastIncidentAt: this.instance.getRecoveryState(companyId)?.lastIncidentAt,
    });
    return updated;
  }

  rollbackToRevision(companyId: string, revisionId: string) {
    const revision = this.instance.getStagedRevision(revisionId);
    if (!revision || revision.companyId !== companyId) {
      throw new Error("Unknown company revision");
    }
    const project = revision.projectId ? this.instance.getProjectRoot(revision.projectId) : null;
    if (!project || project.companyId !== companyId) {
      throw new Error("Revision project is missing");
    }
    const safeProject =
      project.source === "server_existing"
        ? {
            ...project,
            rootPath: assertExistingProjectRootAllowed(project.rootPath),
          }
        : {
            ...project,
            rootPath: path.resolve(project.rootPath),
          };
    const rolledBack = this.revisions.rollback(safeProject, revision);
    const updated = this.instance.upsertStagedRevision({
      ...revision,
      backupRootPath: rolledBack.backupRootPath,
      status: "rolled_back",
      rolledBackAt: nowIso(),
    });
    this.upsertRecoveryState({
      companyId,
      status: "healthy",
      activeRevisionId: updated.previousRevisionId,
      rollbackRevisionId: undefined,
      recoveryPageEnabled: true,
      lastIncidentAt: this.instance.getRecoveryState(companyId)?.lastIncidentAt,
      lastRecoveryAt: nowIso(),
    });
    return updated;
  }

  upsertRecoveryState(input: {
    companyId: string;
    status: "healthy" | "rollback_available" | "recovery_required";
    activeRevisionId?: string;
    rollbackRevisionId?: string;
    recoveryPageEnabled: boolean;
    lastIncidentAt?: string;
    lastRecoveryAt?: string;
  }) {
    const previous = this.instance.getRecoveryState(input.companyId);
    const state = this.instance.upsertRecoveryState(input);
    if (
      !previous ||
      previous.status !== state.status ||
      previous.activeRevisionId !== state.activeRevisionId ||
      previous.rollbackRevisionId !== state.rollbackRevisionId
    ) {
      this.recordOperationalMemory(input.companyId, {
        domain: "workflow",
        companyId: input.companyId,
        relationshipId: state.rollbackRevisionId || state.activeRevisionId,
        title:
          state.status === "recovery_required"
            ? "Recovery required"
            : state.status === "rollback_available"
              ? "Rollback available"
              : "Recovery healthy again",
        body:
          state.status === "recovery_required"
            ? "ChipOS marked recovery as requiring founder attention before more live changes continue."
            : state.status === "rollback_available"
              ? "ChipOS has a rollback target available for the latest live revision."
              : "ChipOS returned recovery state to healthy after rollback or stabilization.",
        tags: ["recovery", state.status],
        glyphs: recoveryOperationalMemoryGlyphs(state.status),
        confidence: 0.9,
      });
    }
    this.persistState();
    return state;
  }

  getRecoveryState(companyId: string) {
    return this.instance.getRecoveryState(companyId);
  }

  getCompanyPolicy(company: TaskRequest["company"] | string) {
    if (typeof company === "string") {
      return this.policies.get(company) || this.policies.getOrCreate({ companyId: company, name: company });
    }
    return this.policies.getOrCreate(company);
  }

  getTask(taskId: string): TaskRecord | null {
    return this.tasks.get(taskId) || null;
  }

  private selectOrderedTasks(input: {
    companyId: string;
    workspaceId?: string;
    channelId?: string;
    projectId?: string;
    workerSessionId?: string;
  }): TaskRecord[] {
    return [...this.tasks.values()]
      .map((task, index) => ({ task, index }))
      .filter(({ task }) => task.request.company.companyId === input.companyId)
      .filter(({ task }) => !input.workspaceId || task.request.workspace.workspaceId === input.workspaceId)
      .filter(({ task }) => !input.channelId || task.request.channelId === input.channelId)
      .filter(({ task }) => !input.projectId || task.request.projectId === input.projectId)
      .filter(({ task }) => !input.workerSessionId || task.workerSessionId === input.workerSessionId)
      .sort(
        (left, right) =>
          right.task.createdAt.localeCompare(left.task.createdAt) ||
          right.task.updatedAt.localeCompare(left.task.updatedAt) ||
          right.index - left.index
      )
      .map(({ task }) => task);
  }

  listTasks(input: {
    companyId: string;
    workspaceId?: string;
    channelId?: string;
    projectId?: string;
    workerSessionId?: string;
    limit?: number;
  }): TaskRecord[] {
    const boundedLimit = Math.min(Math.max(input.limit || 20, 1), 100);
    return this.selectOrderedTasks(input).slice(0, boundedLimit);
  }

  pageTasks(input: {
    companyId: string;
    workspaceId?: string;
    channelId?: string;
    projectId?: string;
    workerSessionId?: string;
    limit?: number;
    beforeTaskId?: string;
  }): TaskRecordPage {
    const boundedLimit = Math.min(Math.max(input.limit || 20, 1), 100);
    const filtered = this.selectOrderedTasks(input);

    let startIndex = 0;
    if (input.beforeTaskId) {
      const cursorIndex = filtered.findIndex((task) => task.taskId === input.beforeTaskId);
      if (cursorIndex < 0) {
        throw new Error("Unknown task cursor");
      }
      startIndex = cursorIndex + 1;
    }

    const tasks = filtered.slice(startIndex, startIndex + boundedLimit);
    const hasMore = startIndex + boundedLimit < filtered.length;
    return {
      tasks,
      nextCursor: hasMore && tasks.length ? tasks[tasks.length - 1]!.taskId : undefined,
      hasMore,
    };
  }

  getTaskDetail(input: {
    companyId: string;
    taskId: string;
    messageLimit?: number;
    auditLimit?: number;
  }): TaskDetail {
    const task = this.getTask(input.taskId);
    if (!task || task.request.company.companyId !== input.companyId) {
      throw new Error("Unknown company task");
    }

    const channel = task.request.channelId ? this.instance.getChannel(task.request.channelId) : null;
    const project = task.request.projectId ? this.instance.getProjectRoot(task.request.projectId) : null;
    const workerSession = task.workerSessionId ? this.instance.getWorkerSession(task.workerSessionId) : null;
    const boundedAuditLimit = Math.min(Math.max(input.auditLimit || 8, 1), 50);
    const auditWindow = Math.min(Math.max(boundedAuditLimit * 10, 50), 1000);

    return {
      task,
      glyphState: buildTaskGlyphState(task),
      channel,
      project,
      workerSession,
      messages: task.request.channelId
        ? this.instance.listChannelMessages({
            companyId: input.companyId,
            workspaceId: task.request.workspace.workspaceId,
            channelId: task.request.channelId,
            projectId: task.request.projectId,
            workerSessionId: task.workerSessionId,
            taskId: task.taskId,
            limit: input.messageLimit || 8,
          })
        : [],
      auditEvents: this.listAuditEvents(input.companyId, auditWindow)
        .filter((event) => event.targetType === "task" && event.targetId === task.taskId)
        .slice(0, boundedAuditLimit),
    };
  }

  getWorkerSessionDetail(input: {
    companyId: string;
    workerSessionId: string;
    channelId?: string;
    messageLimit?: number;
    taskLimit?: number;
  }): WorkerSessionDetail {
    const workerSession = this.instance.getWorkerSession(input.workerSessionId);
    if (!workerSession || workerSession.companyId !== input.companyId) {
      throw new Error("Unknown company worker session");
    }
    if (input.channelId && workerSession.channelId !== input.channelId) {
      throw new Error("Worker session does not belong to the requested channel");
    }
    const channel = this.instance.getChannel(workerSession.channelId);
    const project = this.instance.getProjectRoot(workerSession.projectId);
    const previousSession = workerSession.previousWorkerSessionId
      ? this.instance.getWorkerSession(workerSession.previousWorkerSessionId)
      : null;
    const nextSessions = this.instance
      .listWorkerSessions(input.companyId, workerSession.channelId)
      .filter((entry) => entry.previousWorkerSessionId === workerSession.workerSessionId);

    return {
      workerSession,
      channel,
      project,
      previousSession,
      nextSessions,
      messages: this.instance.listChannelMessages({
        companyId: input.companyId,
        workspaceId: workerSession.workspaceId,
        channelId: workerSession.channelId,
        projectId: workerSession.projectId,
        workerSessionId: workerSession.workerSessionId,
        limit: input.messageLimit || 10,
      }),
      tasks: this.listTasks({
        companyId: input.companyId,
        workspaceId: workerSession.workspaceId,
        channelId: workerSession.channelId,
        projectId: workerSession.projectId,
        workerSessionId: workerSession.workerSessionId,
        limit: input.taskLimit || 10,
      }),
    };
  }

  authenticate(rawKey: string): ApiCredential | null {
    const credential = this.auth.authenticate(rawKey);
    if (credential) this.persistState();
    return credential;
  }

  authenticateOwnerSession(sessionId: string): ApiCredential | null {
    const session = this.instance.getOwnerSession(sessionId);
    if (!session) return null;
    if (session.status !== "active") {
      this.persistState();
      return null;
    }
    const credential = this.auth.authenticateCredentialId(session.credentialId);
    if (!credential) {
      this.instance.closeOwnerSession(sessionId, "credential_inactive");
      this.persistState();
      return null;
    }
    this.instance.touchOwnerSession(sessionId);
    this.persistState();
    return credential;
  }

  issueCredential(input: {
    companyId?: string;
    role: ApiCredential["role"];
    label: string;
    expiresAt?: string;
  }) {
    const issued = this.auth.issueCredential(input);
    this.persistState();
    return issued;
  }

  disableCredential(credentialId: string) {
    const credential = this.auth.disableCredential(credentialId);
    if (credential) this.persistState();
    return credential;
  }

  revokeOwnerSession(sessionId: string, reason: OwnerSession["closeReason"] = "logout") {
    const session = this.instance.closeOwnerSession(sessionId, reason);
    if (!session) return null;
    const credential = this.auth.disableCredential(session.credentialId);
    this.persistState();
    return {
      session,
      credential,
    };
  }

  rotateCredential(credentialId: string, options: { label?: string; expiresAt?: string } = {}) {
    const rotated = this.auth.rotateCredential(credentialId, options);
    if (rotated) this.persistState();
    return rotated;
  }

  getCredential(credentialId: string) {
    return this.auth.getCredential(credentialId);
  }

  listCredentials(companyId?: string) {
    return this.auth.listCredentials(companyId);
  }

  listAuditEvents(companyId?: string, limit = 100) {
    return this.audit.list({ companyId, limit });
  }

  listAuditMirrorDeadLetters(limit = 100): AuditMirrorFailureRecord[] {
    if (!this.auditDeadLetters) return [];
    const boundedLimit = Math.min(Math.max(limit, 1), 1000);
    return this.auditDeadLetters.load().slice(0, boundedLimit);
  }

  verifyAuditChain(): AuditChainVerification {
    return this.audit.verifyChain();
  }

  async replayAuditMirrorDeadLetters(limit = 50): Promise<AuditDeadLetterReplayResult> {
    if (!this.auditDeadLetters) {
      return {
        attempted: 0,
        delivered: 0,
        remaining: 0,
      };
    }
    return replayAuditDeadLetters({
      mirror: this.auditMirror,
      deadLetterStore: this.auditDeadLetters,
      limit,
    });
  }

  recordAuditEvent(event: Omit<AuditEvent, "eventId" | "createdAt" | "eventHash" | "previousEventHash">) {
    const created = this.audit.append(event);
    this.auditJournal?.append(created);
    this.persistState();
    void this.auditMirror.publish(created);
    return created;
  }

  exportCompanyData(companyId: string): CompanyDataExport {
    return {
      companyId,
      policy: this.policies.get(companyId),
      owner: this.instance.getOwnerProfile(companyId),
      sessions: this.instance.listOwnerSessions(companyId).map((entry) => ({
        sessionId: entry.sessionId,
        ownerId: entry.ownerId,
        credentialId: entry.credentialId,
        status: entry.status,
        createdAt: entry.createdAt,
        updatedAt: entry.updatedAt,
        lastUsedAt: entry.lastUsedAt,
        expiresAt: entry.expiresAt,
        closedAt: entry.closedAt,
        closeReason: entry.closeReason,
      })),
      projects: this.instance.listProjectRoots(companyId),
      channels: this.instance.listChannels(companyId),
      workspaceChannelPreferences: this.instance.listWorkspaceChannelPreferences(companyId),
      setupPlans: this.instance.listSetupPlans(companyId),
      setupSteps: this.instance.listSetupSteps(companyId),
      frontiers: this.instance.listFrontiers(companyId),
      frontierShards: this.instance.listFrontierShards(companyId),
      frontierCoverage: this.instance.listFrontierCoverage(companyId),
      messages: this.instance.listChannelMessages({ companyId, limit: 1000 }),
      workerSessions: this.instance.listWorkerSessions(companyId),
      engines: this.instance.listEngineConnections(companyId),
      skills: this.instance.listSkillInstallations(companyId),
      stagedRevisions: this.instance.listStagedRevisions(companyId),
      recovery: this.instance.getRecoveryState(companyId),
      credentials: this.auth.listCredentials(companyId).map((entry) => ({
        credentialId: entry.credentialId,
        companyId: entry.companyId,
        role: entry.role,
        label: entry.label,
        status: entry.status,
        createdAt: entry.createdAt,
        lastUsedAt: entry.lastUsedAt,
        expiresAt: entry.expiresAt,
        disabledAt: entry.disabledAt,
        disabledReason: entry.disabledReason,
        replacedByCredentialId: entry.replacedByCredentialId,
        rotatedFromCredentialId: entry.rotatedFromCredentialId,
      })),
      memory: this.memory.exportCompanyState(companyId),
      tasks: [...this.tasks.values()]
        .filter((task) => task.request.company.companyId === companyId)
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
      audit: this.audit.list({ companyId, limit: 1000 }),
    };
  }

  deleteCompanyData(companyId: string): {
    deletedPolicy: boolean;
    deletedCredentials: number;
    deletedTasks: number;
  } {
    const deletedPolicy = this.policies.delete(companyId);
    const deletedCredentials = this.auth.deleteCompanyCredentials(companyId);
    let deletedTasks = 0;
    for (const [taskId, task] of this.tasks.entries()) {
      if (task.request.company.companyId === companyId) {
        this.tasks.delete(taskId);
        deletedTasks += 1;
      }
    }
    this.memory.deleteCompany(companyId);
    this.instance.deleteCompany(companyId);
    this.engineAuth.deleteCompany(companyId);
    this.persistState();
    return { deletedPolicy, deletedCredentials, deletedTasks };
  }

  private persistState(): void {
    if (!this.persistence) return;
    const instanceSnapshot = this.instance.exportSnapshot();
    const { ownerSecrets, ownerSessions, ownerHandoffTokens, ...publicInstanceState } = instanceSnapshot;
    this.persistence.save({
      version: 1,
      policies: this.policies.exportSnapshot(),
      credentials: this.auth.exportSnapshot(),
      memory: this.memory.exportSnapshot(),
      tasks: Object.fromEntries(this.tasks.entries()),
      audit: this.audit.exportSnapshot(),
      providerTelemetry: this.providers.exportTelemetrySnapshot(),
      instanceState: publicInstanceState,
    });
    this.ownerAuthPersistence?.save({
      ownerSecrets,
      ownerSessions,
      ownerHandoffTokens,
    });
    this.engineAuthPersistence?.save(this.engineAuth.exportSnapshot());
  }

  async handleTask(request: TaskRequest): Promise<TaskRecord> {
    const resolvedChannel =
      (request.channelId ? this.instance.getChannel(request.channelId) : null) ||
      this.instance.listChannels(request.company.companyId, request.workspace.workspaceId)[0] ||
      null;
    if (resolvedChannel && resolvedChannel.companyId !== request.company.companyId) {
      throw new Error("channelId does not belong to the request company");
    }
    if (resolvedChannel && resolvedChannel.workspaceId !== request.workspace.workspaceId) {
      throw new Error("channelId does not belong to the request workspace");
    }

    const inferredProjectId = request.projectId || resolvedChannel?.boundProjectId;
    const resolvedProject =
      (inferredProjectId ? this.instance.getProjectRoot(inferredProjectId) : null) ||
      this.instance.listProjectRoots(request.company.companyId, request.workspace.workspaceId)[0] ||
      null;
    if (resolvedProject && resolvedProject.companyId !== request.company.companyId) {
      throw new Error("projectId does not belong to the request company");
    }
    if (resolvedProject && resolvedProject.workspaceId !== request.workspace.workspaceId) {
      throw new Error("projectId does not belong to the request workspace");
    }
    if (resolvedChannel && resolvedProject && resolvedChannel.boundProjectId !== resolvedProject.projectId) {
      throw new Error("channelId is not bound to the requested projectId");
    }

    const effectiveRequest: TaskRequest = {
      ...request,
      channelId: resolvedChannel?.channelId || request.channelId,
      projectId: resolvedProject?.projectId || request.projectId,
    };

    this.memory.seedCompany(effectiveRequest);

    const companyPolicy = this.policies.getOrCreate(effectiveRequest.company);
    const defaultApp = this.registry.resolveApp(effectiveRequest.input.text, effectiveRequest.input.requestedAppId);
    const defaultSkill = this.registry.resolveSkill(
      defaultApp.appId,
      effectiveRequest.input.text,
      effectiveRequest.input.requestedSkillId
    );
    const risk = classifyRisk(effectiveRequest.input.text);
    const dataClassification = classifyDataSensitivity(
      effectiveRequest.input.text,
      effectiveRequest.input.dataClassification
    );
    const movement = resolveMovement(effectiveRequest.input.text);
    const constitutional = evaluateConstitution(effectiveRequest, risk);
    const installedSkills = this.instance.listSkillInstallations(effectiveRequest.company.companyId);
    const capabilityEngine = resolveCapabilityEngine({
      request: effectiveRequest,
      risk,
      registry: this.registry,
      installedSkills,
      defaultApp,
      defaultSkill,
    });
    const { capabilityExtension, installedCapability, skillPackageSuggestions, capabilityDecision, app, skill, requestedLane } =
      capabilityEngine;
    const primaryEngine = this.instance.getPrimaryEngineConnection(effectiveRequest.company.companyId);
    const engines = this.instance.listEngineConnections(effectiveRequest.company.companyId);
    const operatingMode = effectiveOperatingMode(primaryEngine);
    const localPreferredLane =
      operatingMode === "primary_engine"
        ? selectInstalledLocalPreferredLane({
            requestedLane,
            engines,
            localAllowed: companyPolicy.allowedProviderClasses.includes("local"),
            executionBias: companyPolicy.executionBias,
          })
        : null;
    const lane =
      operatingMode === "local_fallback"
        ? fallbackLaneFor(requestedLane)
        : localPreferredLane || requestedLane;
    const resolvedPolicyDecision = resolvePolicyDecision(companyPolicy, lane, dataClassification, risk);
    const policyDecision =
      operatingMode === "local_fallback"
        ? fallbackPolicyDecision(resolvedPolicyDecision)
        : localPreferredLane && resolvedPolicyDecision.providerClass !== "local"
          ? preferredInstalledLocalPolicyDecision(resolvedPolicyDecision, companyPolicy.defaultDataRegion)
          : resolvedPolicyDecision;
    const workerSession =
      resolvedChannel && resolvedProject
        ? this.ensureWorkerSession({
            companyId: effectiveRequest.company.companyId,
            workspaceId: effectiveRequest.workspace.workspaceId,
            channel: resolvedChannel,
            project: resolvedProject,
            primaryEngine,
            operatingMode,
            providerClass: policyDecision.providerClass,
          })
        : null;
    const retrievalPlan = buildRetrievalPlan(effectiveRequest, lane, app.appId, skill.skillId);
    if (effectiveRequest.channelId) retrievalPlan.anchors.channelId = effectiveRequest.channelId;
    if (effectiveRequest.projectId) retrievalPlan.anchors.projectId = effectiveRequest.projectId;
    if (primaryEngine?.engineId) retrievalPlan.anchors.engineId = primaryEngine.engineId;
    const retrieval = executeRetrieval(this.memory, effectiveRequest, retrievalPlan);

    const plan: TaskPlan = {
      app,
      skill,
      lane,
      risk,
      movement,
      approvalRequired:
        constitutional.approvalRequired || policyDecision.requiresHumanReview || capabilityDecision.approvalRequired,
      dataClassification,
      companyPolicy,
      policyDecision,
      retrieval: retrieval.plan,
      reasonCode: policyDecision.requiresHumanReview
        ? policyDecision.reasonCode
        : constitutional.approvalRequired
          ? constitutional.reasonCode
          : capabilityDecision.reasonCode,
      operatingMode,
      executionPath: capabilityDecision.executionPath,
      changeScope: capabilityDecision.changeScope,
      preferredSkillId: capabilityDecision.preferredSkillId,
      suggestedSkillPackageId: capabilityDecision.suggestedSkillPackageId,
    };

    const taskId = makeTaskId();
    const createdAt = nowIso();
    const baseRecord: TaskRecord = {
      taskId,
      request: effectiveRequest,
      workerSessionId: workerSession?.workerSessionId,
      status: constitutional.allowed ? (plan.approvalRequired ? "awaiting_approval" : "planned") : "refused",
      plan,
      retrieval,
      createdAt,
      updatedAt: createdAt,
    };
    this.tasks.set(taskId, baseRecord);
    if (effectiveRequest.channelId) {
      this.appendChannelMessage({
        companyId: effectiveRequest.company.companyId,
        workspaceId: effectiveRequest.workspace.workspaceId,
        channelId: effectiveRequest.channelId,
        projectId: effectiveRequest.projectId,
        workerSessionId: workerSession?.workerSessionId,
        taskId,
        role: "user",
        authorLabel: effectiveRequest.actor.name,
        body: effectiveRequest.input.text,
      });
    }
    this.persistState();

    if (!constitutional.allowed) {
      const refused: TaskRecord = {
        ...baseRecord,
        status: "refused",
        result: {
          success: false,
          summary: "This request was refused by the ChipOS constitutional guard.",
          output: constitutional.reasonCode,
          appId: app.appId,
          skillId: skill.skillId,
          lane: plan.lane,
        },
        updatedAt: nowIso(),
      };
      this.tasks.set(taskId, refused);
      if (effectiveRequest.channelId) {
        this.appendChannelMessage({
          companyId: effectiveRequest.company.companyId,
          workspaceId: effectiveRequest.workspace.workspaceId,
          channelId: effectiveRequest.channelId,
          projectId: effectiveRequest.projectId,
          workerSessionId: workerSession?.workerSessionId,
          taskId,
          role: "assistant",
          authorLabel: "ChipOS",
          body: "This request was refused by the ChipOS constitutional guard.",
        });
      }
      this.audit.append({
        companyId: request.company.companyId,
        category: "runtime",
        action: "task_refused",
        outcome: "failure",
        targetType: "task",
        targetId: taskId,
        details: {
          appId: app.appId,
          skillId: skill.skillId,
          reasonCode: constitutional.reasonCode,
          actorId: effectiveRequest.actor.actorId,
          workspaceId: effectiveRequest.workspace.workspaceId,
          channelId: effectiveRequest.channelId || null,
          projectId: effectiveRequest.projectId || null,
          operatingMode,
          executionPath: plan.executionPath || null,
          changeScope: plan.changeScope || null,
        },
      });
      this.persistState();
      return refused;
    }

    const candidateOverride =
      policyDecision.providerClass === "cloud" ? this.resolveManagedEngineCandidates(primaryEngine) : undefined;
    const result = await this.runtime.execute(taskId, effectiveRequest, plan, {
      candidateOverride,
      workerSession,
      retrieval,
    });
    const resolvedWorkerSession = this.syncWorkerSessionBackendSession(workerSession, result.backendSessionId);
    const completed: TaskRecord = {
      ...baseRecord,
      status: result.success ? "completed" : plan.approvalRequired ? "awaiting_approval" : "failed",
      result,
      updatedAt: nowIso(),
    };
    this.tasks.set(taskId, completed);
    if (effectiveRequest.channelId) {
      this.appendChannelMessage({
        companyId: effectiveRequest.company.companyId,
        workspaceId: effectiveRequest.workspace.workspaceId,
        channelId: effectiveRequest.channelId,
        projectId: effectiveRequest.projectId,
        workerSessionId: resolvedWorkerSession?.workerSessionId,
        taskId,
        role: "assistant",
        authorLabel: "ChipOS",
        body: result.summary,
      });
    }
    this.audit.append({
      companyId: request.company.companyId,
      category: "runtime",
      action: result.success ? "task_completed" : "task_failed",
      outcome: result.success ? "success" : "failure",
      targetType: "task",
      targetId: taskId,
      details: {
        appId: app.appId,
        skillId: skill.skillId,
        lane: plan.lane,
        providerClass: result.providerClass || null,
        provider: result.provider || null,
        actorId: effectiveRequest.actor.actorId,
        workspaceId: effectiveRequest.workspace.workspaceId,
        channelId: effectiveRequest.channelId || null,
        projectId: effectiveRequest.projectId || null,
        engineId: primaryEngine?.engineId || null,
        operatingMode,
        executionPath: plan.executionPath || null,
        changeScope: plan.changeScope || null,
      },
    });

    this.memory.addExperience({
      companyId: effectiveRequest.company.companyId,
      workspaceId: effectiveRequest.workspace.workspaceId,
      actorId: effectiveRequest.actor.actorId,
      taskId,
      appId: app.appId,
      skillId: skill.skillId,
      lane: plan.lane,
      intent: effectiveRequest.input.text,
      summary: result.summary,
      success: result.success,
    });
    const promotedPlaybook = this.memory.maybePromotePlaybook(
      effectiveRequest.company.companyId,
      app.appId,
      skill.skillId
    );
    if (promotedPlaybook) {
      this.recordOperationalMemory(effectiveRequest.company.companyId, {
        domain: "experience",
        companyId: effectiveRequest.company.companyId,
        workspaceId: effectiveRequest.workspace.workspaceId,
        taskId,
        relationshipId: promotedPlaybook.playbookId,
        title: `Promoted playbook for ${promotedPlaybook.appId}.${promotedPlaybook.skillId}`,
        body: promotedPlaybook.pattern,
        tags: ["playbook", "promoted", promotedPlaybook.appId, promotedPlaybook.skillId],
        glyphs: [],
        confidence: 0.9,
      });
    }
    this.pruneRetentionForCompany(effectiveRequest.company.companyId);
    this.persistState();

    return completed;
  }

  private resolveManagedEngineCandidates(engine: EngineConnection | null) {
    if (!engine || engine.status !== "connected") {
      return undefined;
    }
    try {
      if (engine.authMode === "api_key") {
        const secret = this.engineAuth.getEngineSecret(engine.engineId);
        if (!secret || secret.companyId !== engine.companyId) {
          return undefined;
        }
        return [
          buildManagedEngineProvider({
            engineId: engine.engineId,
            installerFlavor: engine.installerFlavor,
            apiKey: secret.apiKey,
            fetchImpl: this.fetchImpl,
          }),
        ];
      }
      return [
        buildManagedAccountLoginProvider({
          engineId: engine.engineId,
          installerFlavor: engine.installerFlavor,
          accountLabel: engine.accountLabel,
          gatewayRunner: this.engineGatewayRunner,
        }),
      ];
    } catch {
      return undefined;
    }
  }

  setCompanyPolicy(companyId: string, patch: Parameters<CompanyPolicyStore["upsert"]>[1]) {
    const policy = this.policies.upsert(companyId, patch);
    this.pruneRetentionForCompany(companyId);
    this.persistState();
    return policy;
  }

  addMemory(companyId: string, payload: Parameters<MemoryStore["addMemory"]>[1]) {
    const created = this.memory.addMemory(companyId, payload);
    this.pruneRetentionForCompany(companyId);
    this.persistState();
    return created;
  }

  private recordOperationalMemory(companyId: string, payload: Parameters<MemoryStore["addMemory"]>[1]): void {
    this.memory.addMemory(companyId, payload);
    this.pruneRetentionForCompany(companyId);
  }

  private recordEngineOperationalMemory(
    companyId: string,
    previous: EngineConnection | null,
    engine: EngineConnection
  ): void {
    if (
      previous &&
      previous.status === engine.status &&
      previous.authMode === engine.authMode &&
      previous.installerFlavor === engine.installerFlavor &&
      String(previous.accountLabel || "") === String(engine.accountLabel || "") &&
      String(previous.failureReason || "") === String(engine.failureReason || "")
    ) {
      return;
    }
    const accountSummary = engine.accountLabel ? ` for ${engine.accountLabel}` : "";
    const lifecycleTag = localEngineLifecycleTag(previous, engine);
    const localEngine = isLocalEngineKind(engine.kind) ? engine.kind : null;
    const title = localEngine
      ? engine.status === "connected"
        ? lifecycleTag === "recovery"
          ? `${localEngineLabel(localEngine)} recovered${accountSummary}`
          : `${localEngineLabel(localEngine)} ready${accountSummary}`
        : engine.status === "degraded"
          ? `${localEngineLabel(localEngine)} degraded${accountSummary}`
          : engine.status === "disconnected"
            ? `${localEngineLabel(localEngine)} disconnected${accountSummary}`
            : lifecycleTag === "recovery"
              ? `${localEngineLabel(localEngine)} repair started${accountSummary}`
              : `${localEngineLabel(localEngine)} setup started${accountSummary}`
      : engine.status === "connected"
        ? `Primary engine connected${accountSummary}`
        : engine.status === "degraded"
          ? `Primary engine degraded${accountSummary}`
          : engine.status === "disconnected"
            ? `Primary engine disconnected${accountSummary}`
            : `Primary engine saved${accountSummary}`;
    const body = localEngine
      ? engine.status === "connected"
        ? lifecycleTag === "recovery"
          ? `ChipOS restored the ${localEngineLabel(localEngine).toLowerCase()} path${accountSummary}.`
          : `ChipOS connected the ${localEngineLabel(localEngine).toLowerCase()} path${accountSummary} for local-first execution.`
        : engine.status === "degraded"
          ? engine.failureReason
            ? `ChipOS marked the ${localEngineLabel(localEngine).toLowerCase()} path as degraded${accountSummary}: ${engine.failureReason}`
            : `ChipOS marked the ${localEngineLabel(localEngine).toLowerCase()} path as degraded${accountSummary}.`
          : engine.status === "disconnected"
            ? engine.failureReason
              ? `ChipOS lost the ${localEngineLabel(localEngine).toLowerCase()} connection${accountSummary}: ${engine.failureReason}`
              : `ChipOS marked the ${localEngineLabel(localEngine).toLowerCase()} path as disconnected${accountSummary}.`
            : lifecycleTag === "recovery"
              ? `ChipOS is repairing the ${localEngineLabel(localEngine).toLowerCase()} path${accountSummary}.`
              : `ChipOS is preparing the ${localEngineLabel(localEngine).toLowerCase()} path${accountSummary} for first local execution.`
      : engine.status === "connected"
        ? `ChipOS verified the ${engine.installerFlavor} primary engine${accountSummary} using ${engine.authMode === "api_key" ? "API-key access" : "the installed subscription gateway"}.`
        : engine.status === "degraded"
          ? engine.failureReason
            ? `ChipOS marked the ${engine.installerFlavor} primary engine as degraded${accountSummary}: ${engine.failureReason}`
            : `ChipOS marked the ${engine.installerFlavor} primary engine as degraded${accountSummary}.`
          : engine.status === "disconnected"
            ? engine.failureReason
              ? `ChipOS could not keep the ${engine.installerFlavor} primary engine connected${accountSummary}: ${engine.failureReason}`
              : `ChipOS marked the ${engine.installerFlavor} primary engine as disconnected${accountSummary}.`
            : `ChipOS saved ${engine.installerFlavor} primary engine details${accountSummary} and is waiting for verification.`;
    this.recordOperationalMemory(companyId, {
      domain: "workflow",
      companyId,
      relationshipId: engine.engineId,
      title,
      body,
      tags: localEngine
        ? ["engine", engine.kind, engine.status, lifecycleTag]
        : ["engine", "primary_engine", engine.status, engine.authMode, engine.installerFlavor],
      glyphs: engineOperationalMemoryGlyphs(previous, engine),
      confidence: 0.88,
    });
  }

  private applyRetentionPolicies(): void {
    const companyIds = new Set<string>([
      ...Object.keys(this.policies.exportSnapshot()),
      ...[...this.tasks.values()].map((task) => task.request.company.companyId),
    ]);
    for (const companyId of companyIds) {
      this.pruneRetentionForCompany(companyId);
    }
  }

  private pruneRetentionForCompany(companyId: string): void {
    const policy = this.policies.get(companyId);
    if (!policy) return;
    this.memory.pruneCompany(companyId, policy.retentionDays);
    const now = Date.now();
    const retentionWindowMs = policy.retentionDays * 24 * 60 * 60 * 1000;
    for (const [taskId, task] of this.tasks.entries()) {
      if (task.request.company.companyId !== companyId) continue;
      const createdAt = Date.parse(task.createdAt);
      if (Number.isNaN(createdAt) || now - createdAt > retentionWindowMs) {
        this.tasks.delete(taskId);
      }
    }
  }
}
