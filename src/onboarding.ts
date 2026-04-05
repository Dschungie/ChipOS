import type {
  Channel,
  EngineConnection,
  OnboardingNextAction,
  ProjectDiscoveryCandidate,
  ProjectRoot,
  RecoveryState,
  HumanLanguage,
  OperatingMode,
  SetupHealthCheckArtifact,
  SetupGuidanceSummary,
} from "./contracts.js";

interface OnboardingMessageInput {
  language: HumanLanguage;
  operatingMode: OperatingMode;
  primaryEngine: EngineConnection | null;
  projectCount: number;
  channelCount: number;
  discoveredCount: number;
  recovery: RecoveryState | null;
  setup: SetupGuidanceSummary | null;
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
    if (key === "review_frontier") {
      return {
        title: "Frontier pruefen",
        detail: "Oeffne den aktiven Frontier-Workflow und pruefe Shard-Ergebnis, Merge-Vertrauen oder Fehler direkt.",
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
    if (key === "review_frontier") {
      return {
        title: "Xem frontier",
        detail: "Mo workflow frontier hien tai de xem ket qua shard, do tin cay merge hoac loi.",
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
      title: "Connect engine",
      detail: "Reconnect Codex or Claude so ChipOS does not stay in local fallback mode.",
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
  if (key === "review_frontier") {
    return {
      title: "Review frontier",
      detail: "Open the active frontier workflow to inspect shard quality, merge confidence, or the current blocker.",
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
  projects: ProjectRoot[];
  channels: Channel[];
  discoveredProjects: ProjectDiscoveryCandidate[];
  recovery: RecoveryState | null;
  setup: SetupGuidanceSummary | null;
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
}): OnboardingNextAction[] {
  const actions: OnboardingNextAction[] = [];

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
  recovery: RecoveryState | null;
  channel: Channel | null;
  project: ProjectRoot | null;
  setup: SetupGuidanceSummary | null;
  healthChecks?: SetupHealthCheckArtifact | null;
  failedStarterSkillCount?: number;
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
  recovery: RecoveryState | null;
  setup: SetupGuidanceSummary | null;
  starterSkillCount?: number;
  failedStarterSkillCount?: number;
}): string[] {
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
        ], [starterSkillPrompt, starterSkillFailurePrompt, setupPrompt]);
      }
      if (input.language === "vi") {
        return compactGuidancePrompts([
          "Hay cho toi xem cac project ChipOS vua tim thay tren server va giup toi chon mot project cho General.",
          `Hay nhan project tai ${candidate.rootPath} va gan no vao kenh General.`,
          "Truoc tien, hay giai thich ngan gon ChipOS co the lam gi cho toi tren server nay.",
        ], [starterSkillPrompt, starterSkillFailurePrompt, setupPrompt]);
      }
      return compactGuidancePrompts([
        "Show me the server projects ChipOS found and help me choose one for the General channel.",
        `Adopt the project at ${candidate.rootPath} and bind it to General.`,
        "First, explain briefly what ChipOS can already do for me on this server.",
      ], [starterSkillPrompt, starterSkillFailurePrompt, setupPrompt]);
    }

    if (input.language === "de") {
      return compactGuidancePrompts([
        "Lege ein neues Projekt auf diesem Server an und erklaere mir den naechsten sicheren Schritt.",
        "Zeig mir zuerst, welche Faehigkeiten ChipOS schon eingebaut hat.",
        "Hilf mir, den ersten sinnvollen Arbeitsbereich fuer meine Firma aufzusetzen.",
      ], [starterSkillPrompt, starterSkillFailurePrompt, setupPrompt]);
    }
    if (input.language === "vi") {
      return compactGuidancePrompts([
        "Hay tao cho toi mot project moi tren server nay va giai thich buoc an toan tiep theo.",
        "Truoc tien, hay cho toi biet ChipOS da co san nhung kha nang gi.",
        "Hay giup toi thiet lap khong gian lam viec dau tien phu hop cho cong ty.",
      ], [starterSkillPrompt, starterSkillFailurePrompt, setupPrompt]);
    }
    return compactGuidancePrompts([
      "Create a new project on this server and explain the safest next step.",
      "First, show me which capabilities ChipOS already has built in.",
      "Help me set up the first useful workspace for my company.",
    ], [starterSkillPrompt, starterSkillFailurePrompt, setupPrompt]);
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
    ], [starterSkillPrompt, starterSkillFailurePrompt, setupPrompt]);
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
    ], [starterSkillPrompt, starterSkillFailurePrompt, setupPrompt]);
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
  ], [starterSkillPrompt, starterSkillFailurePrompt, setupPrompt]);
}
