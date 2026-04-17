import fs from "node:fs";
import path from "node:path";
import type {
  BootstrapInstallSnapshot,
  BootstrapInstallStepKind,
  BootstrapInstallStepStatus,
} from "./bootstrap-installer.js";
import type { BootstrapInstallFailureCategory } from "./bootstrap-installer-runner.js";
import { ensurePrivateDirectory, writePrivateFile } from "./file-permissions.js";

export interface BootstrapInstallerExecutionRecord {
  stepId: string;
  kind: BootstrapInstallStepKind;
  status: BootstrapInstallStepStatus;
  summary: string;
  commandPreview: string[];
  failureCategory?: BootstrapInstallFailureCategory;
  exitCode?: number | null;
  stderrSnippet?: string;
  at: string;
}

export interface BootstrapInstallerResumeGuidance {
  mode:
    | "continue"
    | "resume_after_fix"
    | "restart_recommended"
    | "handoff_ready";
  resumeRecommended: boolean;
  failedStepId?: string;
  failedStepKind?: BootstrapInstallStepKind;
  failureCategory?: BootstrapInstallFailureCategory;
  summary: string;
  founderAction: string;
}

export interface BootstrapInstallerCheckpoint {
  version: 1;
  transportName: string;
  snapshot: BootstrapInstallSnapshot;
  history: BootstrapInstallerExecutionRecord[];
  resumeGuidance?: BootstrapInstallerResumeGuidance;
  updatedAt: string;
}

export class BootstrapInstallerCheckpointFileStore {
  private readonly filePath: string;

  constructor(filePath?: string) {
    const runtimeRoot =
      process.env.CHIPOS_DATA_DIR?.trim() ||
      path.join(process.cwd(), "runtime-state");
    this.filePath =
      filePath && filePath.trim()
        ? path.resolve(filePath)
        : path.join(runtimeRoot, "chipos-bootstrap-installer.json");
    ensurePrivateDirectory(path.dirname(this.filePath));
  }

  path(): string {
    return this.filePath;
  }

  load(): BootstrapInstallerCheckpoint | null {
    if (!fs.existsSync(this.filePath)) return null;
    try {
      const raw = fs.readFileSync(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as BootstrapInstallerCheckpoint;
      if (
        !parsed ||
        parsed.version !== 1 ||
        !parsed.snapshot ||
        !Array.isArray(parsed.history)
      ) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  save(checkpoint: BootstrapInstallerCheckpoint): void {
    writePrivateFile(this.filePath, JSON.stringify(checkpoint, null, 2));
  }
}
