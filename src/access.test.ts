import test from "node:test";
import assert from "node:assert/strict";
import type { ApiCredential } from "./contracts.js";
import { canDisableCredential, canIssueCredentialRole, canRotateCredential } from "./access.js";

function credential(input: Partial<ApiCredential> & Pick<ApiCredential, "credentialId" | "role">): ApiCredential {
  return {
    credentialId: input.credentialId,
    role: input.role,
    companyId: input.companyId,
    label: input.label || "test",
    keyHash: input.keyHash || "hash",
    status: input.status || "active",
    createdAt: input.createdAt || new Date().toISOString(),
    lastUsedAt: input.lastUsedAt,
  };
}

test("company admins cannot issue platform or company admin credentials", () => {
  const issuer = credential({ credentialId: "issuer", role: "company_admin", companyId: "c1" });
  assert.equal(canIssueCredentialRole(issuer, "c1", "company_operator"), true);
  assert.equal(canIssueCredentialRole(issuer, "c1", "company_reader"), true);
  assert.equal(canIssueCredentialRole(issuer, "c1", "company_admin"), false);
  assert.equal(canIssueCredentialRole(issuer, "c1", "platform_admin"), false);
});

test("platform admins can issue company-scoped roles but not platform roles through company endpoints", () => {
  const issuer = credential({ credentialId: "issuer", role: "platform_admin" });
  assert.equal(canIssueCredentialRole(issuer, "c1", "company_admin"), true);
  assert.equal(canIssueCredentialRole(issuer, "c1", "company_operator"), true);
  assert.equal(canIssueCredentialRole(issuer, "c1", "company_reader"), true);
  assert.equal(canIssueCredentialRole(issuer, "c1", "platform_admin"), false);
});

test("company admins can only disable lower company-scoped credentials in their own tenant", () => {
  const issuer = credential({ credentialId: "issuer", role: "company_admin", companyId: "c1" });
  const operatorTarget = credential({ credentialId: "operator", role: "company_operator", companyId: "c1" });
  const adminTarget = credential({ credentialId: "admin", role: "company_admin", companyId: "c1" });
  const foreignTarget = credential({ credentialId: "foreign", role: "company_operator", companyId: "c2" });

  assert.equal(canDisableCredential(issuer, operatorTarget), true);
  assert.equal(canDisableCredential(issuer, adminTarget), false);
  assert.equal(canDisableCredential(issuer, foreignTarget), false);
});

test("operators can rotate only their own credential while company admins can rotate lower tenant credentials", () => {
  const operator = credential({ credentialId: "operator", role: "company_operator", companyId: "c1" });
  const otherOperator = credential({ credentialId: "other", role: "company_operator", companyId: "c1" });
  const admin = credential({ credentialId: "admin", role: "company_admin", companyId: "c1" });

  assert.equal(canRotateCredential(operator, operator), true);
  assert.equal(canRotateCredential(operator, otherOperator), false);
  assert.equal(canRotateCredential(admin, otherOperator), true);
  assert.equal(canRotateCredential(admin, admin), true);
});
