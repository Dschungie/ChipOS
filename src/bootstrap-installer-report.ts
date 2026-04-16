import { summarizeBootstrapInstallSnapshot } from "./bootstrap-installer.js";
import {
  bootstrapInstallerServicePort,
  deriveBootstrapInstallerCompanyId,
  deriveBootstrapInstallerWorkspaceId,
} from "./bootstrap-installer-commands.js";
import type {
  BootstrapInstallPhase,
  BootstrapInstallSnapshot,
  BootstrapInstallStatus,
  BootstrapInstallStep,
  BootstrapInstallStepKind,
  BootstrapInstallStepStatus,
} from "./bootstrap-installer.js";
import type {
  BootstrapInstallerCheckpoint,
  BootstrapInstallerExecutionRecord,
  BootstrapInstallerResumeGuidance,
} from "./bootstrap-installer-state.js";
import type { BootstrapInstallFailureCategory } from "./bootstrap-installer-runner.js";

export interface BootstrapInstallerReportStepReference {
  stepId: string;
  kind: BootstrapInstallStepKind;
  title: string;
  detail: string;
  phase: BootstrapInstallPhase;
  status: BootstrapInstallStepStatus;
  progressStart: number;
  progressEnd: number;
  errorSummary?: string;
}

export interface BootstrapInstallerSnapshotReport {
  status: BootstrapInstallStatus;
  percentComplete: number;
  handoffPercent: number;
  completedStepCount: number;
  totalStepCount: number;
  founderHeadline: string;
  founderMessage: string;
  founderAction: string;
  founderAccessMode: "browser_preview_then_live_sign_in";
  founderAccessSummary: string;
  founderPreviewUrl?: string;
  guidanceSummary: string;
  backgroundExpansionLine: string;
  companyId: string;
  workspaceId: string;
  ownerEmail: string;
  recoveryTone: "progressing" | "attention" | "restart" | "ready";
  recoveryHeadline: string;
  recoverySummary: string;
  recoveryChecklist: string[];
  blockerSummary?: string;
  browserHandoffUrl?: string;
  resumeRecommended: boolean;
  resumeMode: BootstrapInstallerResumeGuidance["mode"];
  currentStep?: BootstrapInstallerReportStepReference;
  blockedStep?: BootstrapInstallerReportStepReference;
  lastCompletedStep?: BootstrapInstallerReportStepReference;
  lastFailedStep?: BootstrapInstallerReportStepReference;
  recentSteps: BootstrapInstallerReportStepReference[];
  remainingSteps: BootstrapInstallerReportStepReference[];
}

export interface BootstrapInstallerCheckpointReport
  extends BootstrapInstallerSnapshotReport {
  transportName: string;
  failureCategory?: BootstrapInstallFailureCategory;
}

export interface BootstrapInstallerPlanReportEnvelope {
  mode: "plan";
  snapshot: BootstrapInstallSnapshot;
  report: BootstrapInstallerSnapshotReport;
}

export interface BootstrapInstallerCheckpointReportEnvelope {
  mode: "checkpoint";
  checkpoint: BootstrapInstallerCheckpoint;
  report: BootstrapInstallerCheckpointReport;
}

function currentStepReference(
  snapshot: BootstrapInstallSnapshot
): BootstrapInstallStep | undefined {
  return snapshot.steps.find((step) => step.stepId === snapshot.currentStepId);
}

function failedStepReference(
  snapshot: BootstrapInstallSnapshot,
  guidance: BootstrapInstallerResumeGuidance | undefined
): BootstrapInstallStep | undefined {
  if (guidance?.failedStepId) {
    return snapshot.steps.find((step) => step.stepId === guidance.failedStepId);
  }
  return [...snapshot.steps].reverse().find((step) => step.status === "failed");
}

function stepReference(
  step: BootstrapInstallStep | undefined
): BootstrapInstallerReportStepReference | undefined {
  if (!step) return undefined;
  return {
    stepId: step.stepId,
    kind: step.kind,
    title: step.title,
    detail: step.detail,
    phase: step.phase,
    status: step.status,
    progressStart: step.progressStart,
    progressEnd: step.progressEnd,
    errorSummary: step.errorSummary,
  };
}

function stepReferenceFromRecord(
  snapshot: BootstrapInstallSnapshot,
  record: BootstrapInstallerExecutionRecord
): BootstrapInstallerReportStepReference | undefined {
  return stepReference(
    snapshot.steps.find((step) => step.stepId === record.stepId)
  );
}

function defaultContinueGuidance(): BootstrapInstallerResumeGuidance {
  return {
    mode: "continue" as const,
    resumeRecommended: true,
    summary: "Bootstrap can continue from the current checkpoint.",
    founderAction: "Resume deterministic bootstrap from this checkpoint.",
  };
}

