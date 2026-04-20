import type {
  Channel,
  EngineConnection,
  ExecutionBias,
  OnboardingNextAction,
  ProjectDiscoveryCandidate,
  ProjectRoot,
  RecoveryState,
  HumanLanguage,
  OperatingMode,
  SetupHealthCheckArtifact,
  SetupGuidanceSummary,
  SetupLocalReadinessStatus,
} from "./contracts.js";

interface OnboardingMessageInput {
  language: HumanLanguage;
  operatingMode: OperatingMode;
  primaryEngine: EngineConnection | null;
  engines: EngineConnection[];
  executionBias: ExecutionBias;
  healthChecks?: SetupHealthCheckArtifact | null;
  projectCount: number;
  channelCount: number;
  discoveredCount: number;
  recovery: RecoveryState | null;
  setup: SetupGuidanceSummary | null;
}

type LocalEngineKind = Extract<EngineConnection["kind"], "local_small" | "local_strong">;
type LocalEngineReadinessStatus = SetupLocalReadinessStatus;
type LocalExecutionReadinessState = "ready" | "recovering" | "installing" | "configured" | "missing";

interface LocalReadinessSnapshot {
  runtimeStatus: SetupLocalReadinessStatus;
  fastStatus: LocalEngineReadinessStatus;
  strongStatus: LocalEngineReadinessStatus;
}

function buildSetupGlyphNarrative(language: HumanLanguage, setup: SetupGuidanceSummary | null): string | null {
  const glyph = setup?.glyphState;
  if (!glyph) return null;
  const milestoneTitle = glyph.milestone.title;

  if (language === "de") {
    const protectedBase =
      glyph.protectedBase.state === "secured"
        ? "gesichert"
        : glyph.protectedBase.state === "active"
          ? "aktiv"
          : "wartend";
    const companyLayer =
      glyph.companyLayer.state === "ready"
        ? "bereit"
        : glyph.companyLayer.state === "expanding"
          ? "im Ausbau"
          : "wartend";
    if (glyph.consent.state === "pending") {
      return `Die geschuetzte Basis ist ${protectedBase}. Die Company-Layer ist ${companyLayer}. ChipOS wartet an einer Founder-Freigabe vor ${milestoneTitle}.`;
    }
    if (glyph.movement.state === "paused") {
      return `Die geschuetzte Basis ist ${protectedBase}. Die Company-Layer ist ${companyLayer}. Die Setup-Bewegung ist bei ${milestoneTitle} pausiert.`;
    }
    if (glyph.movement.state === "failed") {
      return `Die geschuetzte Basis ist ${protectedBase}. Die Company-Layer ist ${companyLayer}. Die Setup-Bewegung ist bei ${milestoneTitle} gestoppt und braucht Aufmerksamkeit.`;
    }
    if (glyph.movement.state === "running") {
      return `Die geschuetzte Basis ist ${protectedBase}. Die Company-Layer ist ${companyLayer}. ChipOS arbeitet gerade an ${milestoneTitle}.`;
    }
    return `Die geschuetzte Basis ist ${protectedBase}. Die Company-Layer ist ${companyLayer}.`;
  }

  if (language === "vi") {
    const protectedBase =
      glyph.protectedBase.state === "secured"
        ? "da duoc bao ve"
        : glyph.protectedBase.state === "active"
          ? "dang duoc cung co"
          : "dang cho";
    const companyLayer =
      glyph.companyLayer.state === "ready"
        ? "da san sang"
        : glyph.companyLayer.state === "expanding"
          ? "dang mo rong"
          : "dang cho";
    if (glyph.consent.state === "pending") {
      return `Nen tang bao ve ${protectedBase}. Lop cong ty ${companyLayer}. ChipOS dang dung o moc founder phe duyet truoc ${milestoneTitle}.`;
    }
    if (glyph.movement.state === "paused") {
      return `Nen tang bao ve ${protectedBase}. Lop cong ty ${companyLayer}. Setup dang tam dung tai ${milestoneTitle}.`;
    }
    if (glyph.movement.state === "failed") {
      return `Nen tang bao ve ${protectedBase}. Lop cong ty ${companyLayer}. Setup dang dung tai ${milestoneTitle} va can duoc xem lai.`;
    }
    if (glyph.movement.state === "running") {
      return `Nen tang bao ve ${protectedBase}. Lop cong ty ${companyLayer}. ChipOS dang xu ly ${milestoneTitle}.`;
    }
    return `Nen tang bao ve ${protectedBase}. Lop cong ty ${companyLayer}.`;
  }

  const protectedBase =
    glyph.protectedBase.state === "secured"
      ? "secured"
      : glyph.protectedBase.state === "active"
        ? "active"
        : "waiting";
  const companyLayer =
    glyph.companyLayer.state === "ready"
      ? "ready"
      : glyph.companyLayer.state === "expanding"
        ? "expanding"
        : "waiting";
  if (glyph.consent.state === "pending") {
    return `Protected base is ${protectedBase}. Company layer is ${companyLayer}. ChipOS is waiting at a founder approval checkpoint before ${milestoneTitle}.`;
  }
  if (glyph.movement.state === "paused") {
    return `Protected base is ${protectedBase}. Company layer is ${companyLayer}. Setup movement is paused at ${milestoneTitle}.`;
  }
  if (glyph.movement.state === "failed") {
    return `Protected base is ${protectedBase}. Company layer is ${companyLayer}. Setup movement stopped at ${milestoneTitle} and needs attention.`;
  }
  if (glyph.movement.state === "running") {
    return `Protected base is ${protectedBase}. Company layer is ${companyLayer}. ChipOS is currently working on ${milestoneTitle}.`;
  }
  return `Protected base is ${protectedBase}. Company layer is ${companyLayer}.`;
}

function localEngineStatusPriority(status: LocalEngineReadinessStatus): number {
  if (status === "connected") return 5;
  if (status === "degraded") return 4;
  if (status === "installing") return 3;
  if (status === "disconnected") return 2;
  if (status === "configured") return 1;
  return 0;
}

