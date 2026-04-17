import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { EngineSecret } from "./contracts.js";
import { ensurePrivateDirectory, writePrivateFile } from "./file-permissions.js";

export interface EngineAuthStateSnapshot {
  engineSecrets?: Record<string, EngineSecret>;
}

interface EncryptedEnvelope {
  version: 1;
  mode: "encrypted";
  iv: string;
  tag: string;
  data: string;
}

function defaultSnapshot(): Required<EngineAuthStateSnapshot> {
  return {
    engineSecrets: {},
  };
}

function nowIso(): string {
  return new Date().toISOString();
}

export class EngineAuthStateStore {
  private readonly secrets = new Map<string, EngineSecret>();

  loadSnapshot(snapshot: EngineAuthStateSnapshot = {}): void {
    this.secrets.clear();
    for (const [engineId, secret] of Object.entries(snapshot.engineSecrets || {})) {
      this.secrets.set(engineId, secret);
    }
  }

  exportSnapshot(): Required<EngineAuthStateSnapshot> {
    return {
      engineSecrets: Object.fromEntries(this.secrets.entries()),
    };
  }

  upsertEngineSecret(input: {
    engineId: string;
    companyId: string;
    authMode: Extract<EngineSecret["authMode"], "api_key">;
    apiKey: string;
  }): EngineSecret {
    const existing = this.secrets.get(input.engineId) || null;
    const timestamp = nowIso();
    const secret: EngineSecret = existing
      ? {
          ...existing,
          companyId: input.companyId,
          authMode: input.authMode,
          apiKey: input.apiKey,
          updatedAt: timestamp,
        }
      : {
          engineId: input.engineId,
          companyId: input.companyId,
          authMode: input.authMode,
          apiKey: input.apiKey,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
    this.secrets.set(secret.engineId, secret);
    return secret;
  }

  getEngineSecret(engineId: string): EngineSecret | null {
    return this.secrets.get(engineId) || null;
  }

  deleteEngineSecret(engineId: string): void {
    this.secrets.delete(engineId);
  }

  deleteCompany(companyId: string): void {
    for (const [engineId, secret] of this.secrets.entries()) {
      if (secret.companyId === companyId) this.secrets.delete(engineId);
    }
  }
}

export class EngineAuthStateFileStore {
  private readonly filePath: string;
  private readonly secret: string;

  constructor(rootDir = path.join(process.cwd(), "runtime-state")) {
    const effectiveRootDir = process.env.CHIPOS_DATA_DIR?.trim() || rootDir;
    this.filePath = path.join(effectiveRootDir, "chipos-engine-auth.json");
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

  private encrypt(snapshot: Required<EngineAuthStateSnapshot>): EncryptedEnvelope {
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

  private decrypt(envelope: EncryptedEnvelope): Required<EngineAuthStateSnapshot> {
    if (!this.secret) {
      throw new Error("Encrypted ChipOS engine auth state requires CHIPOS_STATE_SECRET.");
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
    return JSON.parse(plaintext) as Required<EngineAuthStateSnapshot>;
  }

  load(): Required<EngineAuthStateSnapshot> {
    if (!fs.existsSync(this.filePath)) return defaultSnapshot();
    try {
      const raw = fs.readFileSync(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as EngineAuthStateSnapshot | EncryptedEnvelope;
      const resolved =
        (parsed as EncryptedEnvelope).mode === "encrypted"
          ? this.decrypt(parsed as EncryptedEnvelope)
          : (parsed as EngineAuthStateSnapshot);
      return {
        engineSecrets: { ...(resolved.engineSecrets || {}) },
      };
    } catch {
      return defaultSnapshot();
    }
  }

  save(snapshot: EngineAuthStateSnapshot): void {
    const normalized: Required<EngineAuthStateSnapshot> = {
      engineSecrets: { ...(snapshot.engineSecrets || {}) },
    };
    const payload = this.secret ? this.encrypt(normalized) : normalized;
    writePrivateFile(this.filePath, JSON.stringify(payload, null, 2));
  }
}
