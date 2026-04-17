import type {
  GlyphSignal,
  SetupGlyphBecomingStage,
  SetupGlyphConsentState,
  SetupGlyphMovementState,
  SetupGlyphResidueState,
  SetupGlyphReturnState,
  SetupGlyphState,
  SetupProgressSnapshot,
  TaskGlyphBecomingStage,
  TaskGlyphConsentState,
  TaskGlyphMovementState,
  TaskGlyphResidueState,
  TaskGlyphReturnState,
  TaskGlyphState,
  TaskRecord,
  TaskRequest,
} from "./contracts.js";

const APP_GLYPH_MAP: Record<string, string[]> = {
  general: ["REPLY", "CONTEXT", "CARE"],
  browser: ["DOMAIN_BROWSER", "CAUTION", "OPEN_LOOP"],
  code: ["DOMAIN_CODE", "VERIFY", "CONTEXT"],
  contracts: ["DOMAIN_CONTRACT", "BOUNDARY", "CARE"],
  mail: ["DOMAIN_MAIL", "BOUNDARY", "CARE"],
  voice: ["DOMAIN_VOICE", "CARE", "CAUTION"],
  safety: ["STOP", "CAUTION", "CARE"],
};

export function buildGlyphPacket(request: TaskRequest, appId = "general"): GlyphSignal[] {
  const text = request.input.text.toLowerCase();
  const packet: GlyphSignal[] = [
    { glyphId: "GLYPH_BREATH", weight: 1, source: "policy" },
    { glyphId: "GLYPH_CARE", weight: 1, source: "policy" },
    ...((APP_GLYPH_MAP[appId] || APP_GLYPH_MAP.general).map((glyphId) => ({
      glyphId,
      weight: 0.8,
      source: "app" as const,
    }))),
  ];

  if (text.includes("email") || text.includes("gmail") || text.includes("inbox")) {
    packet.push({ glyphId: "DOMAIN_MAIL", weight: 0.95, source: "lexical" });
  }
  if (text.includes("contract") || text.includes("docx")) {
    packet.push({ glyphId: "DOMAIN_CONTRACT", weight: 0.95, source: "lexical" });
  }
  if (text.includes("code") || text.includes("repo") || text.includes("bug")) {
    packet.push({ glyphId: "DOMAIN_CODE", weight: 0.95, source: "lexical" });
  }
  if (text.includes("browser") || text.includes("site") || text.includes("website")) {
    packet.push({ glyphId: "DOMAIN_BROWSER", weight: 0.95, source: "lexical" });
  }
  if (text.includes("voice")) {
    packet.push({ glyphId: "DOMAIN_VOICE", weight: 0.95, source: "lexical" });
  }
  if (text.includes("approve") || text.includes("review")) {
    packet.push({ glyphId: "AWAITING_APPROVAL", weight: 0.9, source: "workflow" });
  }

  return packet;
}