function representativeLocalEngine(engines: EngineConnection[], kind: LocalEngineKind): EngineConnection | null {
  const matches = engines.filter((entry) => entry.kind === kind);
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

function localEngineConnectionStatus(
  engines: EngineConnection[],
  kind: LocalEngineKind
): EngineConnection["status"] | null {
  return representativeLocalEngine(engines, kind)?.status || null;
}

function mergedLocalStatus(
  engineStatus: EngineConnection["status"] | null,
  fallbackStatus?: SetupLocalReadinessStatus | null
): LocalEngineReadinessStatus {
  return engineStatus || fallbackStatus || "missing";
}

function buildLocalReadinessSnapshot(input: {
  engines: EngineConnection[];
  healthChecks?: SetupHealthCheckArtifact | null;
}): LocalReadinessSnapshot {
  return {
    runtimeStatus: input.healthChecks?.localRuntimeStatus || "missing",
    fastStatus: mergedLocalStatus(
      localEngineConnectionStatus(input.engines, "local_small"),
      input.healthChecks?.localSmallModelStatus
    ),
    strongStatus: mergedLocalStatus(
      localEngineConnectionStatus(input.engines, "local_strong"),
      input.healthChecks?.localStrongModelStatus
    ),
  };
}

function hasConnectedLocalEngine(snapshot: LocalReadinessSnapshot): boolean {
  return snapshot.fastStatus === "connected" || snapshot.strongStatus === "connected";
}

function localExecutionReadinessState(snapshot: LocalReadinessSnapshot): LocalExecutionReadinessState {
  if (hasConnectedLocalEngine(snapshot)) {
    return "ready";
  }
  const statuses = [snapshot.runtimeStatus, snapshot.fastStatus, snapshot.strongStatus];
  if (statuses.some((status) => status === "degraded" || status === "disconnected")) {
    return "recovering";
  }
  if (statuses.some((status) => status === "installing")) {
    return "installing";
  }
  if (statuses.some((status) => status === "configured")) {
    return "configured";
  }
  return "missing";
}

function localEngineStatusLabel(language: HumanLanguage, status: LocalEngineReadinessStatus): string {
  if (language === "de") {
    if (status === "connected") return "verbunden";
    if (status === "configured") return "konfiguriert";
    if (status === "installing") return "wird installiert";
    if (status === "degraded") return "degradiert";
    if (status === "disconnected") return "getrennt";
    return "noch nicht installiert";
  }
  if (language === "vi") {
    if (status === "connected") return "da ket noi";
    if (status === "configured") return "da duoc cau hinh";
    if (status === "installing") return "dang cai dat";
    if (status === "degraded") return "dang giam cap";
    if (status === "disconnected") return "dang ngat ket noi";
    return "chua duoc cai dat";
  }
  if (status === "connected") return "connected";
  if (status === "configured") return "configured";
  if (status === "installing") return "installing";
  if (status === "degraded") return "degraded";
  if (status === "disconnected") return "disconnected";
  return "not installed yet";
}

function shouldDescribeLocalExecution(executionBias: ExecutionBias, engines: EngineConnection[]): boolean {
  if (executionBias === "prefer_local") return true;
  return engines.some((entry) => entry.kind === "local_small" || entry.kind === "local_strong");
}

function buildLocalExecutionSummary(input: {
  language: HumanLanguage;
  executionBias: ExecutionBias;
  engines: EngineConnection[];
  healthChecks?: SetupHealthCheckArtifact | null;
}): string | null {
  if (!shouldDescribeLocalExecution(input.executionBias, input.engines)) {
    return null;
  }
  const snapshot = buildLocalReadinessSnapshot({
    engines: input.engines,
    healthChecks: input.healthChecks,
  });
  const fastStatus = localEngineStatusLabel(input.language, snapshot.fastStatus);
  const strongStatus = localEngineStatusLabel(input.language, snapshot.strongStatus);
  if (input.language === "de") {
    const biasLead =
      input.executionBias === "prefer_cloud"
        ? "Die Ausfuehrungsstrategie bevorzugt die primaere Engine."
        : input.executionBias === "balanced"
          ? "Die Ausfuehrungsstrategie ist ausgewogen."
          : "Die Ausfuehrungsstrategie bevorzugt lokal.";
    return `${biasLead} Local fast ist ${fastStatus}; local strong ist ${strongStatus}.`;
  }
  if (input.language === "vi") {
    const biasLead =
      input.executionBias === "prefer_cloud"
        ? "Execution bias dang uu tien engine chinh."
        : input.executionBias === "balanced"
          ? "Execution bias hien dang can bang."
          : "Execution bias dang uu tien local.";
    return `${biasLead} Local fast ${fastStatus}; local strong ${strongStatus}.`;
  }
  const biasLead =
    input.executionBias === "prefer_cloud"
      ? "Execution bias prefers the primary engine."
      : input.executionBias === "balanced"
        ? "Execution bias is balanced."
        : "Execution bias prefers local.";
  return `${biasLead} Local fast is ${fastStatus}; local strong is ${strongStatus}.`;
}

function buildLocalExecutionReadinessWarning(input: {
  language: HumanLanguage;
  executionBias: ExecutionBias;
  engines: EngineConnection[];
  healthChecks?: SetupHealthCheckArtifact | null;
}): string | null {
  const snapshot = buildLocalReadinessSnapshot({
    engines: input.engines,
    healthChecks: input.healthChecks,
  });
  const readinessState = localExecutionReadinessState(snapshot);
  if (input.executionBias !== "prefer_local" || readinessState === "ready") {
    return null;
  }
  if (input.language === "de") {
    if (readinessState === "recovering") {
      return "Die Ausfuehrungsstrategie bevorzugt lokal, aber die lokale Laufzeit oder die Modelle sind degradiert oder getrennt.";
    }
    if (readinessState === "installing") {
      return "Die Ausfuehrungsstrategie bevorzugt lokal, aber das lokale Setup laeuft noch.";
    }
    if (readinessState === "configured") {
      return "Die Ausfuehrungsstrategie bevorzugt lokal, aber der lokale Pfad ist bisher nur konfiguriert und noch nicht verbunden.";
    }
    return "Die Ausfuehrungsstrategie bevorzugt lokal, aber lokale Laufzeit und Modelle sind noch nicht installiert.";
  }
  if (input.language === "vi") {
    if (readinessState === "recovering") {
      return "Execution bias dang uu tien local nhung local runtime hoac model dang bi giam cap hoac mat ket noi.";
    }
    if (readinessState === "installing") {
      return "Execution bias dang uu tien local nhung local setup van dang chay.";
    }
    if (readinessState === "configured") {
      return "Execution bias dang uu tien local nhung duong local moi chi duoc cau hinh va chua ket noi.";
    }
    return "Execution bias dang uu tien local nhung local runtime va model van chua duoc cai dat.";
  }
  if (readinessState === "recovering") {
    return "Execution bias prefers local, but the local path is degraded or disconnected.";
  }
  if (readinessState === "installing") {
    return "Execution bias prefers local, but local setup is still running.";
  }
  if (readinessState === "configured") {
    return "Execution bias prefers local, but the local path is only configured so far and not connected yet.";
  }
  return "Execution bias prefers local, but local runtime and models are not installed yet.";
}

function buildLocalExecutionReadinessPrompt(input: {
  language: HumanLanguage;
  executionBias: ExecutionBias;
  engines: EngineConnection[];
  healthChecks?: SetupHealthCheckArtifact | null;
}): string | null {
  const snapshot = buildLocalReadinessSnapshot({
    engines: input.engines,
    healthChecks: input.healthChecks,
  });
  const readinessState = localExecutionReadinessState(snapshot);
  if (input.executionBias !== "prefer_local" || readinessState === "ready") {
    return null;
  }
  if (input.language === "de") {
    if (readinessState === "recovering") {
      return "Zeig mir, welche lokale Runtime oder welches Modell degradiert ist und wie wir es sicher wiederherstellen.";
    }
    if (readinessState === "installing") {
      return "Zeig mir, welcher lokale Setup-Schritt noch laeuft, bevor prefer local voll uebernehmen kann.";
    }
    if (readinessState === "configured") {
      return "Zeig mir, welcher lokale Teil nur konfiguriert ist und was noch verbunden werden muss.";
    }
    return "Zeig mir, was auf diesem Server noch installiert werden muss, damit prefer local wirklich greifen kann.";
  }
  if (input.language === "vi") {
    if (readinessState === "recovering") {
      return "Hay cho toi biet local runtime hoac model nao dang giam cap va cach phuc hoi no an toan.";
    }
    if (readinessState === "installing") {
      return "Hay cho toi biet buoc local setup nao van dang chay truoc khi prefer local co the tiep quan.";
    }
    if (readinessState === "configured") {
      return "Hay cho toi biet phan local nao moi chi duoc cau hinh va van con thieu ket noi gi.";
    }
    return "Hay cho toi biet con phai cai dat gi de prefer local thuc su co hieu luc tren server nay.";
  }
  if (readinessState === "recovering") {
    return "Show me which local runtime or model degraded and how to recover it safely.";
  }
  if (readinessState === "installing") {
    return "Show me which local setup step is still running before prefer local can take over.";
  }
  if (readinessState === "configured") {
    return "Show me which local runtime or model is only configured and what still has to connect.";
  }
  return "Show me what still has to be installed so prefer local can actually take effect on this server.";
}

export function buildOnboardingMessage(input: OnboardingMessageInput): string {
  const engineReady = input.primaryEngine?.status === "connected";
  const recoveryRisk =
    input.recovery?.status === "recovery_required"
      ? "recovery_required"
        : input.recovery?.status === "rollback_available"
          ? "rollback_available"
          : "healthy";
  const setupStatus = input.setup?.status || "running";
  const setupTitle = input.setup?.currentStepTitle;
  const setupEta = input.setup?.estimatedMinutesRemaining || 0;
  const setupPercent = input.setup?.percentComplete || 0;
  const installReadinessSummary = input.setup?.installReadiness.summary || null;
  const setupGlyphNarrative = buildSetupGlyphNarrative(input.language, input.setup);
  const localExecutionSummary = buildLocalExecutionSummary({
    language: input.language,
    executionBias: input.executionBias,
    engines: input.engines,
    healthChecks: input.healthChecks,
  });

  if (input.language === "de") {
    return [
      engineReady
        ? "ChipOS ist bereit und die primaere Engine ist verbunden."
        : "ChipOS laeuft, aber die primaere Engine ist nicht verbunden. Lokaler Fallback ist aktiv.",
      `Es gibt ${input.projectCount} bekannte Projekte und ${input.discoveredCount} weitere gefundene Server-Projekte.`,
      input.channelCount
        ? `Es gibt bereits ${input.channelCount} Kanal/Kanaele.`
        : "Es ist noch kein Kanal an ein Projekt gebunden.",
      recoveryRisk === "recovery_required"
        ? "Ein Wiederherstellungsfall braucht Aufmerksamkeit."
        : recoveryRisk === "rollback_available"
          ? "Ein Rollback-Ziel ist verfuegbar."
          : "Der Wiederherstellungsstatus ist stabil.",
      setupStatus === "completed"
        ? "Das Hintergrund-Setup ist abgeschlossen."
        : setupStatus === "paused"
          ? "Das Hintergrund-Setup ist pausiert und kann spaeter fortgesetzt werden."
        : setupStatus === "failed"
          ? "Das Hintergrund-Setup braucht Aufmerksamkeit und kann fortgesetzt werden."
          : `Das Hintergrund-Setup ist zu ${setupPercent}% fertig${
              setupTitle ? ` und arbeitet gerade an ${setupTitle}` : ""
            }. Etwa ${setupEta} Minuten bleiben.`,
      installReadinessSummary,
      setupGlyphNarrative,
      localExecutionSummary,
    ].join(" ");
  }

  if (input.language === "vi") {
    return [
      engineReady
        ? "ChipOS da san sang va engine chinh da ket noi."
        : "ChipOS dang chay nhung engine chinh chua ket noi. Che do local fallback dang duoc su dung.",
      `Hien co ${input.projectCount} project da duoc theo doi va ${input.discoveredCount} project khac duoc phat hien tren server.`,
      input.channelCount
        ? `Da co ${input.channelCount} kenh dang hoat dong.`
        : "Chua co kenh nao duoc gan vao project.",
      recoveryRisk === "recovery_required"
        ? "Trang thai recovery can duoc xem ngay."
        : recoveryRisk === "rollback_available"
          ? "Da co diem rollback san sang."
          : "Trang thai recovery hien dang on dinh.",
      setupStatus === "completed"
        ? "Background setup da hoan tat."
        : setupStatus === "paused"
          ? "Background setup dang tam dung va co the tiep tuc sau."
        : setupStatus === "failed"
          ? "Background setup dang can duoc xem va co the tiep tuc lai."
          : `Background setup da hoan thanh ${setupPercent}%${
              setupTitle ? ` va hien dang xu ly ${setupTitle}` : ""
            }. Con khoang ${setupEta} phut.`,
      installReadinessSummary,
      setupGlyphNarrative,
      localExecutionSummary,
    ].join(" ");
  }

  return [
    engineReady
      ? "ChipOS is ready and the primary engine is connected."
      : "ChipOS is running, but the primary engine is not connected. Local fallback is active.",
    `There are ${input.projectCount} tracked projects and ${input.discoveredCount} additional server projects detected.`,
    input.channelCount
      ? `There are already ${input.channelCount} channel(s) available.`
      : "No channel is bound to a project yet.",
    recoveryRisk === "recovery_required"
      ? "Recovery needs attention."
      : recoveryRisk === "rollback_available"
        ? "A rollback target is available."
        : "Recovery state is healthy.",
    setupStatus === "completed"
      ? "Background setup is complete."
      : setupStatus === "paused"
        ? "Background setup is paused and can be resumed later."
      : setupStatus === "failed"
        ? "Background setup needs attention and can be resumed."
        : `Background setup is ${setupPercent}% complete${
            setupTitle ? ` and is currently working on ${setupTitle}` : ""
          }. About ${setupEta} minutes remain.`,
    installReadinessSummary,
    setupGlyphNarrative,
    localExecutionSummary,
  ].join(" ");
}

export function buildLocalizedOnboardingAction(
  language: HumanLanguage,
  key: OnboardingNextAction["kind"]
): { title: string; detail: string } {
  if (language === "de") {
    if (key === "connect_engine") {
      return {
        title: "Engine verbinden",
        detail: "Verbinde Codex oder Claude, damit ChipOS nicht im lokalen Fallback bleiben muss.",
      };
    }
    if (key === "finish_local_setup") {
      return {
        title: "Lokales Setup abschliessen",
        detail: "Pruefe lokale Runtime und Modelle, damit prefer local in diesem Workspace wirklich uebernehmen kann.",
      };
    }
    if (key === "activate_project") {
      return {
        title: "Projekt aktivieren",
        detail: "Binde das Hauptprojekt an den General-Kanal, damit ChipOS direkt arbeiten kann.",
      };
    }
    if (key === "create_project") {
      return {
        title: "Projekt anlegen",
        detail: "Erstelle ein neues Projekt oder uebernimm ein gefundenes Server-Projekt.",
      };
    }
    if (key === "inspect_task") {
      return {
        title: "Aufgabe pruefen",
        detail: "Oeffne die verknuepfte Aufgabe, um Freigabe, Ergebnis oder Blocker direkt zu sehen.",
      };
    }
    if (key === "repair_local_path") {
      return {
        title: "Lokalen Pfad reparieren",
        detail: "Pruefe degradierten oder getrennten Local-fast-/Local-strong-Pfad, bevor lokale Ausfuehrung wieder uebernimmt.",
      };
    }
    if (key === "review_frontier") {
      return {
        title: "Frontier pruefen",
        detail: "Oeffne den aktiven Frontier-Workflow und pruefe Shard-Ergebnis, Merge-Vertrauen oder Fehler direkt.",
      };
    }
    if (key === "review_imported_skills") {
      return {
        title: "Importierte Skills pruefen",
        detail: "Pruefe importierte externe Skills und fuehre offene Adapter-Reviews fuer ChipOS aus.",
      };
    }
    if (key === "review_recovery") {
      return {
        title: "Recovery pruefen",
        detail: "Pruefe Rollback- oder Recovery-Status, bevor weitere Aenderungen live gehen.",
      };
    }
    if (key === "review_setup") {
      return {
        title: "Setup ansehen",
        detail: "Pruefe, welche Hintergrundschritte ChipOS gerade fuer diesen Workspace erledigt.",
      };
    }
    if (key === "review_starter_skills") {
      return {
        title: "Starter-Skills pruefen",
        detail: "Sieh dir die offiziellen Starter-Skills an, die ChipOS bereits fuer spaetere Freigabe vorbereitet hat.",
      };
    }
    if (key === "retry_frontier") {
      return {
        title: "Shard erneut versuchen",
        detail: "Versuche den fehlgeschlagenen Frontier-Shard erneut ueber den begrenzten ChipOS-Pfad.",
      };
    }
    if (key === "resume_frontier") {
      return {
        title: "Frontier fortsetzen",
        detail: "Setze einen pausierten Frontier-Workflow fort, damit ChipOS weitere begrenzte Shards sicher ausfuehren kann.",
      };
    }
    if (key === "run_frontier") {
      return {
        title: "Naechsten Shard starten",
        detail: "Lass ChipOS den naechsten begrenzten Frontier-Shard fuer diesen Workspace starten.",
      };
    }
    if (key === "retry_starter_skill") {
      return {
        title: "Starter-Skill erneut versuchen",
        detail: "Versuche die fehlgeschlagene Starter-Skill-Installation erneut ueber den sicheren ChipOS-Pfad.",
      };
    }
    if (key === "resume_setup") {
      return {
        title: "Setup fortsetzen",
        detail: "Setze das fehlgeschlagene Hintergrund-Setup fort und pruefe den letzten Fehler.",
      };
    }
    return {
      title: "Weiter im Chat",
      detail: "Der aktuelle Kanal ist bereit fuer die naechste Aufgabe.",
    };
  }

  if (language === "vi") {
    if (key === "connect_engine") {
      return {
        title: "Ket noi engine",
        detail: "Ket noi Codex hoac Claude de ChipOS khong phai chi dung local fallback.",
      };
    }
    if (key === "finish_local_setup") {
      return {
        title: "Hoan tat local setup",
        detail: "Xem local runtime va model de prefer local thuc su co the tiep quan trong workspace nay.",
      };
    }
    if (key === "activate_project") {
      return {
        title: "Kich hoat project",
        detail: "Gan project chinh vao kenh General de ChipOS co the lam viec ngay.",
      };
    }
    if (key === "create_project") {
      return {
        title: "Tao project",
        detail: "Tao project moi hoac nhan mot project da duoc phat hien tren server.",
      };
    }
    if (key === "inspect_task") {
      return {
        title: "Xem task",
        detail: "Mo task lien ket de xem phe duyet, ket qua hoac blocker hien tai.",
      };
    }
    if (key === "repair_local_path") {
      return {
        title: "Sua local path",
        detail: "Kiem tra local fast hoac local strong dang bi giam cap hay mat ket noi truoc khi local execution tiep tuc.",
      };
    }
    if (key === "review_frontier") {
      return {
        title: "Xem frontier",
        detail: "Mo workflow frontier hien tai de xem ket qua shard, do tin cay merge hoac loi.",
      };
    }
    if (key === "review_imported_skills") {
      return {
        title: "Xem imported skill",
        detail: "Kiem tra imported skill ben ngoai va chay cac adapter review con dang cho trong ChipOS.",
      };
    }
    if (key === "review_recovery") {
      return {
        title: "Kiem tra recovery",
        detail: "Xem lai trang thai rollback hoac recovery truoc khi tiep tuc thay doi live.",
      };
    }
    if (key === "review_setup") {
      return {
        title: "Xem setup",
        detail: "Kiem tra cac buoc background setup ma ChipOS dang thuc hien cho workspace nay.",
      };
    }
    if (key === "review_starter_skills") {
      return {
        title: "Xem starter skill",
        detail: "Xem cac starter skill chinh thuc ma ChipOS da chuan bi san cho viec phe duyet sau nay.",
      };
    }
    if (key === "retry_frontier") {
      return {
        title: "Thu lai shard",
        detail: "Thu lai shard frontier bi loi bang duong gioi han an toan cua ChipOS.",
      };
    }
    if (key === "resume_frontier") {
      return {
        title: "Tiep tuc frontier",
        detail: "Tiep tuc workflow frontier dang tam dung de ChipOS co the chay tiep cac shard gioi han mot cach an toan.",
      };
    }
    if (key === "run_frontier") {
      return {
        title: "Chay shard tiep theo",
        detail: "De ChipOS chay shard frontier gioi han tiep theo cho workspace nay.",
      };
    }
    if (key === "retry_starter_skill") {
      return {
        title: "Thu lai starter skill",
        detail: "Thu lai viec cai dat starter skill bi loi bang duong an toan cua ChipOS.",
      };
    }
    if (key === "resume_setup") {
      return {
        title: "Tiep tuc setup",
        detail: "Chay lai background setup bi loi va xem lai loi gan nhat.",
      };
    }
    return {
      title: "Tiep tuc trong chat",
      detail: "Kenh hien tai da san sang cho nhiem vu tiep theo.",
    };
  }

  if (key === "connect_engine") {
    return {
      title: "Choose compute path",
      detail: "Choose how ChipOS should think and run: Codex CLI, Claude CLI, API key, local model later, or human guidance.",
    };
  }
  if (key === "finish_local_setup") {
    return {
      title: "Finish local setup",
      detail: "Review the local runtime and model path so prefer local can actually take over in this workspace.",
    };
  }
  if (key === "activate_project") {
    return {
      title: "Activate project",
      detail: "Bind the main project to the General channel so ChipOS can work in the right context.",
    };
  }
  if (key === "create_project") {
    return {
      title: "Create project",
      detail: "Create a new project or adopt one of the server projects ChipOS detected.",
    };
  }
  if (key === "inspect_task") {
    return {
      title: "Inspect task",
      detail: "Open the linked task to review approval, output, or the current blocker directly.",
    };
  }
  if (key === "repair_local_path") {
    return {
      title: "Repair local path",
      detail: "Inspect the degraded or disconnected local runtime or model path before local execution takes over again.",
    };
  }
  if (key === "review_frontier") {
    return {
      title: "Review frontier",
      detail: "Open the active frontier workflow to inspect shard quality, merge confidence, or the current blocker.",
    };
  }
  if (key === "review_imported_skills") {
    return {
      title: "Review imported skills",
      detail: "Inspect imported external skills and run any pending ChipOS adapter reviews.",
    };
  }
  if (key === "review_recovery") {
    return {
      title: "Review recovery",
      detail: "Check rollback or recovery state before making more live changes.",
    };
  }
  if (key === "review_setup") {
    return {
      title: "Review setup",
      detail: "Inspect the background setup work ChipOS is still finishing for this workspace.",
    };
  }
  if (key === "review_starter_skills") {
    return {
      title: "Review starter skills",
      detail: "Inspect the official starter skills ChipOS has already prepared for later founder approval.",
    };
  }
  if (key === "retry_frontier") {
    return {
      title: "Retry shard",
      detail: "Retry the failed frontier shard through the bounded ChipOS frontier path.",
    };
  }
  if (key === "resume_frontier") {
    return {
      title: "Resume frontier",
      detail: "Resume a paused frontier workflow so ChipOS can continue bounded shard work safely.",
    };
  }
  if (key === "run_frontier") {
    return {
      title: "Run next shard",
      detail: "Let ChipOS dispatch the next bounded frontier shard for this workspace.",
    };
  }
  if (key === "retry_starter_skill") {
    return {
      title: "Retry starter skill",
      detail: "Retry the failed starter-skill installation through the safe ChipOS install path.",
    };
  }
  if (key === "resume_setup") {
    return {
      title: "Resume setup",
      detail: "Resume the failed background setup plan and review the latest error.",
    };
  }
  return {
    title: "Continue in chat",
    detail: "The current channel is ready for the next task.",
  };
}

export function buildOnboardingNextActions(input: {
  language: HumanLanguage;
  primaryEngine: EngineConnection | null;
  engines: EngineConnection[];
  executionBias: ExecutionBias;
  projects: ProjectRoot[];
  channels: Channel[];
  discoveredProjects: ProjectDiscoveryCandidate[];
  recovery: RecoveryState | null;
  setup: SetupGuidanceSummary | null;
  healthChecks?: SetupHealthCheckArtifact | null;
  starterSkillCount?: number;
  failedStarterSkillCount?: number;
  failedStarterSkillPackageId?: string;
  failedStarterSkillTitle?: string;
  retryFrontierId?: string;
  retryFrontierShardId?: string;
  pausedFrontierId?: string;
  reviewFrontierId?: string;
  reviewFrontierTitle?: string;
  reviewFrontierShardId?: string;
  reviewFrontierShardLabel?: string;
  reviewFrontierTaskId?: string;
  reviewFrontierNote?: string;
  runnableFrontierId?: string;
  pendingImportedSkillReviewCount?: number;
  blockedImportedSkillReviewCount?: number;
  reviewImportedSkillInstallationId?: string;
}): OnboardingNextAction[] {
  const actions: OnboardingNextAction[] = [];
  const localReadinessSnapshot = buildLocalReadinessSnapshot({
    engines: input.engines,
    healthChecks: input.healthChecks,
  });
  const localReadinessState = localExecutionReadinessState(localReadinessSnapshot);

  if (!input.primaryEngine || input.primaryEngine.status !== "connected") {
    actions.push({
      kind: "connect_engine",
      ...buildLocalizedOnboardingAction(input.language, "connect_engine"),
    });
  }

  if (input.recovery && input.recovery.status !== "healthy") {
    actions.push({
      kind: "review_recovery",
      ...buildLocalizedOnboardingAction(input.language, "review_recovery"),
    });
  }

  if (input.executionBias === "prefer_local" && localReadinessState === "recovering") {
    actions.push({
      kind: "repair_local_path",
      ...buildLocalizedOnboardingAction(input.language, "repair_local_path"),
    });
  } else if (
    input.executionBias === "prefer_local" &&
    (localReadinessState === "installing" ||
      localReadinessState === "configured" ||
      localReadinessState === "missing")
  ) {
    actions.push({
      kind: "finish_local_setup",
      ...buildLocalizedOnboardingAction(input.language, "finish_local_setup"),
    });
  }

  if (input.setup?.status === "failed" || input.setup?.status === "paused") {
    actions.push({
      kind: "resume_setup",
      ...buildLocalizedOnboardingAction(input.language, "resume_setup"),
    });
  } else if (input.setup && input.setup.status !== "completed") {
    actions.push({
      kind: "review_setup",
      ...buildLocalizedOnboardingAction(input.language, "review_setup"),
    });
  } else if ((input.failedStarterSkillCount || 0) > 0 && input.failedStarterSkillPackageId) {
    actions.push({
      kind: "retry_starter_skill",
      packageId: input.failedStarterSkillPackageId,
      packageTitle: input.failedStarterSkillTitle,
      ...buildLocalizedOnboardingAction(input.language, "retry_starter_skill"),
    });
  } else if ((input.starterSkillCount || 0) > 0) {
    actions.push({
      kind: "review_starter_skills",
      ...buildLocalizedOnboardingAction(input.language, "review_starter_skills"),
    });
  }

  if ((input.blockedImportedSkillReviewCount || 0) > 0 || (input.pendingImportedSkillReviewCount || 0) > 0) {
    actions.push({
      kind: "review_imported_skills",
      installationId: input.reviewImportedSkillInstallationId,
      ...buildLocalizedOnboardingAction(input.language, "review_imported_skills"),
    });
  }

  if (input.retryFrontierId && input.retryFrontierShardId) {
    actions.push({
      kind: "retry_frontier",
      frontierId: input.retryFrontierId,
      frontierShardId: input.retryFrontierShardId,
      ...buildLocalizedOnboardingAction(input.language, "retry_frontier"),
    });
  } else if (input.pausedFrontierId) {
    actions.push({
      kind: "resume_frontier",
      frontierId: input.pausedFrontierId,
      ...buildLocalizedOnboardingAction(input.language, "resume_frontier"),
    });
  } else if (input.reviewFrontierId) {
    const action = buildLocalizedOnboardingAction(input.language, "review_frontier");
    actions.push({
      kind: "review_frontier",
      frontierId: input.reviewFrontierId,
      frontierTitle: input.reviewFrontierTitle,
      frontierShardId: input.reviewFrontierShardId,
      frontierShardLabel: input.reviewFrontierShardLabel,
      frontierReviewNote: input.reviewFrontierNote,
      taskId: input.reviewFrontierTaskId,
      ...decorateFrontierReviewAction(
        input.language,
        action,
        input.reviewFrontierShardLabel,
        input.reviewFrontierNote
      ),
    });
  } else if (input.runnableFrontierId) {
    actions.push({
      kind: "run_frontier",
      frontierId: input.runnableFrontierId,
      ...buildLocalizedOnboardingAction(input.language, "run_frontier"),
    });
  }

  if (!input.channels.length && input.projects.length) {
    actions.push({
      kind: "activate_project",
      projectId: input.projects[0]?.projectId,
      ...buildLocalizedOnboardingAction(input.language, "activate_project"),
    });
  } else if (!input.projects.length) {
    actions.push({
      kind: "create_project",
      candidateId: input.discoveredProjects[0]?.candidateId,
      rootPath: input.discoveredProjects[0]?.rootPath,
      ...buildLocalizedOnboardingAction(input.language, "create_project"),
    });
  } else {
    actions.push({
      kind: "continue_chat",
      channelId: input.channels[0]?.channelId,
      ...buildLocalizedOnboardingAction(input.language, "continue_chat"),
    });
  }

  return actions.slice(0, 4);
}

function decorateFrontierReviewAction(
  language: HumanLanguage,
  action: { title: string; detail: string },
  shardLabel?: string,
  reviewNote?: string
): { title: string; detail: string } {
  const detailParts = [action.detail];
  if (shardLabel) {
    if (language === "de") {
      detailParts.push(`Betroffener Shard: ${shardLabel}.`);
    } else if (language === "vi") {
      detailParts.push(`Shard can xem: ${shardLabel}.`);
    } else {
      detailParts.push(`Target shard: ${shardLabel}.`);
    }
  }
  if (reviewNote) {
    if (language === "de") {
      detailParts.push(`Gruender-Notiz: ${reviewNote}`);
    } else if (language === "vi") {
      detailParts.push(`Ghi chu cua founder: ${reviewNote}`);
    } else {
      detailParts.push(`Founder note: ${reviewNote}`);
    }
  }
  return {
    ...action,
    detail: detailParts.join(" "),
  };
}

export function buildChatSessionWarnings(input: {
  language: HumanLanguage;
  operatingMode: OperatingMode;
  primaryEngine: EngineConnection | null;
  engines: EngineConnection[];
  executionBias: ExecutionBias;
  recovery: RecoveryState | null;
  channel: Channel | null;
  project: ProjectRoot | null;
  setup: SetupGuidanceSummary | null;
  healthChecks?: SetupHealthCheckArtifact | null;
  failedStarterSkillCount?: number;
  pendingImportedSkillReviewCount?: number;
  blockedImportedSkillReviewCount?: number;
}): string[] {
  const warnings: string[] = [];

  if (input.operatingMode === "local_fallback") {
    if (input.language === "de") {
      warnings.push("Die primaere Engine ist nicht verfuegbar. ChipOS arbeitet im local fallback.");
    } else if (input.language === "vi") {
      warnings.push("Engine chinh hien khong kha dung. ChipOS dang chay trong che do local fallback.");
    } else {
      warnings.push("The primary engine is unavailable. ChipOS is running in local fallback mode.");
    }
  } else if (input.primaryEngine?.status === "degraded") {
    if (input.language === "de") {
      warnings.push("Die primaere Engine ist verbunden, aber degradiert.");
    } else if (input.language === "vi") {
      warnings.push("Engine chinh da ket noi nhung dang o trang thai giam cap.");
    } else {
      warnings.push("The primary engine is connected, but currently degraded.");
    }
  }

  const localExecutionWarning = buildLocalExecutionReadinessWarning({
    language: input.language,
    executionBias: input.executionBias,
    engines: input.engines,
    healthChecks: input.healthChecks,
  });
  if (localExecutionWarning) {
    warnings.push(localExecutionWarning);
  }

  if (input.recovery?.status === "recovery_required") {
    if (input.language === "de") {
      warnings.push("Recovery braucht Aufmerksamkeit, bevor weitere Live-Aenderungen gemacht werden.");
    } else if (input.language === "vi") {
      warnings.push("Can xem recovery truoc khi tiep tuc thay doi live.");
    } else {
      warnings.push("Recovery needs attention before more live changes are made.");
    }
  } else if (input.recovery?.status === "rollback_available") {
    if (input.language === "de") {
      warnings.push("Ein Rollback-Ziel ist verfuegbar, falls die letzte Live-Aenderung rueckgaengig gemacht werden muss.");
    } else if (input.language === "vi") {
      warnings.push("Da co diem rollback san sang neu can quay lui thay doi live gan day.");
    } else {
      warnings.push("A rollback target is available if the latest live change needs to be reverted.");
    }
  }

  if (!input.channel || !input.project) {
    if (input.language === "de") {
      warnings.push("Es gibt noch keinen aktiven General-Kanal mit gebundenem Projekt.");
    } else if (input.language === "vi") {
      warnings.push("Hien chua co kenh General nao duoc gan vao project dang hoat dong.");
    } else {
      warnings.push("There is not yet an active General channel bound to a working project.");
    }
  }

  if (input.setup?.status === "failed") {
    if (input.language === "de") {
      warnings.push("Das Hintergrund-Setup ist fehlgeschlagen und sollte vor dem weiteren Ausbau fortgesetzt werden.");
    } else if (input.language === "vi") {
      warnings.push("Background setup da loi va nen duoc tiep tuc truoc khi mo rong them.");
    } else {
      warnings.push("Background setup has failed and should be resumed before more expansion work continues.");
    }
  } else if (input.setup?.status === "paused") {
    if (input.language === "de") {
      warnings.push("Das Hintergrund-Setup ist pausiert. ChipOS fuehrt keine weiteren Setup-Schritte aus, bis es fortgesetzt wird.");
    } else if (input.language === "vi") {
      warnings.push("Background setup dang tam dung. ChipOS se khong chay them buoc setup nao cho den khi duoc tiep tuc.");
    } else {
      warnings.push("Background setup is paused. ChipOS will not run more setup steps until it is resumed.");
    }
  }

  if (input.healthChecks && !input.healthChecks.gitAvailable) {
    if (input.language === "de") {
      warnings.push("Git ist auf diesem Server noch nicht bereit. Einige Repo-Workflows bleiben eingeschraenkt.");
    } else if (input.language === "vi") {
      warnings.push("Git hien chua san sang tren server nay. Mot so workflow repo van bi gioi han.");
    } else {
      warnings.push("Git is not ready on this server yet, so some repo workflows remain limited.");
    }
  }

  if (input.healthChecks && !input.healthChecks.localRuntimeAvailable) {
    if (input.language === "de") {
      warnings.push("Die lokale Runtime ist noch nicht bereit. Tieferer privater Fallback bleibt vorerst eingeschraenkt.");
    } else if (input.language === "vi") {
      warnings.push("Local runtime hien chua san sang. Kha nang private fallback sau hon tam thoi van bi gioi han.");
    } else {
      warnings.push("The local runtime is not ready yet, so deeper private fallback work is still limited.");
    }
  }

  if ((input.failedStarterSkillCount || 0) > 0) {
    if (input.language === "de") {
      warnings.push("Mindestens ein Starter-Skill konnte nicht installiert werden und sollte geprueft werden.");
    } else if (input.language === "vi") {
      warnings.push("Co it nhat mot starter skill khong cai dat duoc va can duoc xem lai.");
    } else {
      warnings.push("At least one starter skill install failed and should be reviewed.");
    }
  }

  if ((input.blockedImportedSkillReviewCount || 0) > 0) {
    if (input.language === "de") {
      warnings.push("Mindestens ein importierter Skill wurde im Adapter-Review blockiert und braucht Aufmerksamkeit.");
    } else if (input.language === "vi") {
      warnings.push("Co it nhat mot imported skill da bi chan trong adapter review va can duoc xem lai.");
    } else {
      warnings.push("At least one imported skill was blocked by adapter review and needs attention.");
    }
  } else if ((input.pendingImportedSkillReviewCount || 0) > 0) {
    if (input.language === "de") {
      warnings.push("Es gibt importierte Skills, die noch auf ein ChipOS-Adapter-Review warten.");
    } else if (input.language === "vi") {
      warnings.push("Van con imported skill dang cho ChipOS adapter review.");
    } else {
      warnings.push("There are imported skills waiting for ChipOS adapter review.");
    }
  }

  return warnings.slice(0, 4);
}

function compactGuidancePrompts(base: string[], extras: Array<string | null | undefined>): string[] {
  const filteredExtras = extras.filter(Boolean) as string[];
  if (!filteredExtras.length) {
    return base.slice(0, 4);
  }
  const keepBase = Math.max(0, 4 - filteredExtras.length);
  return [...base.slice(0, keepBase), ...filteredExtras].slice(0, 4);
}

export function buildChatSessionPrompts(input: {
  language: HumanLanguage;
  channel: Channel | null;
  project: ProjectRoot | null;
  discoveredProjects: ProjectDiscoveryCandidate[];
  operatingMode: OperatingMode;
  engines: EngineConnection[];
  executionBias: ExecutionBias;
  recovery: RecoveryState | null;
  setup: SetupGuidanceSummary | null;
  healthChecks?: SetupHealthCheckArtifact | null;
  starterSkillCount?: number;
  failedStarterSkillCount?: number;
}): string[] {
  const localExecutionPrompt = buildLocalExecutionReadinessPrompt({
    language: input.language,
    executionBias: input.executionBias,
    engines: input.engines,
    healthChecks: input.healthChecks,
  });
  const setupPrompt =
    input.setup?.status === "failed"
      ? input.language === "de"
        ? "Zeig mir, warum das Hintergrund-Setup fehlgeschlagen ist und wie wir es sicher fortsetzen."
        : input.language === "vi"
          ? "Hay cho toi biet vi sao background setup bi loi va cach tiep tuc no an toan."
          : "Show me why background setup failed and how we can resume it safely."
      : input.setup?.status === "paused"
        ? input.language === "de"
          ? "Zeig mir, was im pausierten Hintergrund-Setup als naechstes ansteht und ob wir es fortsetzen sollten."
          : input.language === "vi"
            ? "Hay cho toi biet buoc tiep theo cua background setup dang tam dung va co nen tiep tuc khong."
            : "Show me what the paused background setup would do next and whether we should resume it."
      : input.setup && input.setup.status !== "completed"
        ? input.language === "de"
          ? "Zeig mir, welche Hintergrundschritte ChipOS gerade noch fertigstellt."
          : input.language === "vi"
            ? "Hay cho toi biet ChipOS dang hoan thanh nhung buoc background nao."
            : "Show me which background setup steps ChipOS is still finishing."
        : null;
  const starterSkillPrompt =
    (input.starterSkillCount || 0) > 0
      ? input.language === "de"
        ? "Zeig mir die offiziellen Starter-Skills, die ChipOS schon fuer spaetere Freigabe vorbereitet hat."
        : input.language === "vi"
          ? "Hay cho toi xem cac starter skill chinh thuc ma ChipOS da chuan bi san cho viec phe duyet sau."
          : "Show me the official starter skills ChipOS has already prepared for later approval."
      : null;
  const starterSkillFailurePrompt =
    (input.failedStarterSkillCount || 0) > 0
      ? input.language === "de"
        ? "Zeig mir, warum ein Starter-Skill fehlgeschlagen ist und ob wir ihn sicher erneut versuchen sollten."
        : input.language === "vi"
          ? "Hay cho toi biet vi sao mot starter skill bi loi va co nen thu cai dat lai an toan khong."
          : "Show me why a starter skill install failed and whether we should retry it safely."
      : null;

  if (!input.project) {
    if (input.discoveredProjects.length) {
      const candidate = input.discoveredProjects[0];
      if (input.language === "de") {
        return compactGuidancePrompts([
          "Zeig mir die gefundenen Server-Projekte und hilf mir, eines fuer General auszuwaehlen.",
          `Uebernimm das Projekt unter ${candidate.rootPath} und binde es an General.`,
          "Erklaere mir zuerst kurz, was ChipOS auf diesem Server schon fuer mich tun kann.",
        ], [starterSkillPrompt, starterSkillFailurePrompt, setupPrompt, localExecutionPrompt]);
      }
      if (input.language === "vi") {
        return compactGuidancePrompts([
          "Hay cho toi xem cac project ChipOS vua tim thay tren server va giup toi chon mot project cho General.",
          `Hay nhan project tai ${candidate.rootPath} va gan no vao kenh General.`,
          "Truoc tien, hay giai thich ngan gon ChipOS co the lam gi cho toi tren server nay.",
        ], [starterSkillPrompt, starterSkillFailurePrompt, setupPrompt, localExecutionPrompt]);
      }
      return compactGuidancePrompts([
        "Show me the server projects ChipOS found and help me choose one for the General channel.",
        `Adopt the project at ${candidate.rootPath} and bind it to General.`,
        "First, explain briefly what ChipOS can already do for me on this server.",
      ], [starterSkillPrompt, starterSkillFailurePrompt, setupPrompt, localExecutionPrompt]);
    }

    if (input.language === "de") {
      return compactGuidancePrompts([
        "Lege ein neues Projekt auf diesem Server an und erklaere mir den naechsten sicheren Schritt.",
        "Zeig mir zuerst, welche Faehigkeiten ChipOS schon eingebaut hat.",
        "Hilf mir, den ersten sinnvollen Arbeitsbereich fuer meine Firma aufzusetzen.",
      ], [starterSkillPrompt, starterSkillFailurePrompt, setupPrompt, localExecutionPrompt]);
    }
    if (input.language === "vi") {
      return compactGuidancePrompts([
        "Hay tao cho toi mot project moi tren server nay va giai thich buoc an toan tiep theo.",
        "Truoc tien, hay cho toi biet ChipOS da co san nhung kha nang gi.",
        "Hay giup toi thiet lap khong gian lam viec dau tien phu hop cho cong ty.",
      ], [starterSkillPrompt, starterSkillFailurePrompt, setupPrompt, localExecutionPrompt]);
    }
    return compactGuidancePrompts([
      "Create a new project on this server and explain the safest next step.",
      "First, show me which capabilities ChipOS already has built in.",
      "Help me set up the first useful workspace for my company.",
    ], [starterSkillPrompt, starterSkillFailurePrompt, setupPrompt, localExecutionPrompt]);
  }

  const projectLabel = input.project.label || input.project.rootPath;
  const channelName = input.channel?.name || "General";

  if (input.language === "de") {
    return compactGuidancePrompts([
      `Erklaere mir das aktive Projekt ${projectLabel} im Kanal ${channelName} und zeig mir den naechsten sicheren Schritt.`,
      `Pruefe ${projectLabel} und sage mir, welche Aenderung ChipOS an sich selbst als naechstes bauen sollte.`,
      input.operatingMode === "local_fallback"
        ? "Arbeite vorerst lokal weiter und erklaere klar, was im fallback gerade eingeschraenkt ist."
        : "Nutze die verbundene primaere Engine und schlage die naechste sinnvolle Verbesserung vor.",
      input.recovery?.status === "rollback_available"
        ? "Pruefe die letzte Live-Aenderung und sage mir, ob ein Rollback sinnvoll ist."
        : "Zeig mir die naechste sichere Aufgabe, die wir jetzt direkt aus dem Chat erledigen koennen.",
    ], [starterSkillPrompt, starterSkillFailurePrompt, setupPrompt, localExecutionPrompt]);
  }

  if (input.language === "vi") {
    return compactGuidancePrompts([
      `Hay giai thich project dang hoat dong ${projectLabel} trong kenh ${channelName} va chi ra buoc an toan tiep theo.`,
      `Hay xem ${projectLabel} va cho toi biet ChipOS nen tu nang cap dieu gi tiep theo.`,
      input.operatingMode === "local_fallback"
        ? "Tam thoi hay lam viec bang local fallback va giai thich ro nhung gioi han hien tai."
        : "Hay dung engine chinh da ket noi va de xuat cai tien hop ly tiep theo.",
      input.recovery?.status === "rollback_available"
        ? "Hay xem lai thay doi live gan nhat va cho toi biet co nen rollback khong."
        : "Hay cho toi nhiem vu an toan tiep theo co the lam ngay tu chat nay.",
    ], [starterSkillPrompt, starterSkillFailurePrompt, setupPrompt, localExecutionPrompt]);
  }

  return compactGuidancePrompts([
    `Explain the active project ${projectLabel} in the ${channelName} channel and show me the safest next step.`,
    `Review ${projectLabel} and tell me what capability ChipOS should add to itself next.`,
    input.operatingMode === "local_fallback"
      ? "Keep working in local fallback for now and explain clearly what is currently limited."
      : "Use the connected primary engine and suggest the next sensible improvement.",
    input.recovery?.status === "rollback_available"
      ? "Review the latest live change and tell me whether a rollback is needed."
      : "Show me the next safe task we can do directly from this chat.",
  ], [starterSkillPrompt, starterSkillFailurePrompt, setupPrompt, localExecutionPrompt]);
}