function browserHandoffUrl(
  snapshot: BootstrapInstallSnapshot
): string | undefined {
  const host = snapshot.configuration.serverHost.trim();
  if (!host) return undefined;
  return `http://${host}:${bootstrapInstallerServicePort()}`;
}

function recoveryToneForGuidance(
  snapshot: BootstrapInstallSnapshot,
  guidance: BootstrapInstallerResumeGuidance
): BootstrapInstallerSnapshotReport["recoveryTone"] {
  if (snapshot.readyForHandoff || guidance.mode === "handoff_ready") {
    return "ready";
  }
  if (guidance.mode === "restart_recommended") {
    return "restart";
  }
  if (guidance.mode === "resume_after_fix") {
    return "attention";
  }
  return "progressing";
}

function recoveryHeadlineForGuidance(
  snapshot: BootstrapInstallSnapshot,
  guidance: BootstrapInstallerResumeGuidance,
  blocked: BootstrapInstallStep | undefined
): string {
  switch (guidance.mode) {
    case "handoff_ready":
      return "Founder handoff is ready.";
    case "restart_recommended":
      return blocked
        ? `Restart is safer than resuming from "${blocked.title}".`
        : "Restart is safer than resuming from this checkpoint.";
    case "resume_after_fix":
      return blocked
        ? `Fix "${blocked.title}" before resuming bootstrap.`
        : "Fix the blocking bootstrap issue before resuming.";
    default:
      return snapshot.currentStepId
        ? "Bootstrap can continue safely from this checkpoint."
        : "Bootstrap plan is ready to run.";
  }
}

function recoverySummaryForGuidance(
  snapshot: BootstrapInstallSnapshot,
  guidance: BootstrapInstallerResumeGuidance,
  blocked: BootstrapInstallStep | undefined
): string {
  const blockedSummary = blocked?.errorSummary?.trim();
  if (guidance.mode === "handoff_ready") {
    return "ChipOS finished deterministic bootstrap and is ready for founder login plus background expansion.";
  }
  if (blockedSummary) return blockedSummary;
  if (guidance.summary.trim()) return guidance.summary.trim();
  if (blocked) return blocked.detail;
  return summarizeBootstrapInstallSnapshot(snapshot).founderMessage;
}

function recoveryChecklistForGuidance(
  snapshot: BootstrapInstallSnapshot,
  guidance: BootstrapInstallerResumeGuidance,
  blocked: BootstrapInstallStep | undefined
): string[] {
  const current = currentStepReference(snapshot);
  const handoffUrl = browserHandoffUrl(snapshot);
  switch (guidance.mode) {
    case "handoff_ready":
      return [
        handoffUrl
          ? `Open the founder preview URL at ${handoffUrl}.`
          : "Open ChipOS in the browser.",
        `Sign in as ${snapshot.configuration.ownerEmail} and complete the live founder handoff.`,
        "Let ChipOS finish the remaining 25% through background expansion inside the app.",
      ];
    case "restart_recommended":
      return [
        blocked
          ? `Do not resume from "${blocked.title}" until the target state is cleaned up.`
          : "Do not resume this checkpoint until the target state is cleaned up.",
        "Review the failed step and decide whether to remove the checkpoint or recreate the target environment.",
        "Rerun deterministic bootstrap from a clean checkpoint when the server is ready.",
      ];
    case "resume_after_fix":
      return [
        blocked
          ? `Fix the blocker in "${blocked.title}" first.`
          : "Fix the blocking bootstrap issue first.",
        guidance.failureCategory === "transient"
          ? "Wait for the transient server or network problem to clear before resuming."
          : "Keep the same installer config and checkpoint file so resume can continue from the failed boundary.",
        "Resume bootstrap with the same transport after the fix is in place.",
      ];
    default:
      return [
        current
          ? `Next deterministic step: ${current.title}.`
          : "The deterministic bootstrap plan is ready to start.",
        guidance.resumeRecommended
          ? "Resume is safe from this checkpoint."
          : "Resume is not needed yet.",
        "Background expansion still begins inside ChipOS after the 75% founder handoff.",
      ];
  }
}

interface CreateBootstrapInstallerSnapshotReportInput {
  snapshot: BootstrapInstallSnapshot;
  guidance?: BootstrapInstallerResumeGuidance;
  recentRecords?: BootstrapInstallerExecutionRecord[];
}