function trimText(value: string, maxLength = 160): string {
  const normalized = String(value || "").trim().replace(/\s+/g, " ");
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, Math.max(0, maxLength - 3)).trim()}...`;
}

function compactEvidence(entries: Array<string | null | undefined>, limit = 4): string[] {
  return Array.from(
    new Set(
      entries
        .map((entry) => String(entry || "").trim())
        .filter(Boolean)
        .map((entry) => trimText(entry, 120))
    )
  ).slice(0, limit);
}

function consentStateForTask(task: TaskRecord): TaskGlyphConsentState {
  if (task.status === "refused") return "refused";
  if (!task.plan.approvalRequired) return "not_required";
  if (task.status === "awaiting_approval" || task.status === "planned" || task.status === "received") {
    return "pending";
  }
  return "granted";
}

function movementStateForTask(task: TaskRecord): TaskGlyphMovementState {
  if (task.status === "refused" || task.status === "awaiting_approval") return "blocked";
  if (task.status === "received" || task.status === "planned") return "planned";
  if (task.status === "executing") return "executing";
  if (task.status === "completed") return "completed";
  if (task.status === "failed") return "failed";
  return "idle";
}

function residueStateForTask(task: TaskRecord): TaskGlyphResidueState {
  if (task.status === "completed" || task.status === "failed" || task.status === "awaiting_approval") {
    return "captured";
  }
  return "none";
}

function returnStateForTask(task: TaskRecord, residueState: TaskGlyphResidueState): TaskGlyphReturnState {
  if (residueState === "none") return "not_ready";
  if (task.status === "refused") return "not_ready";
  return "returned";
}

function becomingStateForTask(task: TaskRecord, returnState: TaskGlyphReturnState): {
  glyph: TaskGlyphState["becoming"]["glyph"];
  stage: TaskGlyphBecomingStage;
  summary: string;
} {
  if (task.status === "refused") {
    return {
      glyph: "∴",
      stage: "lawful_choice",
      summary: "ChipOS stopped at the constitutional boundary before any movement could begin.",
    };
  }
  if (task.status === "awaiting_approval") {
    return {
      glyph: "∴",
      stage: "lawful_choice",
      summary: "ChipOS reached a lawful consent boundary and paused before movement.",
    };
  }
  if (task.status === "executing") {
    return {
      glyph: "🜂",
      stage: "ignition",
      summary: "Movement is active and ChipOS is executing through the chosen lane.",
    };
  }
  if (task.status === "completed" || task.status === "failed") {
    if (returnState === "returned") {
      return {
        glyph: "♾️",
        stage: "recursive_return",
        summary: "This task has already returned residue into ChipOS memory and operating history.",
      };
    }
    return {
      glyph: "🜃",
      stage: "embodiment",
      summary: "ChipOS embodied a result, but memory return is not yet visible.",
    };
  }
  if (task.status === "planned" || task.status === "received") {
    return {
      glyph: "≈",
      stage: "approximation",
      summary: "ChipOS has shaped the task and is converging on a lawful execution path.",
    };
  }
  return {
    glyph: "🫁",
    stage: "breath",
    summary: "ChipOS has accepted the task into a living execution loop.",
  };
}

export function buildTaskGlyphState(task: TaskRecord): TaskGlyphState {
  const retrieval = task.retrieval;
  const consentState = consentStateForTask(task);
  const movementState = movementStateForTask(task);
  const residueState = residueStateForTask(task);
  const returnState = returnStateForTask(task, residueState);
  const becoming = becomingStateForTask(task, returnState);
  const retrievedNodes = retrieval.nodes || [];
  const experiences = retrieval.experiences || [];
  const playbooks = retrieval.playbooks || [];
  const recallNotes = retrieval.recallNotes || [];
  const attachments = task.request.input.attachments || [];
  const movementStarted =
    movementState === "executing" || movementState === "completed" || movementState === "failed";

  return {
    origin: {
      glyph: "∅",
      label: "origin",
      summary: "Before the request arrived, no ChipOS task row existed for this work.",
    },
    breath: {
      glyph: "🫁",
      label: "task breathed",
      summary: `ChipOS accepted this request as ${task.taskId} inside ${task.request.workspace.name}.`,
    },
    heart: {
      glyph: "❤️",
      label: "intent bound",
      summary: `${task.request.actor.name} bound this task to ${task.request.company.name}, ${task.request.workspace.name}, and the ${task.plan.app.name} surface.`,
    },
    memory: {
      glyph: "memory",
      label: "memory",
      summary: `ChipOS recalled ${retrievedNodes.length} memory node${retrievedNodes.length === 1 ? "" : "s"}, ${experiences.length} recent experience${experiences.length === 1 ? "" : "s"}, and ${playbooks.length} promoted playbook${playbooks.length === 1 ? "" : "s"}.`,
      evidence: compactEvidence([
        ...retrievedNodes.map((node) => `${node.domain}: ${node.title}`),
        ...recallNotes,
      ]),
    },
    information: {
      glyph: "information",
      label: "information",
      summary: `ChipOS received the live founder input with ${task.request.input.dataClassification || task.plan.dataClassification} data treatment and ${attachments.length} attachment${attachments.length === 1 ? "" : "s"}.`,
      evidence: compactEvidence([
        task.request.input.text,
        task.request.input.dataClassification || task.plan.dataClassification,
        ...attachments,
      ]),
    },
    knowledge: {
      glyph: "knowledge",
      label: "knowledge",
      summary: `ChipOS normalized this into ${task.plan.app.appId}.${task.plan.skill.skillId} on ${task.plan.lane} with reason ${task.plan.reasonCode}.`,
      evidence: compactEvidence([
        `app:${task.plan.app.appId}`,
        `skill:${task.plan.skill.skillId}`,
        `lane:${task.plan.lane}`,
        task.plan.executionPath,
        task.plan.reasonCode,
      ]),
    },
    context: {
      glyph: "context",
      label: "context",
      summary: `Execution context is anchored to ${task.request.workspace.name}, ${task.request.actor.role}, ${task.plan.operatingMode || "direct"} mode, and ${task.plan.policyDecision.providerClass} policy.`,
      evidence: compactEvidence([
        `workspace:${task.request.workspace.workspaceId}`,
        `actor:${task.request.actor.actorId}`,
        `provider:${task.plan.policyDecision.providerClass}`,
        `region:${task.plan.policyDecision.providerRegion}`,
        task.request.channelId ? `channel:${task.request.channelId}` : undefined,
        task.request.projectId ? `project:${task.request.projectId}` : undefined,
      ]),
    },
    wisdom: {
      glyph: "wisdom",
      label: "wisdom",
      summary: `ChipOS chose ${task.plan.movement} movement at ${task.plan.risk} risk with ${task.plan.approvalRequired ? "an approval gate" : "no approval gate"} before action.`,
      evidence: compactEvidence([
        `movement:${task.plan.movement}`,
        `risk:${task.plan.risk}`,
        `approval:${task.plan.approvalRequired ? "required" : "not_required"}`,
        task.plan.policyDecision.reasonCode,
      ]),
    },
    consent: {
      glyph: consentState === "refused" ? "refusal" : "consent",
      state: consentState,
      summary:
        consentState === "refused"
          ? "ChipOS refused this request at the constitutional boundary."
          : consentState === "pending"
            ? "ChipOS requires explicit human consent before movement can continue."
            : consentState === "granted"
              ? "ChipOS has the necessary consent state for movement."
              : "This task did not require an additional human consent checkpoint.",
    },
    movement: {
      glyph: movementState === "blocked" ? "⏸" : "🜂",
      state: movementState,
      summary:
        movementState === "blocked"
          ? `Movement is blocked at ${task.status}.`
          : movementState === "planned"
            ? `Movement is planned through ${task.plan.lane} but has not ignited yet.`
            : movementState === "executing"
              ? `ChipOS is moving through ${task.plan.lane} right now.`
              : movementState === "completed"
                ? `Movement completed through ${task.plan.lane}${task.result?.provider ? ` on ${task.result.provider}` : ""}.`
                : movementState === "failed"
                  ? `Movement failed through ${task.plan.lane}${task.result?.provider ? ` on ${task.result.provider}` : ""}.`
                  : "Movement has not started yet.",
    },
    residue: {
      glyph: "🜃",
      state: residueState,
      summary:
        residueState === "captured"
          ? task.status === "awaiting_approval"
            ? "ChipOS captured a visible approval checkpoint and left an audit trail before movement."
            : `ChipOS captured residue as a task result, audit trail, and operational summary${task.result?.summary ? `: ${trimText(task.result.summary)}` : "."}`
          : "This task has not produced residue yet.",
    },
    return: {
      glyph: "♾️",
      state: returnState,
      summary:
        returnState === "returned"
          ? task.status === "awaiting_approval"
            ? "ChipOS has already returned this blocked request into memory so review paths remain visible."
            : "ChipOS has already returned this task into experience memory and operating history."
          : "Return to memory is not ready because the task has not embodied residue yet.",
    },
    becoming,
    laws: {
      noMovementWithoutConsent: !movementStarted || !task.plan.approvalRequired || consentState === "granted",
      noBecomingWithoutReturn: residueState === "none" || returnState === "returned",
    },
  };
}

function setupConsentStateForSnapshot(snapshot: Pick<SetupProgressSnapshot, "plan" | "currentStep">): SetupGlyphConsentState {
  const currentStep = snapshot.currentStep;
  if (currentStep?.lastTaskStatus === "refused") return "refused";
  if (currentStep?.lastTaskStatus === "awaiting_approval") return "pending";
  if (currentStep?.lastTaskStatus === "completed") return "granted";
  return "not_required";
}

function setupMovementStateForSnapshot(snapshot: Pick<SetupProgressSnapshot, "plan" | "currentStep">): SetupGlyphMovementState {
  if (snapshot.plan.status === "paused") return "paused";
  if (snapshot.plan.status === "failed") return "failed";
  if (snapshot.currentStep?.lastTaskStatus === "awaiting_approval") return "blocked";
  if (snapshot.plan.status === "completed") return "completed";
  if (snapshot.plan.status === "running") return "running";
  return "idle";
}

function setupResidueStateForSnapshot(snapshot: Pick<SetupProgressSnapshot, "steps" | "currentStep" | "plan">): SetupGlyphResidueState {
  const hasArtifacts = snapshot.steps.some((step) => Boolean(step.artifacts));
  const hasCompletedStep = snapshot.steps.some((step) => step.status === "completed");
  const hasTaskTrace = Boolean(snapshot.currentStep?.lastTaskId || snapshot.plan.lastErrorSummary);
  return hasArtifacts || hasCompletedStep || hasTaskTrace ? "captured" : "none";
}

function setupReturnStateForSnapshot(
  snapshot: Pick<SetupProgressSnapshot, "plan" | "currentStep">,
  residueState: SetupGlyphResidueState
): SetupGlyphReturnState {
  if (residueState === "none") return "not_ready";
  if (snapshot.plan.status === "completed" || snapshot.currentStep?.lastTaskId) return "returned";
  return "not_ready";
}

function setupBecomingStateForSnapshot(
  snapshot: Pick<SetupProgressSnapshot, "plan" | "currentStep" | "steps" | "nextExecution">,
  returnState: SetupGlyphReturnState
): {
  glyph: SetupGlyphState["becoming"]["glyph"];
  stage: SetupGlyphBecomingStage;
  summary: string;
} {
  if (snapshot.currentStep?.lastTaskStatus === "awaiting_approval") {
    return {
      glyph: "∴",
      stage: "lawful_choice",
      summary: "ChipOS reached a setup consent boundary and paused before the next movement.",
    };
  }
  if (snapshot.plan.status === "paused") {
    return {
      glyph: "≈",
      stage: "approximation",
      summary: "ChipOS has shaped the next setup move and is waiting for a founder resume decision.",
    };
  }
  if (snapshot.plan.status === "failed") {
    return {
      glyph: "∴",
      stage: "lawful_choice",
      summary: "ChipOS stopped at a failed or blocked setup boundary before further movement.",
    };
  }
  if (snapshot.plan.status === "completed" && returnState === "returned") {
    return {
      glyph: "♾️",
      stage: "recursive_return",
      summary: "Setup residue has already returned into ChipOS history and the workspace is ready for continued operation.",
    };
  }
  if (snapshot.currentStep && snapshot.plan.status === "running") {
    return {
      glyph: "🜂",
      stage: "ignition",
      summary: `ChipOS is actively moving through ${snapshot.currentStep.title}.`,
    };
  }
  if (snapshot.steps.some((step) => step.status === "completed")) {
    return {
      glyph: "🜃",
      stage: "embodiment",
      summary: "ChipOS has already embodied setup residue and is carrying that result forward into the next step.",
    };
  }
  if (snapshot.nextExecution) {
    return {
      glyph: "≈",
      stage: "approximation",
      summary: `ChipOS has a clear next setup move: ${snapshot.nextExecution.title}.`,
    };
  }
  return {
    glyph: "🫁",
    stage: "breath",
    summary: "ChipOS has opened the setup loop and is preparing the next bounded action.",
  };
}

export function buildSetupGlyphState(snapshot: Pick<SetupProgressSnapshot, "plan" | "currentStep" | "steps" | "nextExecution" | "stageSummary" | "founderCanChat">): SetupGlyphState {
  const consentState = setupConsentStateForSnapshot(snapshot);
  const movementState = setupMovementStateForSnapshot(snapshot);
  const residueState = setupResidueStateForSnapshot(snapshot);
  const returnState = setupReturnStateForSnapshot(snapshot, residueState);
  const becoming = setupBecomingStateForSnapshot(snapshot, returnState);
  const stageSummary = snapshot.stageSummary;
  const protectedBaseState =
    stageSummary.bootstrapCoreTotal > 0 && stageSummary.bootstrapCoreCompleted >= stageSummary.bootstrapCoreTotal
      ? "secured"
      : stageSummary.bootstrapCoreCompleted > 0
        ? "active"
        : "pending";
  const companyLayerState =
    stageSummary.selfExpansionTotal > 0 && stageSummary.selfExpansionCompleted >= stageSummary.selfExpansionTotal
      ? "ready"
      : stageSummary.selfExpansionCompleted > 0 || movementState === "running"
        ? "expanding"
        : "waiting";
  const milestoneTitle = snapshot.currentStep?.title || snapshot.nextExecution?.title || "Background setup";

  return {
    protectedBase: {
      state: protectedBaseState,
      summary:
        protectedBaseState === "secured"
          ? "The protected Chip base is secured for this workspace."
          : protectedBaseState === "active"
            ? `ChipOS has secured ${stageSummary.bootstrapCoreCompleted} of ${stageSummary.bootstrapCoreTotal} protected base steps.`
            : "The protected Chip base is still waiting for its first confirmed setup step.",
    },
    companyLayer: {
      state: companyLayerState,
      summary:
        companyLayerState === "ready"
          ? "The company-specific expansion layer is ready for continued founder work."
          : companyLayerState === "expanding"
            ? `ChipOS is actively expanding the company layer with ${stageSummary.selfExpansionCompleted} completed self-expansion step${stageSummary.selfExpansionCompleted === 1 ? "" : "s"}.`
            : "ChipOS has not started company-specific self-expansion yet.",
    },
    consent: {
      glyph: consentState === "refused" ? "refusal" : "consent",
      state: consentState,
      summary:
        consentState === "pending"
          ? "A founder-visible consent checkpoint is active before setup can continue."
          : consentState === "granted"
            ? "A prior setup checkpoint has already been cleared and can now move forward."
            : consentState === "refused"
              ? "A setup movement was refused and ChipOS will not continue until that boundary changes."
              : "No explicit human consent checkpoint is currently blocking setup.",
    },
    movement: {
      glyph: movementState === "blocked" || movementState === "paused" ? "⏸" : "🜂",
      state: movementState,
      summary:
        movementState === "running"
          ? `ChipOS is moving through ${milestoneTitle}.`
          : movementState === "paused"
            ? "Setup movement is paused and waiting for a founder resume decision."
            : movementState === "blocked"
              ? "Setup movement is blocked at a consent boundary."
              : movementState === "failed"
                ? "Setup movement failed and requires review or recovery."
                : movementState === "completed"
                  ? "Background setup movement is complete."
                  : "No setup movement is active yet.",
    },
    residue: {
      glyph: "🜃",
      state: residueState,
      summary:
        residueState === "captured"
          ? "ChipOS has already left setup residue as completed steps, task traces, health artifacts, or operational history."
          : "No setup residue has been captured yet.",
    },
    return: {
      glyph: "♾️",
      state: returnState,
      summary:
        returnState === "returned"
          ? "Setup residue has already returned into ChipOS memory and visible history."
          : "Setup residue has not fully returned into memory yet.",
    },
    becoming,
    milestone: {
      title: milestoneTitle,
      summary:
        snapshot.currentStep
          ? `ChipOS is currently oriented around ${snapshot.currentStep.title}.`
          : snapshot.nextExecution
            ? `ChipOS is waiting to begin ${snapshot.nextExecution.title}.`
            : "ChipOS has no further background setup movement queued right now.",
    },
    laws: {
      noMovementWithoutConsent:
        movementState !== "running" || consentState === "not_required" || consentState === "granted",
      noBecomingWithoutReturn: residueState === "none" || returnState === "returned",
    },
  };
}
