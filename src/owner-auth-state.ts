import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { OwnerHandoffToken, OwnerSecret, OwnerSession } from "./contracts.js";
import { ensurePrivateDirectory, writePrivateFile } from "./file-permissions.js";

export interface OwnerAuthStateSnapshot {
  ownerSecrets?: Record<string, OwnerSecret>;
  ownerSessions?: Record<string, OwnerSession>;
  ownerHandoffTokens?: Record<string, OwnerHandoffToken>;
}

interface EncryptedEnvelope {
  version: 1;
  mode: "encrypted";
  iv: string;
  tag: string;
  data: string;
}

function defaultSnapshot(): Required<OwnerAuthStateSnapshot> {
  return {
    ownerSecrets: {},
    ownerSessions: {},
    ownerHandoffTokens: {},
  };
}

export class OwnerAuthStateFileStore {
  private readonly filePath: string;
  private readonly secret: string;

  constructor(rootDir = path.join(process.cwd(), "runtime-state")) {
    const effectiveRootDir = process.env.CHIPOS_DATA_DIR?.trim() || rootDir;
    this.filePath = path.join(effectiveRootDir, "chipos-owner-auth.json");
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

  private encrypt(snapshot: Required<OwnerAuthStateSnapshot>): EncryptedEnvelope {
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

  private decrypt(envelope: EncryptedEnvelope): Required<OwnerAuthStateSnapshot> {
    if (!this.secret) {
      throw new Error("Encrypted ChipOS owner auth state requires CHIPOS_STATE_SECRET.");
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
    return JSON.parse(plaintext) as Required<OwnerAuthStateSnapshot>;
  }

  load(): Required<OwnerAuthStateSnapshot> {
    if (!fs.existsSync(this.filePath)) return defaultSnapshot();
    try {
      const raw = fs.readFileSync(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as OwnerAuthStateSnapshot | EncryptedEnvelope;
      const resolved =
        (parsed as EncryptedEnvelope).mode === "encrypted"
          ? this.decrypt(parsed as EncryptedEnvelope)
          : (parsed as OwnerAuthStateSnapshot);
      return {
        ownerSecrets: { ...(resolved.ownerSecrets || {}) },
        ownerSessions: { ...(resolved.ownerSessions || {}) },
        ownerHandoffTokens: { ...(resolved.ownerHandoffTokens || {}) },
      };
    } catch {
      return defaultSnapshot();
    }
  }

  save(snapshot: OwnerAuthStateSnapshot): void {
    const normalized: Required<OwnerAuthStateSnapshot> = {
      ownerSecrets: { ...(snapshot.ownerSecrets || {}) },
      ownerSessions: { ...(snapshot.ownerSessions || {}) },
      ownerHandoffTokens: { ...(snapshot.ownerHandoffTokens || {}) },
    };
    const payload = this.secret ? this.encrypt(normalized) : normalized;
    writePrivateFile(this.filePath, JSON.stringify(payload, null, 2));
  }
}