export function createBootstrapInstallerSnapshotReport(
  input: CreateBootstrapInstallerSnapshotReportInput
): BootstrapInstallerSnapshotReport {
  const snapshot = input.snapshot;
  const guidance = input.guidance || defaultContinueGuidance();
  const summary = summarizeBootstrapInstallSnapshot(snapshot);
  const completedSteps = snapshot.steps.filter(
    (step) => step.status === "completed" || step.status === "skipped"
  );
  const recentSteps = (input.recentRecords || [])
    .slice(-3)
    .map((record) => stepReferenceFromRecord(snapshot, record))
    .filter(
      (step): step is BootstrapInstallerReportStepReference => Boolean(step)
    );
  const remainingSteps = snapshot.steps
    .filter((step) => step.status === "pending" || step.status === "running")
    .slice(0, 5)
    .map((step) => stepReference(step))
    .filter(
      (step): step is BootstrapInstallerReportStepReference => Boolean(step)
    );
  const blocked = failedStepReference(snapshot, input.guidance);
  const current = currentStepReference(snapshot);
  const lastCompleted = [...completedSteps].pop();
  const blockerSummary = blocked?.errorSummary?.trim() || undefined;
  const handoffUrl = browserHandoffUrl(snapshot);

  const founderHeadline = snapshot.readyForHandoff
    ? "ChipOS bootstrap reached the founder handoff."
    : blocked
      ? `Bootstrap stopped at "${blocked.title}".`
      : summary.founderMessage;
  const founderAccessSummary = snapshot.readyForHandoff
    ? `Founder preview is live. Sign in as ${snapshot.configuration.ownerEmail} and continue inside ChipOS while background expansion keeps running there.`
    : handoffUrl
      ? `ChipOS will publish founder access through ${handoffUrl} once deterministic bootstrap reaches the founder handoff.`
      : "ChipOS will publish founder access once deterministic bootstrap reaches the founder handoff.";

  return {
    status: snapshot.status,
    percentComplete: snapshot.currentPercent,
    handoffPercent: snapshot.bootstrapCompletionPercent,
    completedStepCount: completedSteps.length,
    totalStepCount: snapshot.steps.length,
    founderHeadline,
    founderMessage: summary.founderMessage,
    founderAction: guidance.founderAction,
    founderAccessMode: "browser_preview_then_live_sign_in",
    founderAccessSummary,
    founderPreviewUrl: handoffUrl,
    guidanceSummary: guidance.summary,
    backgroundExpansionLine: summary.backgroundExpansionLine,
    companyId: deriveBootstrapInstallerCompanyId({
      serverHost: snapshot.configuration.serverHost,
    } as never),
    workspaceId: deriveBootstrapInstallerWorkspaceId(),
    ownerEmail: snapshot.configuration.ownerEmail,
    recoveryTone: recoveryToneForGuidance(snapshot, guidance),
    recoveryHeadline: recoveryHeadlineForGuidance(snapshot, guidance, blocked),
    recoverySummary: recoverySummaryForGuidance(snapshot, guidance, blocked),
    recoveryChecklist: recoveryChecklistForGuidance(snapshot, guidance, blocked),
    blockerSummary,
    browserHandoffUrl: handoffUrl,
    resumeRecommended: guidance.resumeRecommended,
    resumeMode: guidance.mode,
    currentStep: stepReference(current),
    blockedStep: stepReference(blocked),
    lastCompletedStep: stepReference(lastCompleted),
    lastFailedStep: stepReference(blocked),
    recentSteps,
    remainingSteps,
  };
}

export function createBootstrapInstallerPlanReport(
  snapshot: BootstrapInstallSnapshot
): BootstrapInstallerSnapshotReport {
  return createBootstrapInstallerSnapshotReport({
    snapshot,
    guidance: {
      mode: "continue",
      resumeRecommended: true,
      summary: "Deterministic bootstrap plan is ready to run.",
      founderAction:
        "Run deterministic bootstrap to bring ChipOS to the founder browser handoff.",
    },
  });
}

export function createBootstrapInstallerCheckpointReport(
  checkpoint: BootstrapInstallerCheckpoint
): BootstrapInstallerCheckpointReport {
  const lastRecord = checkpoint.history[checkpoint.history.length - 1];
  return {
    transportName: checkpoint.transportName,
    failureCategory: lastRecord?.failureCategory,
    ...createBootstrapInstallerSnapshotReport({
      snapshot: checkpoint.snapshot,
      guidance: checkpoint.resumeGuidance || defaultContinueGuidance(),
      recentRecords: checkpoint.history,
    }),
  };
}

export function createBootstrapInstallerPlanReportEnvelope(
  snapshot: BootstrapInstallSnapshot
): BootstrapInstallerPlanReportEnvelope {
  return {
    mode: "plan",
    snapshot,
    report: createBootstrapInstallerPlanReport(snapshot),
  };
}

export function createBootstrapInstallerCheckpointReportEnvelope(
  checkpoint: BootstrapInstallerCheckpoint
): BootstrapInstallerCheckpointReportEnvelope {
  return {
    mode: "checkpoint",
    checkpoint,
    report: createBootstrapInstallerCheckpointReport(checkpoint),
  };
}
