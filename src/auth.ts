import crypto from "node:crypto";
import type { ApiCredential, ApiRole } from "./contracts.js";

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(16).toString("hex")}`;
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

export function hashPassword(rawPassword: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(rawPassword, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(rawPassword: string, passwordHash: string): boolean {
  const [salt, expected] = passwordHash.split(":");
  if (!salt || !expected) return false;
  const derived = crypto.scryptSync(rawPassword, salt, 64).toString("hex");
  const expectedBuffer = Buffer.from(expected, "hex");
  const derivedBuffer = Buffer.from(derived, "hex");
  if (expectedBuffer.length !== derivedBuffer.length) return false;
  return crypto.timingSafeEqual(expectedBuffer, derivedBuffer);
}

export function generateApiKey(): string {
  return `chipos_${crypto.randomBytes(24).toString("base64url")}`;
}

function devBootstrapKey(): string {
  const explicitKey = process.env.CHIPOS_DEV_API_KEY?.trim();
  if (!explicitKey) {
    throw new Error(
      "CHIPOS_DEV_API_KEY must be set whenever development bootstrap is enabled with CHIPOS_ALLOW_DEV_BOOTSTRAP=1."
    );
  }
  return explicitKey;
}

export class AuthStore {
  private readonly credentials = new Map<string, ApiCredential>();

  loadSnapshot(snapshot: Record<string, ApiCredential>): void {
    this.credentials.clear();
    for (const [credentialId, credential] of Object.entries(snapshot)) {
      this.credentials.set(credentialId, credential);
    }
    this.sweepExpired();
  }

  exportSnapshot(): Record<string, ApiCredential> {
    this.sweepExpired();
    return Object.fromEntries(this.credentials.entries());
  }

  ensureBootstrapCredential(): { key: string; credential: ApiCredential } {
    const explicitKey = process.env.CHIPOS_BOOTSTRAP_API_KEY?.trim();
    const explicitRole = (process.env.CHIPOS_BOOTSTRAP_ROLE?.trim() || "platform_admin") as ApiRole;
    const explicitCompanyId = process.env.CHIPOS_BOOTSTRAP_COMPANY_ID?.trim() || undefined;
    const key = explicitKey || (process.env.CHIPOS_ALLOW_DEV_BOOTSTRAP === "1" ? devBootstrapKey() : "");

    if (!key) {
      throw new Error(
        "No bootstrap API key configured. Set CHIPOS_BOOTSTRAP_API_KEY or explicitly enable development bootstrap with CHIPOS_ALLOW_DEV_BOOTSTRAP=1."
      );
    }

    const existing = this.findByHash(hashApiKey(key));
    if (existing) return { key, credential: existing };

    const created: ApiCredential = {
      credentialId: makeId("cred"),
      companyId: explicitCompanyId,
      role: explicitRole,
      label: explicitKey ? "bootstrap" : "development bootstrap",
      keyHash: hashApiKey(key),
      status: "active",
      createdAt: nowIso(),
    };
    this.credentials.set(created.credentialId, created);
    return { key, credential: created };
  }

  authenticate(rawKey: string): ApiCredential | null {
    const credential = this.findByHash(hashApiKey(rawKey));
    return credential ? this.activateCredential(credential) : null;
  }

  authenticateCredentialId(credentialId: string): ApiCredential | null {
    const credential = this.credentials.get(credentialId) || null;
    return credential ? this.activateCredential(credential) : null;
  }

  issueCredential({
    companyId,
    role,
    label,
    expiresAt,
  }: {
    companyId?: string;
    role: ApiRole;
    label: string;
    expiresAt?: string;
  }): { apiKey: string; credential: ApiCredential } {
    const apiKey = generateApiKey();
    const credential: ApiCredential = {
      credentialId: makeId("cred"),
      companyId,
      role,
      label,
      keyHash: hashApiKey(apiKey),
      status: "active",
      createdAt: nowIso(),
      expiresAt,
    };
    this.credentials.set(credential.credentialId, credential);
    return { apiKey, credential };
  }

  getCredential(credentialId: string): ApiCredential | null {
    const credential = this.credentials.get(credentialId) || null;
    if (!credential) return null;
    this.applyExpiry(credential);
    return credential;
  }

  disableCredential(
    credentialId: string,
    reason: ApiCredential["disabledReason"] = "manual_disable"
  ): ApiCredential | null {
    const credential = this.credentials.get(credentialId);
    if (!credential) return null;
    credential.status = "disabled";
    credential.disabledAt = nowIso();
    credential.disabledReason = reason;
    return credential;
  }

  rotateCredential(
    credentialId: string,
    options: { label?: string; expiresAt?: string } = {}
  ): { apiKey: string; credential: ApiCredential; previous: ApiCredential } | null {
    const previous = this.getCredential(credentialId);
    if (!previous) return null;
    const issued = this.issueCredential({
      companyId: previous.companyId,
      role: previous.role,
      label: options.label || previous.label,
      expiresAt: options.expiresAt ?? previous.expiresAt,
    });
    issued.credential.rotatedFromCredentialId = previous.credentialId;
    previous.replacedByCredentialId = issued.credential.credentialId;
    this.disableCredential(previous.credentialId, "rotated");
    return { ...issued, previous };
  }

  listCredentials(companyId?: string): ApiCredential[] {
    this.sweepExpired();
    return [...this.credentials.values()]
      .filter((credential) => !companyId || credential.companyId === companyId)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  }

  deleteCompanyCredentials(companyId: string): number {
    let deleted = 0;
    for (const [credentialId, credential] of this.credentials.entries()) {
      if (credential.companyId === companyId) {
        this.credentials.delete(credentialId);
        deleted += 1;
      }
    }
    return deleted;
  }

  private findByHash(keyHash: string): ApiCredential | null {
    for (const credential of this.credentials.values()) {
      if (credential.keyHash === keyHash) return credential;
    }
    return null;
  }

  private activateCredential(credential: ApiCredential): ApiCredential | null {
    this.applyExpiry(credential);
    if (credential.status !== "active") return null;
    credential.lastUsedAt = nowIso();
    return credential;
  }

  private sweepExpired(): void {
    for (const credential of this.credentials.values()) {
      this.applyExpiry(credential);
    }
  }

  private applyExpiry(credential: ApiCredential): void {
    if (credential.status !== "active" || !credential.expiresAt) return;
    const expiresAt = Date.parse(credential.expiresAt);
    if (Number.isNaN(expiresAt)) return;
    if (expiresAt <= Date.now()) {
      credential.status = "expired";
      credential.disabledAt ||= nowIso();
      credential.disabledReason ||= "expired";
    }
  }
}
