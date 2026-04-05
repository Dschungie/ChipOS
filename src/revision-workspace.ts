import fs from "node:fs";
import path from "node:path";
import type { ProjectRoot, StagedRevision } from "./contracts.js";

function effectiveDataDir(rootDir = path.join(process.cwd(), "runtime-state")): string {
  return process.env.CHIPOS_DATA_DIR?.trim() || rootDir;
}

function ensureDirectory(targetPath: string): void {
  fs.mkdirSync(targetPath, { recursive: true });
}

function assertDirectoryExists(targetPath: string, label: string): void {
  if (!fs.existsSync(targetPath) || !fs.statSync(targetPath).isDirectory()) {
    throw new Error(`${label} does not exist: ${targetPath}`);
  }
}

function copyDirectory(source: string, target: string): void {
  fs.cpSync(source, target, { recursive: true, force: true });
}

export class RevisionWorkspaceManager {
  private readonly revisionsRoot: string;

  constructor(rootDir?: string) {
    this.revisionsRoot = path.join(effectiveDataDir(rootDir), "revisions");
    ensureDirectory(this.revisionsRoot);
  }

  private revisionDir(companyId: string, revisionId: string): string {
    return path.join(this.revisionsRoot, companyId, revisionId);
  }

  private stagingDir(companyId: string, revisionId: string): string {
    return path.join(this.revisionDir(companyId, revisionId), "staging");
  }

  private backupDir(companyId: string, revisionId: string): string {
    return path.join(this.revisionDir(companyId, revisionId), "backup");
  }

  prepare(project: ProjectRoot, revision: StagedRevision): { stagingRootPath: string } {
    assertDirectoryExists(project.rootPath, "Project root");
    const revisionDir = this.revisionDir(revision.companyId, revision.revisionId);
    const stagingRootPath = this.stagingDir(revision.companyId, revision.revisionId);
    fs.rmSync(revisionDir, { recursive: true, force: true });
    ensureDirectory(path.dirname(stagingRootPath));
    copyDirectory(project.rootPath, stagingRootPath);
    return { stagingRootPath };
  }

  validate(revision: StagedRevision): { stagingRootPath: string } {
    if (!revision.stagingRootPath) {
      throw new Error("Revision has no staging workspace");
    }
    assertDirectoryExists(revision.stagingRootPath, "Staging workspace");
    return { stagingRootPath: revision.stagingRootPath };
  }

  promote(project: ProjectRoot, revision: StagedRevision): { stagingRootPath: string; backupRootPath: string } {
    if (!revision.stagingRootPath) {
      throw new Error("Revision has no staging workspace");
    }
    assertDirectoryExists(project.rootPath, "Project root");
    assertDirectoryExists(revision.stagingRootPath, "Staging workspace");

    const backupRootPath = this.backupDir(revision.companyId, revision.revisionId);
    fs.rmSync(backupRootPath, { recursive: true, force: true });
    ensureDirectory(path.dirname(backupRootPath));
    copyDirectory(project.rootPath, backupRootPath);

    try {
      fs.rmSync(project.rootPath, { recursive: true, force: true });
      copyDirectory(revision.stagingRootPath, project.rootPath);
    } catch (error) {
      fs.rmSync(project.rootPath, { recursive: true, force: true });
      copyDirectory(backupRootPath, project.rootPath);
      throw error;
    }

    return {
      stagingRootPath: revision.stagingRootPath,
      backupRootPath,
    };
  }

  rollback(project: ProjectRoot, revision: StagedRevision): { backupRootPath: string } {
    if (!revision.backupRootPath) {
      throw new Error("Revision has no rollback backup");
    }
    assertDirectoryExists(revision.backupRootPath, "Revision backup");
    fs.rmSync(project.rootPath, { recursive: true, force: true });
    copyDirectory(revision.backupRootPath, project.rootPath);
    return { backupRootPath: revision.backupRootPath };
  }
}
