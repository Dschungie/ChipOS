import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type {
  ApiCredential,
  AuditEvent,
  Channel,
  ChannelMessage,
  CompanyPolicy,
  EngineConnection,
  FrontierCoverage,
  FrontierObjective,
  FrontierShard,
  OwnerProfile,
  ProjectRoot,
  ProviderTelemetry,
  RecoveryState,
  SetupPlan,
  SetupStep,
  SkillInstallation,
  StagedRevision,
  TaskRecord,
  WorkspaceChannelPreference,
  WorkerSession,
} from "./contracts.js";
import type { ExperienceRecord, MemoryNode, Playbook } from "./contracts.js";
import { ensurePrivateDirectory, writePrivateFile } from "./file-permissions.js";

export interface KernelStateSnapshot {
  version: 1;
  policies: Record<string, CompanyPolicy>;
  credentials: Record<string, ApiCredential>;
  memory: {
    nodes: Record<string, MemoryNode[]>;
    experiences: Record<string, ExperienceRecord[]>;
    playbooks: Record<string, Playbook[]>;
  };
  tasks: Record<string, TaskRecord>;
  audit: AuditEvent[];
  providerTelemetry: Record<string, ProviderTelemetry>;
  instanceState: {
    owners: Record<string, OwnerProfile>;
    ownerSecrets?: Record<string, unknown>;
    ownerSessions?: Record<string, unknown>;
    ownerHandoffTokens?: Record<string, unknown>;
    projects: Record<string, ProjectRoot>;
    channels: Record<string, Channel>;
    workspaceChannelPreferences?: Record<string, WorkspaceChannelPreference>;
    setupPlans?: Record<string, SetupPlan>;
    setupSteps?: Record<string, SetupStep>;
    frontiers?: Record<string, FrontierObjective>;
    frontierShards?: Record<string, FrontierShard>;
    frontierCoverage?: Record<string, FrontierCoverage>;
    channelMessages: Record<string, ChannelMessage>;
    workerSessions: Record<string, WorkerSession>;
    engines: Record<string, EngineConnection>;
    skills: Record<string, SkillInstallation>;
    stagedRevisions: Record<string, StagedRevision>;
    recoveryStates: Record<string, RecoveryState>;
  };
}

interface EncryptedEnvelope {
  version: 1;
  mode: "encrypted";
  iv: string;
  tag: string;
  data: string;
}

function defaultSnapshot(): KernelStateSnapshot {
    return {
      version: 1,
      policies: {},
      credentials: {},
      memory: {
      nodes: {},
      experiences: {},
      playbooks: {},
    },
    tasks: {},
    audit: [],
    providerTelemetry: {},
    instanceState: {
      owners: {},
      projects: {},
      channels: {},
      workspaceChannelPreferences: {},
      setupPlans: {},
      setupSteps: {},
      frontiers: {},
      frontierShards: {},
      frontierCoverage: {},
      channelMessages: {},
      workerSessions: {},
      engines: {},
      skills: {},
      stagedRevisions: {},
      recoveryStates: {},
    },
  };
}

export class KernelStateStore {
  private readonly filePath: string;
  private readonly secret: string;

  constructor(rootDir = path.join(process.cwd(), "runtime-state")) {
    const effectiveRootDir = process.env.CHIPOS_DATA_DIR?.trim() || rootDir;
    this.filePath = path.join(effectiveRootDir, "chipos-state.json");
    this.secret = String(process.env.CHIPOS_STATE_SECRET || "").trim();
    const requireEncryptedState =
      process.env.CHIPOS_REQUIRE_ENCRYPTED_STATE === "1" || process.env.NODE_ENV === "production";
    if (requireEncryptedState && !this.secret) {
      throw new Error(
        "Encrypted ChipOS state is required. Set CHIPOS_STATE_SECRET before starting the kernel."
      );
    }
    ensurePrivateDirectory(effectiveRootDir);
  }

  private deriveKey(): Buffer {
    return crypto.createHash("sha256").update(this.secret).digest();
  }

  private encrypt(snapshot: KernelStateSnapshot): EncryptedEnvelope {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", this.deriveKey(), iv);
    const plaintext = Buffer.from(JSON.stringify(snapshot), "utf8");
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
      version: 1,
      mode: "encrypted",
      iv: iv.toString("base64"),
      tag: tag.toString("base64"),
      data: ciphertext.toString("base64"),
    };
  }

  private decrypt(envelope: EncryptedEnvelope): KernelStateSnapshot {
    if (!this.secret) {
      throw new Error("Encrypted ChipOS state requires CHIPOS_STATE_SECRET.");
    }
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      this.deriveKey(),
      Buffer.from(envelope.iv, "base64")
    );
    decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(envelope.data, "base64")),
      decipher.final(),
    ]).toString("utf8");
    return JSON.parse(plaintext) as KernelStateSnapshot;
  }

  load(): KernelStateSnapshot {
    if (!fs.existsSync(this.filePath)) return defaultSnapshot();
    try {
      const raw = fs.readFileSync(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<KernelStateSnapshot> | EncryptedEnvelope;
      const resolved =
        (parsed as EncryptedEnvelope).mode === "encrypted"
          ? this.decrypt(parsed as EncryptedEnvelope)
          : (parsed as Partial<KernelStateSnapshot>);
      return {
        ...defaultSnapshot(),
        ...resolved,
        memory: {
          ...defaultSnapshot().memory,
          ...((resolved as Partial<KernelStateSnapshot>).memory || {}),
        },
        audit: Array.isArray((resolved as Partial<KernelStateSnapshot>).audit)
          ? [...(((resolved as Partial<KernelStateSnapshot>).audit) || [])]
          : defaultSnapshot().audit,
        providerTelemetry:
          typeof (resolved as Partial<KernelStateSnapshot>).providerTelemetry === "object" &&
          (resolved as Partial<KernelStateSnapshot>).providerTelemetry !== null
            ? { ...((resolved as Partial<KernelStateSnapshot>).providerTelemetry || {}) }
            : defaultSnapshot().providerTelemetry,
        instanceState: {
          ...defaultSnapshot().instanceState,
          ...((resolved as Partial<KernelStateSnapshot>).instanceState || {}),
        },
      };
    } catch {
      return defaultSnapshot();
    }
  }

  save(snapshot: KernelStateSnapshot): void {
    const payload = this.secret ? this.encrypt(snapshot) : snapshot;
    writePrivateFile(this.filePath, JSON.stringify(payload, null, 2));
  }
}
