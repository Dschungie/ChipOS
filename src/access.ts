import type { ApiCredential, ApiRole } from "./contracts.js";

export function canAccessCompany(credential: ApiCredential, companyId: string): boolean {
  return credential.role === "platform_admin" || credential.companyId === companyId;
}

export function canWriteCompany(credential: ApiCredential, companyId: string): boolean {
  return credential.role === "platform_admin" || (credential.role === "company_admin" && credential.companyId === companyId);
}

export function canCreateTask(credential: ApiCredential, companyId: string): boolean {
  return (
    credential.role === "platform_admin" ||
    ((credential.role === "company_admin" || credential.role === "company_operator") && credential.companyId === companyId)
  );
}

export function canManageCredentials(credential: ApiCredential, companyId: string): boolean {
  return credential.role === "platform_admin" || (credential.role === "company_admin" && credential.companyId === companyId);
}

export function canIssueCredentialRole(
  issuer: ApiCredential,
  companyId: string,
  requestedRole: ApiRole
): boolean {
  if (issuer.role === "platform_admin") {
    return requestedRole === "company_admin" || requestedRole === "company_operator" || requestedRole === "company_reader";
  }
  if (issuer.role === "company_admin" && issuer.companyId === companyId) {
    return requestedRole === "company_operator" || requestedRole === "company_reader";
  }
  return false;
}

export function canDisableCredential(issuer: ApiCredential, target: ApiCredential): boolean {
  if (issuer.role === "platform_admin") return true;
  if (issuer.role !== "company_admin") return false;
  if (!issuer.companyId || issuer.companyId !== target.companyId) return false;
  return target.role === "company_operator" || target.role === "company_reader";
}

export function canRotateCredential(issuer: ApiCredential, target: ApiCredential): boolean {
  if (issuer.role === "platform_admin") return true;
  if (issuer.credentialId === target.credentialId) return target.status === "active";
  if (issuer.role !== "company_admin") return false;
  if (!issuer.companyId || issuer.companyId !== target.companyId) return false;
  return target.role === "company_operator" || target.role === "company_reader";
}
