import http from "node:http";
import crypto from "node:crypto";
import { makeAuditReplayWorkerFromEnv } from "./audit-replay-worker.js";
import {
  canAccessCompany,
  canCreateTask,
  canDisableCredential,
  canIssueCredentialRole,
  canManageCredentials,
  canRotateCredential,
  canWriteCompany,
} from "./access.js";
import { ChipKernel } from "./kernel.js";
import type { ApiCredential, AuditCategory, EngineConnection, TaskRequest } from "./contracts.js";
import { makeFrontierRunnerFromEnv } from "./frontier-runner.js";
import { AuthRateLimiter } from "./rate-limit.js";
import { makeSetupRunnerFromEnv } from "./setup-runner.js";
import { makeSkillInstallRunnerFromEnv } from "./skill-install-runner.js";
import { renderWebAppHtml, renderWebAppScript, renderWebAppStyles } from "./web-app.js";
import {
  parseChannelActivationPayload,
  parseChannelPayload,
  parseFrontierDispatchPayload,
  parseFrontierRecoveryPayload,
  parseFrontierMergePayload,
  parseFrontierObjectivePayload,
  parseFrontierShardPlanPayload,
  parseFrontierTriagePayload,
  parseFrontierValidationPayload,
  parseSetupDispatchPayload,
  parseSetupResumePayload,
  parseSetupStepUpdatePayload,
  ValidationError,
  parseDiscoveredProjectAdoptionPayload,
  parseEngineConnectionPayload,
  parseEngineVerificationPayload,
  parseCredentialIssuePayload,
  parseCredentialRotationPayload,
  parseMemoryCreatePayload,
  parseOpenClawSkillImportPayload,
  parseOwnerHandoffExchangePayload,
  parseOwnerLoginPayload,
  parseOwnerProfilePayload,
  parsePolicyPatchPayload,
  parseProjectActivationPayload,
  parseProjectRootPayload,
  parseRecoveryStatePayload,
  parseSkillAdapterReviewPayload,
  parseSkillInstallationUpdatePayload,
  parseSkillInstallPayload,
  parseStagedRevisionPayload,
  parseTaskRequestPayload,
} from "./validation.js";

const kernel = new ChipKernel();
const auditReplayWorker = makeAuditReplayWorkerFromEnv(kernel);
const frontierRunner = makeFrontierRunnerFromEnv(kernel);
const setupRunner = makeSetupRunnerFromEnv(kernel);
const skillInstallRunner = makeSkillInstallRunnerFromEnv(kernel);
const MAX_BODY_BYTES = 1024 * 1024;
const OWNER_SESSION_COOKIE = "chipos_session";
const OWNER_SESSION_MAX_AGE_SECONDS = 14 * 24 * 60 * 60;
const webAppHtml = renderWebAppHtml();
const webAppCss = renderWebAppStyles();
const webAppScript = renderWebAppScript();
const authRateLimiter = new AuthRateLimiter({
  windowMs: Number(process.env.CHIPOS_AUTH_WINDOW_MS || 60_000),
  maxFailures: Number(process.env.CHIPOS_AUTH_MAX_FAILURES || 5),
});
const ownerLoginRateLimiter = new AuthRateLimiter({
  windowMs: Number(process.env.CHIPOS_OWNER_LOGIN_WINDOW_MS || 60_000),
  maxFailures: Number(process.env.CHIPOS_OWNER_LOGIN_MAX_FAILURES || 5),
});

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    ...buildSharedSecurityHeaders(),
    "cache-control": "no-store",
    "content-type": "application/json; charset=utf-8",
  });
  res.end(JSON.stringify(body, null, 2));
}

function sendText(
  res: http.ServerResponse,
  status: number,
  body: string,
  contentType: "text/html" | "text/css" | "text/javascript"
): void {
  const isHtml = contentType === "text/html";
  res.writeHead(status, {
    ...buildSharedSecurityHeaders(),
    ...(isHtml ? buildHtmlSecurityHeaders() : {}),
    ...(isHtml ? { "cache-control": "no-store" } : {}),
    "content-type": `${contentType}; charset=utf-8`,
  });
  res.end(body);
}

function appendCookie(res: http.ServerResponse, cookie: string): void {
  const existing = res.getHeader("Set-Cookie");
  if (!existing) {
    res.setHeader("Set-Cookie", cookie);
    return;
  }
  const next = Array.isArray(existing) ? [...existing, cookie] : [String(existing), cookie];
  res.setHeader("Set-Cookie", next);
}

function sendError(res: http.ServerResponse, status: number, message: string): void {
  sendJson(res, status, { error: message });
}

function plusDays(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function parsePositiveIntegerQuery(value: string | null): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new ValidationError("Expected a positive integer query parameter");
  }
  return Math.floor(parsed);
}

function parseBooleanQuery(value: string | null): boolean | undefined {
  if (value == null || value === "") return undefined;
  const normalized = String(value).trim().toLowerCase();
  if (normalized === "1" || normalized === "true" || normalized === "yes") return true;
  if (normalized === "0" || normalized === "false" || normalized === "no") return false;
  throw new ValidationError("Expected a boolean query parameter");
}

function parseCommaSeparatedQuery(value: string | null): string[] | undefined {
  if (!value) return undefined;
  const items = value
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  return items.length ? items : undefined;
}

function readCookie(req: http.IncomingMessage, name: string): string | undefined {
  const raw = String(req.headers.cookie || "");
  if (!raw) return undefined;
  for (const segment of raw.split(";")) {
    const [rawName, ...rest] = segment.trim().split("=");
    if (rawName !== name) continue;
    return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

function shouldUseSecureCookies(req: http.IncomingMessage): boolean {
  if (process.env.CHIPOS_SECURE_COOKIES === "1") return true;
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "").toLowerCase();
  return forwardedProto === "https";
}

function buildSharedSecurityHeaders(): Record<string, string> {
  return {
    "permissions-policy": "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
  };
}

function buildHtmlSecurityHeaders(): Record<string, string> {
  return {
    "content-security-policy":
      "default-src 'self'; base-uri 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; img-src 'self' data:; object-src 'none'; script-src 'self'; style-src 'self'",
  };
}

function isUnsafeMethod(method: string | undefined): boolean {
  const normalized = String(method || "GET").toUpperCase();
  return normalized === "POST" || normalized === "PUT" || normalized === "PATCH" || normalized === "DELETE";
}

function readHeaderValue(req: http.IncomingMessage, name: string): string {
  const raw = req.headers[name];
  if (Array.isArray(raw)) return String(raw[0] || "").trim();
  return String(raw || "").trim();
}

function expectedRequestOrigin(req: http.IncomingMessage): string | null {
  const host = readHeaderValue(req, "host");
  if (!host) return null;
  const forwardedProto = readHeaderValue(req, "x-forwarded-proto").toLowerCase();
  const isEncryptedSocket = Boolean(
    req.socket && typeof req.socket === "object" && "encrypted" in req.socket && (req.socket as { encrypted?: boolean }).encrypted
  );
  const protocol = forwardedProto || (isEncryptedSocket ? "https" : "http");
  return `${protocol}://${host}`;
}

function ensureSameOriginBrowserRequest(req: http.IncomingMessage): string | null {
  if (!isUnsafeMethod(req.method)) return null;
  const secFetchSite = readHeaderValue(req, "sec-fetch-site").toLowerCase();
  if (secFetchSite && !["same-origin", "same-site", "none"].includes(secFetchSite)) {
    return "Cross-site browser request blocked";
  }
  const expectedOrigin = expectedRequestOrigin(req);
  if (!expectedOrigin) return null;
  const origin = readHeaderValue(req, "origin");
  if (origin && origin !== expectedOrigin) {
    return "Cross-site browser request blocked";
  }
  const referer = readHeaderValue(req, "referer");
  if (!origin && referer) {
    try {
      if (new URL(referer).origin !== expectedOrigin) {
        return "Cross-site browser request blocked";
      }
    } catch {
      return "Cross-site browser request blocked";
    }
  }
  return null;
}

function makeSessionCookie(req: http.IncomingMessage, sessionId: string): string {
  const parts = [
    `${OWNER_SESSION_COOKIE}=${encodeURIComponent(sessionId)}`,
    "Path=/",
    `Max-Age=${OWNER_SESSION_MAX_AGE_SECONDS}`,
    "HttpOnly",
    "SameSite=Strict",
  ];
  if (shouldUseSecureCookies(req)) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

function clearSessionCookie(req: http.IncomingMessage): string {
  const parts = [
    `${OWNER_SESSION_COOKIE}=`,
    "Path=/",
    "Max-Age=0",
    "HttpOnly",
    "SameSite=Strict",
  ];
  if (shouldUseSecureCookies(req)) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

function credentialResponse(entry: ApiCredential) {
  return {
    credentialId: entry.credentialId,
    companyId: entry.companyId || null,
    role: entry.role,
    label: entry.label,
    status: entry.status,
    createdAt: entry.createdAt,
    lastUsedAt: entry.lastUsedAt || null,
    expiresAt: entry.expiresAt || null,
    disabledAt: entry.disabledAt || null,
    disabledReason: entry.disabledReason || null,
    replacedByCredentialId: entry.replacedByCredentialId || null,
    rotatedFromCredentialId: entry.rotatedFromCredentialId || null,
  };
}

function auditActor(credential: ApiCredential) {
  return {
    actorCredentialId: credential.credentialId,
    actorRole: credential.role,
  };
}

function recordAuditFailure(input: {
  credential?: ApiCredential | null;
  companyId?: string;
  category: AuditCategory;
  action: string;
  targetType?: string;
  targetId?: string;
  details?: Record<string, unknown>;
}): void {
  try {
    kernel.recordAuditEvent({
      companyId: input.companyId,
      category: input.category,
      action: input.action,
      outcome: "failure",
      ...(input.credential ? auditActor(input.credential) : {}),
      targetType: input.targetType,
      targetId: input.targetId,
      details: input.details,
    });
  } catch {
    // Audit should not break request handling.
  }
}

function readJson(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    req.on("data", (chunk) => {
      const buffer = Buffer.from(chunk);
      totalBytes += buffer.byteLength;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(new Error("Request body too large"));
        req.destroy();
        return;
      }
      chunks.push(buffer);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function extractApiKey(req: http.IncomingMessage): string {
  const authHeader = String(req.headers.authorization || "").trim();
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    return authHeader.slice(7).trim();
  }
  const apiKeyHeader = req.headers["x-api-key"];
  const headerKey = Array.isArray(apiKeyHeader) ? String(apiKeyHeader[0] || "").trim() : String(apiKeyHeader || "").trim();
  if (headerKey) return headerKey;
  return "";
}

function extractSessionId(req: http.IncomingMessage): string {
  return String(readCookie(req, OWNER_SESSION_COOKIE) || "").trim();
}

function authenticateOptionalRequest(req: http.IncomingMessage): ApiCredential | null {
  const apiKey = extractApiKey(req);
  if (apiKey) return kernel.authenticate(apiKey);
  const sessionId = extractSessionId(req);
  if (sessionId) return kernel.authenticateOwnerSession(sessionId);
  return null;
}

function authLimiterKey(
  req: http.IncomingMessage,
  authSource: "missing" | "api_key" | "session",
  companyId?: string
): string {
  const remoteAddress = req.socket.remoteAddress || "unknown";
  return `${remoteAddress}:${companyId || "global"}:${authSource}`;
}

function handoffExchangeLimiterKey(req: http.IncomingMessage): string {
  const remoteAddress = req.socket.remoteAddress || "unknown";
  return `${remoteAddress}:owner_handoff_exchange`;
}

function ownerLoginLimiterKey(req: http.IncomingMessage, companyId: string, email: string): string {
  const remoteAddress = req.socket.remoteAddress || "unknown";
  const fingerprint = crypto.createHash("sha256").update(`${companyId}:${email}`).digest("hex").slice(0, 12);
  return `${remoteAddress}:${fingerprint}`;
}

function authenticateRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  pathParts: string[],
  url: URL
): ApiCredential | null {
  const hintedCompanyId = pathParts[0] === "companies" ? pathParts[1] : undefined;
  const apiKey = extractApiKey(req);
  const sessionId = extractSessionId(req);
  const authSource = apiKey ? "api_key" : sessionId ? "session" : "missing";
  const limiterKey = authLimiterKey(req, authSource, hintedCompanyId);
  if (!apiKey && !sessionId) {
    const blocked = authRateLimiter.check(limiterKey);
    if (!blocked.allowed) {
      recordAuditFailure({
        companyId: hintedCompanyId,
        category: "credential",
        action: "auth_rate_limited",
        targetType: "http_request",
        details: {
          method: req.method || "GET",
          path: url.pathname,
          retryAfterMs: blocked.retryAfterMs || 0,
        },
      });
      sendError(res, 429, "Too many failed authentication attempts");
      return null;
    }
    const decision = authRateLimiter.registerFailure(limiterKey);
    recordAuditFailure({
      companyId: hintedCompanyId,
      category: "credential",
      action: "auth_missing_api_key",
      targetType: "http_request",
      details: {
        method: req.method || "GET",
        path: url.pathname,
      },
    });
    if (!decision.allowed) {
      recordAuditFailure({
        companyId: hintedCompanyId,
        category: "credential",
        action: "auth_rate_limited",
        targetType: "http_request",
        details: {
          method: req.method || "GET",
          path: url.pathname,
          retryAfterMs: decision.retryAfterMs || 0,
        },
      });
    }
    sendError(res, decision.allowed ? 401 : 429, decision.allowed ? "Missing credentials" : "Too many failed authentication attempts");
    return null;
  }
  const credential = apiKey ? kernel.authenticate(apiKey) : kernel.authenticateOwnerSession(sessionId);
  if (credential) {
    authRateLimiter.clear(limiterKey);
    return credential;
  }
  const blocked = authRateLimiter.check(limiterKey);
  if (!blocked.allowed) {
    recordAuditFailure({
      companyId: hintedCompanyId,
      category: "credential",
      action: "auth_rate_limited",
      targetType: "http_request",
      details: {
        method: req.method || "GET",
        path: url.pathname,
        retryAfterMs: blocked.retryAfterMs || 0,
      },
    });
    sendError(res, 429, "Too many failed authentication attempts");
    return null;
  }
  const decision = authRateLimiter.registerFailure(limiterKey);
  recordAuditFailure({
    companyId: hintedCompanyId,
    category: "credential",
    action: apiKey ? "auth_invalid_api_key" : "auth_invalid_session",
    targetType: "http_request",
    details: {
      method: req.method || "GET",
      path: url.pathname,
      authSource: apiKey ? "api_key" : "web_session",
    },
  });
  if (!decision.allowed) {
    recordAuditFailure({
      companyId: hintedCompanyId,
      category: "credential",
      action: "auth_rate_limited",
      targetType: "http_request",
      details: {
        method: req.method || "GET",
        path: url.pathname,
        retryAfterMs: decision.retryAfterMs || 0,
      },
    });
  }
  sendError(res, decision.allowed ? 401 : 429, decision.allowed ? "Invalid credentials" : "Too many failed authentication attempts");
  return null;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://127.0.0.1");
  const pathParts = url.pathname.split("/").filter(Boolean);
  const browserRequestIntegrityError = ensureSameOriginBrowserRequest(req);
  if (browserRequestIntegrityError) {
    return sendError(res, 403, browserRequestIntegrityError);
  }

  if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
    return sendText(res, 200, webAppHtml, "text/html");
  }

  if (req.method === "GET" && url.pathname === "/app.css") {
    return sendText(res, 200, webAppCss, "text/css");
  }

  if (req.method === "GET" && url.pathname === "/app.js") {
    return sendText(res, 200, webAppScript, "text/javascript");
  }

  if (req.method === "GET" && url.pathname === "/health") {
    return sendJson(res, 200, { ok: true, service: "ChipOS", version: "0.1.0" });
  }

  if (pathParts[0] === "companies" && pathParts[2] === "owner" && pathParts[3] === "handoff" && pathParts[4] === "check" && req.method === "POST") {
    const companyId = pathParts[1];
    let loginEmail: string | undefined;
    try {
      const payload = parseOwnerLoginPayload(companyId, await readJson(req));
      loginEmail = payload.email;
      const limiterKey = ownerLoginLimiterKey(req, companyId, payload.email);
      const blocked = ownerLoginRateLimiter.check(limiterKey);
      if (!blocked.allowed) {
        recordAuditFailure({
          companyId,
          category: "tenant",
          action: "owner_handoff_check_rate_limited",
          targetType: "owner_profile",
          details: {
            retryAfterMs: blocked.retryAfterMs || 0,
          },
        });
        return sendError(res, 429, "Too many owner handoff attempts");
      }
      const verified = kernel.verifyOwnerLogin(payload);
      ownerLoginRateLimiter.clear(limiterKey);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "owner_handoff_check_succeeded",
        outcome: "success",
        targetType: "owner_profile",
        targetId: verified.owner.ownerId,
        details: {
          email: verified.owner.email,
        },
      });
      return sendJson(res, 200, {
        ok: true,
        owner: verified.owner,
      });
    } catch (error) {
      recordAuditFailure({
        companyId,
        category: "tenant",
        action: "owner_handoff_check_failed",
        targetType: "owner_profile",
        details: {
          path: url.pathname,
        },
      });
      const message = error instanceof Error ? error.message : "Owner handoff check failed";
      if (/invalid/i.test(message) && loginEmail) {
        const decision = ownerLoginRateLimiter.registerFailure(ownerLoginLimiterKey(req, companyId, loginEmail));
        if (!decision.allowed) {
          recordAuditFailure({
            companyId,
            category: "tenant",
            action: "owner_handoff_check_rate_limited",
            targetType: "owner_profile",
            details: {
              retryAfterMs: decision.retryAfterMs || 0,
            },
          });
          return sendError(res, 429, "Too many owner handoff attempts");
        }
      }
      return sendError(res, /invalid/i.test(message) ? 401 : 400, message);
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "owner" && pathParts[3] === "handoff" && !pathParts[4] && req.method === "POST") {
    const companyId = pathParts[1];
    let loginEmail: string | undefined;
    try {
      const payload = parseOwnerLoginPayload(companyId, await readJson(req));
      loginEmail = payload.email;
      const limiterKey = ownerLoginLimiterKey(req, companyId, payload.email);
      const blocked = ownerLoginRateLimiter.check(limiterKey);
      if (!blocked.allowed) {
        recordAuditFailure({
          companyId,
          category: "tenant",
          action: "owner_handoff_issue_rate_limited",
          targetType: "owner_profile",
          details: {
            retryAfterMs: blocked.retryAfterMs || 0,
          },
        });
        return sendError(res, 429, "Too many owner handoff attempts");
      }
      const issued = kernel.issueOwnerHandoffToken(payload);
      ownerLoginRateLimiter.clear(limiterKey);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "owner_handoff_token_issued",
        outcome: "success",
        targetType: "owner_profile",
        targetId: issued.owner.ownerId,
        details: {
          email: issued.owner.email,
          expiresAt: issued.token.expiresAt,
        },
      });
      return sendJson(res, 200, {
        owner: issued.owner,
        handoffToken: issued.token.handoffTokenId,
        expiresAt: issued.token.expiresAt,
      });
    } catch (error) {
      recordAuditFailure({
        companyId,
        category: "tenant",
        action: "owner_handoff_issue_failed",
        targetType: "owner_profile",
        details: {
          path: url.pathname,
        },
      });
      const message = error instanceof Error ? error.message : "Owner handoff failed";
      if (/invalid/i.test(message) && loginEmail) {
        const decision = ownerLoginRateLimiter.registerFailure(ownerLoginLimiterKey(req, companyId, loginEmail));
        if (!decision.allowed) {
          recordAuditFailure({
            companyId,
            category: "tenant",
            action: "owner_handoff_issue_rate_limited",
            targetType: "owner_profile",
            details: {
              retryAfterMs: decision.retryAfterMs || 0,
            },
          });
          return sendError(res, 429, "Too many owner handoff attempts");
        }
      }
      return sendError(res, /invalid/i.test(message) ? 401 : 400, message);
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "owner" && pathParts[3] === "login" && req.method === "POST") {
    const companyId = pathParts[1];
    let loginEmail: string | undefined;
    try {
      const payload = parseOwnerLoginPayload(companyId, await readJson(req));
      loginEmail = payload.email;
      const limiterKey = ownerLoginLimiterKey(req, companyId, payload.email);
      const blocked = ownerLoginRateLimiter.check(limiterKey);
      if (!blocked.allowed) {
        recordAuditFailure({
          companyId,
          category: "tenant",
          action: "owner_login_rate_limited",
          targetType: "owner_profile",
          details: {
            retryAfterMs: blocked.retryAfterMs || 0,
          },
        });
        return sendError(res, 429, "Too many owner login attempts");
      }
      const session = kernel.loginOwner(payload);
      ownerLoginRateLimiter.clear(limiterKey);
      appendCookie(res, makeSessionCookie(req, session.session.sessionId));
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "owner_login_succeeded",
        outcome: "success",
        targetType: "owner_profile",
        targetId: session.owner.ownerId,
        details: {
          email: session.owner.email,
        },
      });
      return sendJson(res, 200, {
        credential: credentialResponse(session.credential),
        owner: session.owner,
        sessionMode: "cookie",
      });
    } catch (error) {
      recordAuditFailure({
        companyId,
        category: "tenant",
        action: "owner_login_failed",
        targetType: "owner_profile",
        details: {
          path: url.pathname,
        },
      });
      const message = error instanceof Error ? error.message : "Owner login failed";
      if (/invalid/i.test(message) && loginEmail) {
        const decision = ownerLoginRateLimiter.registerFailure(ownerLoginLimiterKey(req, companyId, loginEmail));
        if (!decision.allowed) {
          recordAuditFailure({
            companyId,
            category: "tenant",
            action: "owner_login_rate_limited",
            targetType: "owner_profile",
            details: {
              retryAfterMs: decision.retryAfterMs || 0,
            },
          });
          return sendError(res, 429, "Too many owner login attempts");
        }
      }
      return sendError(res, /invalid/i.test(message) ? 401 : 400, message);
    }
  }

  if (req.method === "POST" && url.pathname === "/auth/handoff/exchange") {
    const limiterKey = handoffExchangeLimiterKey(req);
    try {
      const payload = parseOwnerHandoffExchangePayload(await readJson(req));
      const session = kernel.exchangeOwnerHandoffToken(payload.handoffToken);
      authRateLimiter.clear(limiterKey);
      appendCookie(res, makeSessionCookie(req, session.session.sessionId));
      kernel.recordAuditEvent({
        companyId: session.owner.companyId,
        category: "tenant",
        action: "owner_handoff_exchange_succeeded",
        outcome: "success",
        targetType: "owner_profile",
        targetId: session.owner.ownerId,
        details: {
          email: session.owner.email,
        },
      });
      return sendJson(res, 200, {
        credential: credentialResponse(session.credential),
        owner: session.owner,
        sessionMode: "cookie",
      });
    } catch (error) {
      const blocked = authRateLimiter.check(limiterKey);
      if (!blocked.allowed) {
        return sendError(res, 429, "Too many owner handoff exchange attempts");
      }
      const message = error instanceof Error ? error.message : "Owner handoff exchange failed";
      const decision = authRateLimiter.registerFailure(limiterKey);
      if (!decision.allowed) {
        return sendError(res, 429, "Too many owner handoff exchange attempts");
      }
      return sendError(res, /invalid|expired/i.test(message) ? 401 : 400, message);
    }
  }

  if (req.method === "POST" && url.pathname === "/auth/logout") {
    const sessionId = extractSessionId(req);
    if (sessionId) {
      const revoked = kernel.revokeOwnerSession(sessionId, "logout");
      if (revoked?.credential) {
        kernel.recordAuditEvent({
          companyId: revoked.credential.companyId,
          category: "credential",
          action: "owner_logout_succeeded",
          outcome: "success",
          ...auditActor(revoked.credential),
          targetType: "credential",
          targetId: revoked.credential.credentialId,
        });
      }
      appendCookie(res, clearSessionCookie(req));
      return sendJson(res, 200, { ok: true });
    }
    const apiKey = extractApiKey(req);
    const credential = apiKey ? kernel.authenticate(apiKey) : null;
    if (credential && credential.label === "owner session") {
      kernel.disableCredential(credential.credentialId);
      kernel.recordAuditEvent({
        companyId: credential.companyId,
        category: "credential",
        action: "owner_logout_succeeded",
        outcome: "success",
        ...auditActor(credential),
        targetType: "credential",
        targetId: credential.credentialId,
      });
    }
    appendCookie(res, clearSessionCookie(req));
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === "GET" && url.pathname === "/auth/whoami") {
    const credential = authenticateOptionalRequest(req);
    if (!credential) {
      return sendError(res, 401, "Not authenticated");
    }
    return sendJson(res, 200, {
      credentialId: credential.credentialId,
      role: credential.role,
      companyId: credential.companyId || null,
      label: credential.label,
    });
  }

  const credential = authenticateRequest(req, res, pathParts, url);
  if (!credential) return;

  if (req.method === "GET" && url.pathname === "/registry") {
    return sendJson(res, 200, kernel.getRegistry());
  }

  if (req.method === "GET" && url.pathname === "/providers/telemetry") {
    if (credential.role !== "platform_admin") {
      recordAuditFailure({
        credential,
        category: "tenant",
        action: "provider_telemetry_read_denied",
        targetType: "provider_registry",
      });
      return sendError(res, 403, "Only platform admins can read provider telemetry");
    }
    return sendJson(res, 200, {
      providers: kernel.listProviderTelemetry(),
    });
  }

  if (req.method === "GET" && url.pathname === "/audit") {
    if (credential.role !== "platform_admin") {
      recordAuditFailure({
        credential,
        category: "tenant",
        action: "audit_read_denied",
        targetType: "audit_stream",
        details: {
          scope: "global",
        },
      });
      return sendError(res, 403, "Only platform admins can read global audit");
    }
    const rawLimit = Number(url.searchParams.get("limit") || "100");
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 1000) : 100;
    const companyId = url.searchParams.get("companyId")?.trim() || undefined;
    return sendJson(res, 200, { events: kernel.listAuditEvents(companyId, limit) });
  }

  if (req.method === "GET" && url.pathname === "/audit/verify") {
    if (credential.role !== "platform_admin") {
      recordAuditFailure({
        credential,
        category: "tenant",
        action: "audit_verify_denied",
        targetType: "audit_stream",
        details: {
          scope: "global",
        },
      });
      return sendError(res, 403, "Only platform admins can verify the global audit chain");
    }
    return sendJson(res, 200, kernel.verifyAuditChain());
  }

  if (req.method === "GET" && url.pathname === "/audit/dead-letters") {
    if (credential.role !== "platform_admin") {
      recordAuditFailure({
        credential,
        category: "tenant",
        action: "audit_dead_letter_read_denied",
        targetType: "audit_mirror",
      });
      return sendError(res, 403, "Only platform admins can read audit mirror dead letters");
    }
    const rawLimit = Number(url.searchParams.get("limit") || "100");
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 1000) : 100;
    return sendJson(res, 200, {
      records: kernel.listAuditMirrorDeadLetters(limit),
    });
  }

  if (req.method === "POST" && url.pathname === "/audit/dead-letters/replay") {
    if (credential.role !== "platform_admin") {
      recordAuditFailure({
        credential,
        category: "tenant",
        action: "audit_dead_letter_replay_denied",
        targetType: "audit_mirror",
      });
      return sendError(res, 403, "Only platform admins can replay audit mirror dead letters");
    }
    const rawLimit = Number(url.searchParams.get("limit") || "50");
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 1000) : 50;
    const result = await kernel.replayAuditMirrorDeadLetters(limit);
    kernel.recordAuditEvent({
      ...auditActor(credential),
      category: "tenant",
      action: "audit_dead_letter_replayed",
      outcome: "success",
      targetType: "audit_mirror",
      details: {
        attempted: result.attempted,
        delivered: result.delivered,
        remaining: result.remaining,
      },
    });
    return sendJson(res, 200, result);
  }

  if (pathParts[0] === "companies" && pathParts[2] === "credentials" && req.method === "GET") {
    const companyId = pathParts[1];
    if (!canManageCredentials(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "credential",
        action: "credential_list_denied",
        targetType: "credential_collection",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    const credentials = kernel.listCredentials(companyId).map(credentialResponse);
    return sendJson(res, 200, { credentials });
  }

  if (pathParts[0] === "companies" && pathParts[2] === "credentials" && req.method === "POST") {
    const companyId = pathParts[1];
    if (!canManageCredentials(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "credential",
        action: "credential_issue_denied",
        targetType: "credential_collection",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseCredentialIssuePayload(await readJson(req));
      if (!canIssueCredentialRole(credential, companyId, payload.role)) {
        recordAuditFailure({
          credential,
          companyId,
          category: "credential",
          action: "credential_issue_denied",
          targetType: "credential_role",
          details: {
            requestedRole: payload.role,
          },
        });
        return sendError(res, 403, "This credential cannot issue the requested role");
      }
      const issued = kernel.issueCredential({
        companyId,
        role: payload.role,
        label: payload.label,
        expiresAt: payload.expiresInDays ? plusDays(payload.expiresInDays) : undefined,
      });
      kernel.recordAuditEvent({
        companyId,
        category: "credential",
        action: "credential_issued",
        outcome: "success",
        ...auditActor(credential),
        targetType: "credential",
        targetId: issued.credential.credentialId,
        details: {
          issuedRole: issued.credential.role,
          label: issued.credential.label,
          expiresAt: issued.credential.expiresAt || null,
        },
      });
      return sendJson(res, 201, {
        apiKey: issued.apiKey,
        credential: credentialResponse(issued.credential),
      });
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid credential payload"
      );
    }
  }

  if (pathParts[0] === "credentials" && pathParts[2] === "disable" && req.method === "POST") {
    const credentialId = pathParts[1];
    const target = kernel.getCredential(credentialId);
    if (!target) {
      return sendError(res, 404, "Credential not found");
    }
    if (!canDisableCredential(credential, target)) {
      recordAuditFailure({
        credential,
        companyId: target.companyId,
        category: "credential",
        action: "credential_disable_denied",
        targetType: "credential",
        targetId: target.credentialId,
        details: {
          targetRole: target.role,
        },
      });
      return sendError(res, 403, "Forbidden to disable this credential");
    }
    const disabled = kernel.disableCredential(credentialId);
    if (disabled) {
      kernel.recordAuditEvent({
        companyId: disabled.companyId,
        category: "credential",
        action: "credential_disabled",
        outcome: "success",
        ...auditActor(credential),
        targetType: "credential",
        targetId: disabled.credentialId,
        details: {
          targetRole: disabled.role,
          disabledReason: disabled.disabledReason || null,
        },
      });
    }
    return disabled ? sendJson(res, 200, credentialResponse(disabled)) : sendError(res, 404, "Credential not found");
  }

  if (pathParts[0] === "credentials" && pathParts[2] === "rotate" && req.method === "POST") {
    const credentialId = pathParts[1];
    const target = kernel.getCredential(credentialId);
    if (!target) {
      return sendError(res, 404, "Credential not found");
    }
    if (!canRotateCredential(credential, target)) {
      recordAuditFailure({
        credential,
        companyId: target.companyId,
        category: "credential",
        action: "credential_rotate_denied",
        targetType: "credential",
        targetId: target.credentialId,
        details: {
          targetRole: target.role,
        },
      });
      return sendError(res, 403, "Forbidden to rotate this credential");
    }
    try {
      const payload = parseCredentialRotationPayload(await readJson(req));
      const rotated = kernel.rotateCredential(credentialId, {
        label: payload.label,
        expiresAt: payload.expiresInDays ? plusDays(payload.expiresInDays) : undefined,
      });
      if (rotated) {
        kernel.recordAuditEvent({
          companyId: rotated.credential.companyId,
          category: "credential",
          action: "credential_rotated",
          outcome: "success",
          ...auditActor(credential),
          targetType: "credential",
          targetId: rotated.credential.credentialId,
          details: {
            previousCredentialId: rotated.previous.credentialId,
            previousRole: rotated.previous.role,
            expiresAt: rotated.credential.expiresAt || null,
          },
        });
        return sendJson(res, 201, {
          apiKey: rotated.apiKey,
          credential: credentialResponse(rotated.credential),
          previous: credentialResponse(rotated.previous),
        });
      }
      return sendError(res, 404, "Credential not found");
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid credential rotation payload"
      );
    }
  }

  if (req.method === "GET" && url.pathname.startsWith("/memory/")) {
    const companyId = url.pathname.split("/")[2];
    if (!canAccessCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "memory_read_denied",
        targetType: "memory",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    const query = url.searchParams;
    const workspaceId = query.get("workspaceId") || undefined;
    const beforeNodeId = query.get("beforeNodeId") || undefined;
    const workflowId = query.get("workflowId") || undefined;
    const taskId = query.get("taskId") || undefined;
    const relationshipId = query.get("relationshipId") || undefined;
    const textQuery = query.get("query") || undefined;
    const statusFacet = query.get("statusFacet") || undefined;
    const limit = parsePositiveIntegerQuery(query.get("limit"));
    const days = parsePositiveIntegerQuery(query.get("days"));
    const sinceIso =
      days && days > 0
        ? new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
        : undefined;
    const domains = query
      .getAll("domain")
      .map((entry) => String(entry || "").trim())
      .filter(Boolean);
    const tags = query
      .getAll("tag")
      .map((entry) => String(entry || "").trim())
      .filter(Boolean);
    const wantsPagedResponse =
      Boolean(workspaceId) ||
      Boolean(beforeNodeId) ||
      Boolean(workflowId) ||
      Boolean(taskId) ||
      Boolean(relationshipId) ||
      Boolean(textQuery) ||
      Boolean(statusFacet) ||
      Boolean(limit) ||
      Boolean(days) ||
      domains.length > 0 ||
      tags.length > 0;
    if (!wantsPagedResponse) {
      return sendJson(res, 200, kernel.getMemory(companyId));
    }
    return sendJson(
      res,
      200,
      kernel.pageMemory({
        companyId,
        workspaceId,
        beforeNodeId,
        workflowId,
        taskId,
        relationshipId,
        query: textQuery,
        statusFacet:
          statusFacet === "attention" || statusFacet === "stable"
            ? statusFacet
            : undefined,
        limit,
        sinceIso,
        domains: domains.length ? (domains as never) : undefined,
        tags: tags.length ? tags : undefined,
      })
    );
  }

  if (pathParts[0] === "companies" && pathParts[2] === "policy" && req.method === "GET") {
    const companyId = pathParts[1];
    if (!canAccessCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "policy",
        action: "policy_read_denied",
        targetType: "policy",
        targetId: companyId,
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    const policy = kernel.getCompanyPolicy(companyId);
    return policy ? sendJson(res, 200, policy) : sendError(res, 404, "Company policy not found");
  }

  if (pathParts[0] === "companies" && pathParts[2] === "policy" && req.method === "PUT") {
    try {
      const companyId = pathParts[1];
      if (!canWriteCompany(credential, companyId)) {
        recordAuditFailure({
          credential,
          companyId,
          category: "policy",
          action: "policy_write_denied",
          targetType: "policy",
          targetId: companyId,
        });
        return sendError(res, 403, "Forbidden for this company");
      }
      const payload = parsePolicyPatchPayload(await readJson(req));
      const policy = kernel.setCompanyPolicy(companyId, {
        primaryJurisdiction: payload.primaryJurisdiction as never,
        deploymentMode: payload.deploymentMode as never,
        defaultDataRegion: payload.defaultDataRegion,
        executionBias: payload.executionBias,
        allowedProviderClasses: payload.allowedProviderClasses as never,
        requireLocalForRestrictedData: payload.requireLocalForRestrictedData,
        allowCrossBorderTransfer: payload.allowCrossBorderTransfer,
        allowCloudTraining: payload.allowCloudTraining,
        approvedCloudVendors: payload.approvedCloudVendors,
        retentionDays: payload.retentionDays,
        notes: payload.notes,
      });
      kernel.recordAuditEvent({
        companyId,
        category: "policy",
        action: "policy_updated",
        outcome: "success",
        ...auditActor(credential),
        targetType: "policy",
        targetId: companyId,
        details: {
          primaryJurisdiction: policy.primaryJurisdiction,
          deploymentMode: policy.deploymentMode,
          executionBias: policy.executionBias,
          retentionDays: policy.retentionDays,
        },
      });
      return sendJson(res, 200, policy);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid company policy payload"
      );
    }
  }

  if (req.method === "POST" && url.pathname.startsWith("/memory/")) {
    const companyId = url.pathname.split("/")[2];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "memory_write_denied",
        targetType: "memory",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseMemoryCreatePayload(companyId, await readJson(req));
      const created = kernel.addMemory(companyId, {
        domain: payload.domain,
        companyId,
        workspaceId: payload.workspaceId,
        actorId: payload.actorId,
        taskId: payload.taskId,
        relationshipId: payload.relationshipId,
        workflowId: payload.workflowId,
        title: payload.title,
        body: payload.body,
        tags: payload.tags,
        glyphs: payload.glyphs as never[],
        confidence: payload.confidence,
      });
      return sendJson(res, 201, created);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid memory payload"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "export" && req.method === "GET") {
    const companyId = pathParts[1];
    if (!canAccessCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "company_export_denied",
        targetType: "company",
        targetId: companyId,
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    kernel.recordAuditEvent({
      companyId,
      category: "tenant",
      action: "company_exported",
      outcome: "success",
      ...auditActor(credential),
      targetType: "company",
      targetId: companyId,
    });
    return sendJson(res, 200, kernel.exportCompanyData(companyId));
  }

  if (pathParts[0] === "companies" && pathParts[2] === "data" && req.method === "DELETE") {
    const companyId = pathParts[1];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "company_delete_denied",
        targetType: "company",
        targetId: companyId,
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    const deleted = kernel.deleteCompanyData(companyId);
    kernel.recordAuditEvent({
      companyId,
      category: "tenant",
      action: "company_deleted",
      outcome: "success",
      ...auditActor(credential),
      targetType: "company",
      targetId: companyId,
      details: deleted,
    });
    return sendJson(res, 200, deleted);
  }

  if (pathParts[0] === "companies" && pathParts[2] === "audit" && req.method === "GET") {
    const companyId = pathParts[1];
    if (!canAccessCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "audit_read_denied",
        targetType: "audit_stream",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    const rawLimit = Number(url.searchParams.get("limit") || "100");
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 1000) : 100;
    return sendJson(res, 200, { events: kernel.listAuditEvents(companyId, limit) });
  }

  if (pathParts[0] === "companies" && pathParts[2] === "instance" && req.method === "GET") {
    const companyId = pathParts[1];
    if (!canAccessCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "instance_read_denied",
        targetType: "instance_state",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    return sendJson(res, 200, {
      owner: kernel.getOwnerProfile(companyId),
      projects: kernel.listProjectRoots(companyId),
      channels: kernel.listChannels(companyId),
      engines: kernel.listEngineConnections(companyId),
      skills: kernel.listSkillInstallations(companyId),
      stagedRevisions: kernel.listStagedRevisions(companyId),
      recovery: kernel.getRecoveryState(companyId),
    });
  }

  if (pathParts[0] === "companies" && pathParts[2] === "onboarding" && req.method === "GET") {
    const companyId = pathParts[1];
    if (!canAccessCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "onboarding_read_denied",
        targetType: "onboarding_state",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const workspaceId = String(url.searchParams.get("workspaceId") || "").trim();
      if (!workspaceId) {
        return sendError(res, 422, "workspaceId is required");
      }
      const limit = parsePositiveIntegerQuery(url.searchParams.get("limit"));
      const discoveryLimit = parsePositiveIntegerQuery(url.searchParams.get("discoveryLimit"));
      const maxDepth = parsePositiveIntegerQuery(url.searchParams.get("maxDepth"));
      const roots = parseCommaSeparatedQuery(url.searchParams.get("roots"));
      const snapshot = kernel.getOnboardingSnapshot({
        companyId,
        workspaceId,
        limit,
        discoveryLimit,
        maxDepth,
        roots,
      });
      return sendJson(res, 200, snapshot);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid onboarding query"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "setup" && pathParts.length === 3 && req.method === "GET") {
    const companyId = pathParts[1];
    if (!canAccessCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "setup_progress_read_denied",
        targetType: "setup_progress",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const workspaceId = String(url.searchParams.get("workspaceId") || "").trim();
      if (!workspaceId) {
        return sendError(res, 422, "workspaceId is required");
      }
      const roots = parseCommaSeparatedQuery(url.searchParams.get("roots"));
      const maxDepth = parsePositiveIntegerQuery(url.searchParams.get("maxDepth"));
      const snapshot = kernel.getSetupProgress({
        companyId,
        workspaceId,
        roots,
        maxDepth,
      });
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "setup_progress_read",
        outcome: "success",
        ...auditActor(credential),
        targetType: "setup_progress",
        targetId: snapshot.plan.setupPlanId,
        details: {
          workspaceId,
          status: snapshot.plan.status,
          percentComplete: snapshot.plan.percentComplete,
        },
      });
      return sendJson(res, 200, snapshot);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid setup progress query"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "setup" && pathParts[3] === "resume" && pathParts.length === 4 && req.method === "POST") {
    const companyId = pathParts[1];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "setup_resume_denied",
        targetType: "setup_progress",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseSetupResumePayload(companyId, await readJson(req));
      const snapshot = kernel.resumeSetup(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "setup_resumed",
        outcome: "success",
        ...auditActor(credential),
        targetType: "setup_progress",
        targetId: snapshot.plan.setupPlanId,
        details: {
          workspaceId: payload.workspaceId,
          status: snapshot.plan.status,
          percentComplete: snapshot.plan.percentComplete,
        },
      });
      return sendJson(res, 200, snapshot);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid setup resume payload"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "setup" && pathParts[3] === "pause" && pathParts.length === 4 && req.method === "POST") {
    const companyId = pathParts[1];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "setup_pause_denied",
        targetType: "setup_progress",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseSetupResumePayload(companyId, await readJson(req));
      const snapshot = kernel.pauseSetup(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "setup_paused",
        outcome: "success",
        ...auditActor(credential),
        targetType: "setup_progress",
        targetId: snapshot.plan.setupPlanId,
        details: {
          workspaceId: payload.workspaceId,
          status: snapshot.plan.status,
          percentComplete: snapshot.plan.percentComplete,
        },
      });
      return sendJson(res, 200, snapshot);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid setup pause payload"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "setup" && pathParts[3] === "dispatch" && pathParts.length === 4 && req.method === "POST") {
    const companyId = pathParts[1];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "setup_dispatch_denied",
        targetType: "setup_progress",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseSetupDispatchPayload(companyId, await readJson(req));
      const result = await kernel.dispatchNextSetupExecution(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "setup_dispatched",
        outcome: "success",
        ...auditActor(credential),
        targetType: "setup_step",
        targetId: result.execution.setupStepId,
        details: {
          workspaceId: payload.workspaceId,
          taskId: result.task?.taskId || null,
          taskStatus: result.task?.status || null,
          requestedAppId: result.execution.requestedAppId,
          executionMode: result.execution.executionMode,
          automatic: payload.automatic,
        },
      });
      return sendJson(res, 200, result);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid setup dispatch payload"
      );
    }
  }

  if (
    pathParts[0] === "companies" &&
    pathParts[2] === "setup" &&
    pathParts[3] === "steps" &&
    pathParts.length === 5 &&
    req.method === "PUT"
  ) {
    const companyId = pathParts[1];
    const setupStepId = pathParts[4];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "setup_step_update_denied",
        targetType: "setup_step",
        targetId: setupStepId,
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseSetupStepUpdatePayload(companyId, setupStepId, await readJson(req));
      const snapshot = kernel.updateSetupStep(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "setup_step_updated",
        outcome: "success",
        ...auditActor(credential),
        targetType: "setup_step",
        targetId: setupStepId,
        details: {
          workspaceId: payload.workspaceId,
          status: payload.status,
          percentComplete: snapshot.plan.percentComplete,
        },
      });
      return sendJson(res, 200, snapshot);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid setup step update payload"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "chat" && pathParts[3] === "bootstrap" && req.method === "GET") {
    const companyId = pathParts[1];
    if (!canAccessCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "chat_bootstrap_read_denied",
        targetType: "chat_session_bootstrap",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const workspaceId = String(url.searchParams.get("workspaceId") || "").trim();
      if (!workspaceId) {
        return sendError(res, 422, "workspaceId is required");
      }
      const channelId = String(url.searchParams.get("channelId") || "").trim() || undefined;
      const limit = parsePositiveIntegerQuery(url.searchParams.get("limit"));
      const discoveryLimit = parsePositiveIntegerQuery(url.searchParams.get("discoveryLimit"));
      const maxDepth = parsePositiveIntegerQuery(url.searchParams.get("maxDepth"));
      const taskLimit = parsePositiveIntegerQuery(url.searchParams.get("taskLimit"));
      const includeHistory = parseBooleanQuery(url.searchParams.get("includeHistory"));
      const roots = parseCommaSeparatedQuery(url.searchParams.get("roots"));
      const bootstrap = kernel.getChatSessionBootstrap({
        companyId,
        workspaceId,
        channelId,
        limit,
        discoveryLimit,
        maxDepth,
        roots,
        taskLimit,
        includeHistory,
      });
      return sendJson(res, 200, bootstrap);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid chat bootstrap query"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "chat" && pathParts[3] === "guidance" && req.method === "GET") {
    const companyId = pathParts[1];
    if (!canAccessCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "chat_guidance_read_denied",
        targetType: "chat_session_guidance",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const workspaceId = String(url.searchParams.get("workspaceId") || "").trim();
      if (!workspaceId) {
        return sendError(res, 422, "workspaceId is required");
      }
      const channelId = String(url.searchParams.get("channelId") || "").trim() || undefined;
      const discoveryLimit = parsePositiveIntegerQuery(url.searchParams.get("discoveryLimit"));
      const maxDepth = parsePositiveIntegerQuery(url.searchParams.get("maxDepth"));
      const roots = parseCommaSeparatedQuery(url.searchParams.get("roots"));
      const guidance = kernel.getChatSessionGuidance({
        companyId,
        workspaceId,
        channelId,
        discoveryLimit,
        maxDepth,
        roots,
      });
      return sendJson(res, 200, guidance);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid chat guidance query"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "owner" && req.method === "PUT") {
    const companyId = pathParts[1];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "owner_profile_write_denied",
        targetType: "owner_profile",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseOwnerProfilePayload(companyId, await readJson(req));
      const owner = kernel.upsertOwnerProfile(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "owner_profile_updated",
        outcome: "success",
        ...auditActor(credential),
        targetType: "owner_profile",
        targetId: owner.ownerId,
        details: {
          preferredLanguage: owner.preferredLanguage,
          email: owner.email,
        },
      });
      return sendJson(res, 200, owner);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid owner profile payload"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "projects" && pathParts.length === 3 && req.method === "POST") {
    const companyId = pathParts[1];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "project_create_denied",
        targetType: "project_root",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseProjectRootPayload(companyId, await readJson(req));
      const project = kernel.createProjectRoot(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "project_created",
        outcome: "success",
        ...auditActor(credential),
        targetType: "project_root",
        targetId: project.projectId,
        details: {
          rootPath: project.rootPath,
          source: project.source,
        },
      });
      return sendJson(res, 201, project);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid project payload"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "projects" && pathParts.length === 5 && pathParts[4] === "activate" && req.method === "POST") {
    const companyId = pathParts[1];
    const projectId = pathParts[3];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "project_activate_denied",
        targetType: "project_root",
        targetId: projectId,
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseProjectActivationPayload(companyId, projectId, await readJson(req));
      const activated = kernel.activateProject(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "project_activated",
        outcome: "success",
        ...auditActor(credential),
        targetType: "project_root",
        targetId: activated.project.projectId,
        details: {
          workspaceId: payload.workspaceId,
          channelId: activated.channel.channelId,
          channelName: activated.channel.name,
        },
      });
      return sendJson(res, 200, activated);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid project activation payload"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "projects" && pathParts[3] === "adopt-discovered" && req.method === "POST") {
    const companyId = pathParts[1];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "project_adopt_denied",
        targetType: "project_root",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseDiscoveredProjectAdoptionPayload(companyId, await readJson(req));
      const adopted = kernel.adoptDiscoveredProject(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "project_adopted",
        outcome: "success",
        ...auditActor(credential),
        targetType: "project_root",
        targetId: adopted.project.projectId,
        details: {
          workspaceId: payload.workspaceId,
          rootPath: adopted.project.rootPath,
          channelId: adopted.channel.channelId,
          channelName: adopted.channel.name,
        },
      });
      return sendJson(res, 201, adopted);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid discovered project adoption payload"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "projects" && pathParts[3] === "discover" && req.method === "GET") {
    const companyId = pathParts[1];
    if (!canAccessCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "project_discovery_denied",
        targetType: "project_discovery",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const workspaceId = url.searchParams.get("workspaceId") || undefined;
      const limit = parsePositiveIntegerQuery(url.searchParams.get("limit"));
      const maxDepth = parsePositiveIntegerQuery(url.searchParams.get("maxDepth"));
      const roots = parseCommaSeparatedQuery(url.searchParams.get("roots"));
      const candidates = kernel.discoverProjectCandidates({
        companyId,
        workspaceId,
        roots,
        limit,
        maxDepth,
      });
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "project_discovery_run",
        outcome: "success",
        ...auditActor(credential),
        targetType: "project_discovery",
        targetId: companyId,
        details: {
          workspaceId: workspaceId || null,
          candidateCount: candidates.length,
          roots: roots || null,
        },
      });
      return sendJson(res, 200, {
        candidates,
        hasMore:
          kernel.discoverProjectCandidates({
            companyId,
            workspaceId,
            roots,
            limit: Math.min((limit || 20) + 1, 100),
            maxDepth,
          }).length > candidates.length,
      });
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid project discovery query"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "channels" && req.method === "GET" && pathParts.length === 3) {
    const companyId = pathParts[1];
    if (!canAccessCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "channel_list_denied",
        targetType: "channel",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const workspaceId = String(url.searchParams.get("workspaceId") || "").trim() || undefined;
      return sendJson(res, 200, {
        channels: kernel.listChannels(companyId, workspaceId),
      });
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid channel list query"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "channels" && pathParts.length === 3 && req.method === "POST") {
    const companyId = pathParts[1];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "channel_create_denied",
        targetType: "channel",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseChannelPayload(companyId, await readJson(req));
      const boundProject = kernel.getProjectRoot(payload.boundProjectId);
      if (!boundProject || boundProject.companyId !== companyId) {
        return sendError(res, 422, "boundProjectId must reference an existing company project");
      }
      if (payload.parentChannelId) {
        const parentChannel = kernel.getChannel(payload.parentChannelId);
        if (!parentChannel || parentChannel.companyId !== companyId || parentChannel.workspaceId !== payload.workspaceId) {
          return sendError(res, 422, "parentChannelId must reference an existing company channel in the same workspace");
        }
      }
      const channel = kernel.createChannel(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "channel_created",
        outcome: "success",
        ...auditActor(credential),
        targetType: "channel",
        targetId: channel.channelId,
        details: {
          kind: channel.kind,
          boundProjectId: channel.boundProjectId,
          parentChannelId: channel.parentChannelId || null,
        },
      });
      return sendJson(res, 201, channel);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid channel payload"
      );
    }
  }

  if (
    pathParts[0] === "companies" &&
    pathParts[2] === "channels" &&
    pathParts[4] === "activate" &&
    pathParts.length === 5 &&
    req.method === "POST"
  ) {
    const companyId = pathParts[1];
    const channelId = pathParts[3];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "channel_activate_denied",
        targetType: "channel",
        targetId: channelId,
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseChannelActivationPayload(companyId, channelId, await readJson(req));
      const activated = kernel.activateChannel(payload);
      const channel = activated.channel;
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "channel_activated",
        outcome: "success",
        ...auditActor(credential),
        targetType: "channel",
        targetId: channel.channelId,
        details: {
          workspaceId: payload.workspaceId,
          boundProjectId: channel.boundProjectId,
          parentChannelId: channel.parentChannelId || null,
        },
      });
      return sendJson(res, 200, activated);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid channel activation payload"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "frontiers" && req.method === "GET" && pathParts.length === 3) {
    const companyId = pathParts[1];
    if (!canAccessCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "frontier_list_denied",
        targetType: "frontier",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const workspaceId = String(url.searchParams.get("workspaceId") || "").trim() || undefined;
      const frontiers = kernel.listFrontierObjectives(companyId, workspaceId);
      return sendJson(res, 200, {
        frontiers,
        coverage: frontiers.map((entry) => kernel.getFrontierCoverage(entry.frontierId)).filter(Boolean),
      });
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid frontier list query"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "frontiers" && pathParts.length === 3 && req.method === "POST") {
    const companyId = pathParts[1];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "frontier_create_denied",
        targetType: "frontier",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseFrontierObjectivePayload(companyId, await readJson(req));
      const frontier = kernel.createFrontierObjective(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "frontier_created",
        outcome: "success",
        ...auditActor(credential),
        targetType: "frontier",
        targetId: frontier.frontierId,
        details: {
          workspaceId: payload.workspaceId,
          kind: frontier.kind,
          shardStrategy: frontier.shardStrategy,
        },
      });
      return sendJson(res, 201, frontier);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid frontier objective payload"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "frontiers" && pathParts.length === 4 && req.method === "GET") {
    const companyId = pathParts[1];
    const frontierId = pathParts[3];
    if (!canAccessCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "frontier_detail_denied",
        targetType: "frontier",
        targetId: frontierId,
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      return sendJson(res, 200, kernel.getFrontierSnapshot({ companyId, frontierId }));
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid frontier detail request"
      );
    }
  }

  if (
    pathParts[0] === "companies" &&
    pathParts[2] === "frontiers" &&
    pathParts[4] === "shards" &&
    pathParts[5] === "plan" &&
    pathParts.length === 6 &&
    req.method === "POST"
  ) {
    const companyId = pathParts[1];
    const frontierId = pathParts[3];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "frontier_shard_plan_denied",
        targetType: "frontier",
        targetId: frontierId,
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseFrontierShardPlanPayload(companyId, frontierId, await readJson(req));
      const planned = kernel.planFrontierShards(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "frontier_shards_planned",
        outcome: "success",
        ...auditActor(credential),
        targetType: "frontier",
        targetId: frontierId,
        details: {
          shardCount: planned.shards.length,
        },
      });
      return sendJson(res, 200, planned);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid frontier shard plan payload"
      );
    }
  }

  if (
    pathParts[0] === "companies" &&
    pathParts[2] === "frontiers" &&
    pathParts[4] === "dispatch" &&
    pathParts.length === 5 &&
    req.method === "POST"
  ) {
    const companyId = pathParts[1];
    const frontierId = pathParts[3];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "frontier_dispatch_denied",
        targetType: "frontier",
        targetId: frontierId,
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseFrontierDispatchPayload(companyId, frontierId, await readJson(req));
      const result = await kernel.dispatchNextFrontierExecution(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "frontier_dispatched",
        outcome: "success",
        ...auditActor(credential),
        targetType: "frontier_shard",
        targetId: result.shard.shardId,
        details: {
          frontierId,
          taskId: result.task.taskId,
          taskStatus: result.task.status,
          automatic: payload.automatic,
        },
      });
      return sendJson(res, 200, result);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid frontier dispatch payload"
      );
    }
  }

  if (
    pathParts[0] === "companies" &&
    pathParts[2] === "frontiers" &&
    pathParts[4] === "pause" &&
    pathParts.length === 5 &&
    req.method === "POST"
  ) {
    const companyId = pathParts[1];
    const frontierId = pathParts[3];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "frontier_pause_denied",
        targetType: "frontier",
        targetId: frontierId,
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const result = kernel.pauseFrontierObjective({
        companyId,
        frontierId,
      });
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "frontier_paused",
        outcome: "success",
        ...auditActor(credential),
        targetType: "frontier",
        targetId: frontierId,
        details: {
          status: result.frontier.status,
        },
      });
      return sendJson(res, 200, result);
    } catch (error) {
      return sendError(res, 400, error instanceof Error ? error.message : "Invalid frontier pause request");
    }
  }

  if (
    pathParts[0] === "companies" &&
    pathParts[2] === "frontiers" &&
    pathParts[4] === "resume" &&
    pathParts.length === 5 &&
    req.method === "POST"
  ) {
    const companyId = pathParts[1];
    const frontierId = pathParts[3];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "frontier_resume_denied",
        targetType: "frontier",
        targetId: frontierId,
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const result = kernel.resumeFrontierObjective({
        companyId,
        frontierId,
      });
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "frontier_resumed",
        outcome: "success",
        ...auditActor(credential),
        targetType: "frontier",
        targetId: frontierId,
        details: {
          status: result.frontier.status,
        },
      });
      return sendJson(res, 200, result);
    } catch (error) {
      return sendError(res, 400, error instanceof Error ? error.message : "Invalid frontier resume request");
    }
  }

  if (
    pathParts[0] === "companies" &&
    pathParts[2] === "frontiers" &&
    pathParts[4] === "retry" &&
    pathParts.length === 5 &&
    req.method === "POST"
  ) {
    const companyId = pathParts[1];
    const frontierId = pathParts[3];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "frontier_retry_denied",
        targetType: "frontier",
        targetId: frontierId,
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseFrontierRecoveryPayload(companyId, frontierId, await readJson(req));
      const result = kernel.retryFailedFrontierShard(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "frontier_retried",
        outcome: "success",
        ...auditActor(credential),
        targetType: "frontier_shard",
        targetId: result.shard.shardId,
        details: {
          frontierId,
          retryCount: result.shard.retryCount,
        },
      });
      return sendJson(res, 200, result);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid frontier retry payload"
      );
    }
  }

  if (
    pathParts[0] === "companies" &&
    pathParts[2] === "frontiers" &&
    pathParts[4] === "skip" &&
    pathParts.length === 5 &&
    req.method === "POST"
  ) {
    const companyId = pathParts[1];
    const frontierId = pathParts[3];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "frontier_skip_denied",
        targetType: "frontier",
        targetId: frontierId,
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseFrontierRecoveryPayload(companyId, frontierId, await readJson(req));
      const result = kernel.skipFrontierShard(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "frontier_skipped",
        outcome: "success",
        ...auditActor(credential),
        targetType: "frontier_shard",
        targetId: result.shard.shardId,
        details: {
          frontierId,
          shardStatus: result.shard.status,
        },
      });
      return sendJson(res, 200, result);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid frontier skip payload"
      );
    }
  }

  if (
    pathParts[0] === "companies" &&
    pathParts[2] === "frontiers" &&
    pathParts[4] === "triage" &&
    pathParts.length === 5 &&
    req.method === "POST"
  ) {
    const companyId = pathParts[1];
    const frontierId = pathParts[3];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "frontier_triage_denied",
        targetType: "frontier",
        targetId: frontierId,
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseFrontierTriagePayload(companyId, frontierId, await readJson(req));
      const result = kernel.triageFrontierShard(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "frontier_triaged",
        outcome: "success",
        ...auditActor(credential),
        targetType: "frontier_shard",
        targetId: result.shard.shardId,
        details: {
          frontierId,
          reviewDecision: result.shard.reviewDecision,
          reviewNote: result.shard.reviewNote,
        },
      });
      return sendJson(res, 200, result);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid frontier triage payload"
      );
    }
  }

  if (
    pathParts[0] === "companies" &&
    pathParts[2] === "frontiers" &&
    pathParts[4] === "validate" &&
    pathParts.length === 5 &&
    req.method === "POST"
  ) {
    const companyId = pathParts[1];
    const frontierId = pathParts[3];
    const credential = authenticateRequest(req, res, pathParts, url);
    if (!credential) return;
    if (!canWriteCompany(credential, companyId)) {
      if (credential) {
        kernel.recordAuditEvent({
          companyId,
          category: "tenant",
          action: "frontier_validate_denied",
          outcome: "failure",
          ...auditActor(credential),
          targetType: "frontier",
          targetId: frontierId,
        });
      }
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseFrontierValidationPayload(companyId, frontierId, await readJson(req));
      const result = kernel.validateCompletedFrontierShard(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "runtime",
        action: "frontier_validated",
        outcome: "success",
        ...auditActor(credential),
        targetType: "frontier_shard",
        targetId: result.shard.shardId,
        details: {
          frontierId,
          taskId: result.task.taskId,
          validationStatus: result.validationStatus,
        },
      });
      return sendJson(res, 200, result);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid frontier validation payload"
      );
    }
  }

  if (
    pathParts[0] === "companies" &&
    pathParts[2] === "frontiers" &&
    pathParts[4] === "merge" &&
    pathParts.length === 5 &&
    req.method === "POST"
  ) {
    const companyId = pathParts[1];
    const frontierId = pathParts[3];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "frontier_merge_denied",
        targetType: "frontier",
        targetId: frontierId,
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseFrontierMergePayload(companyId, frontierId, await readJson(req));
      const result = kernel.mergeCompletedFrontierShard(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "frontier_merged",
        outcome: "success",
        ...auditActor(credential),
        targetType: "frontier_shard",
        targetId: result.shard.shardId,
        details: {
          frontierId,
          taskId: result.task.taskId,
        },
      });
      return sendJson(res, 200, result);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid frontier merge payload"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "channels" && pathParts[4] === "messages" && req.method === "GET") {
    const companyId = pathParts[1];
    const channelId = pathParts[3];
    if (!canAccessCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "channel_message_list_denied",
        targetType: "channel_message",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    const channel = kernel.getChannel(channelId);
    if (!channel || channel.companyId !== companyId) {
      return sendError(res, 404, "Unknown company channel");
    }
    try {
      const limit = parsePositiveIntegerQuery(url.searchParams.get("limit"));
      const beforeMessageId = String(url.searchParams.get("before") || "").trim() || undefined;
      return sendJson(res, 200, kernel.pageChannelMessages({
        companyId,
        workspaceId: channel.workspaceId,
        channelId,
        projectId: channel.boundProjectId,
        limit,
        beforeMessageId,
      }));
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid channel message query"
      );
    }
  }

  if (
    pathParts[0] === "companies" &&
    pathParts[2] === "channels" &&
    pathParts[4] === "worker-sessions" &&
    pathParts.length === 5 &&
    req.method === "GET"
  ) {
    const companyId = pathParts[1];
    const channelId = pathParts[3];
    if (!canAccessCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "worker_session_list_denied",
        targetType: "worker_session",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    const channel = kernel.getChannel(channelId);
    if (!channel || channel.companyId !== companyId) {
      return sendError(res, 404, "Unknown company channel");
    }
    try {
      const limit = parsePositiveIntegerQuery(url.searchParams.get("limit"));
      const beforeWorkerSessionId = String(url.searchParams.get("before") || "").trim() || undefined;
      return sendJson(res, 200, kernel.pageWorkerSessions({
        companyId,
        channelId,
        limit,
        beforeWorkerSessionId,
      }));
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid worker session query"
      );
    }
  }

  if (
    pathParts[0] === "companies" &&
    pathParts[2] === "channels" &&
    pathParts[4] === "worker-sessions" &&
    pathParts.length === 6 &&
    req.method === "GET"
  ) {
    const companyId = pathParts[1];
    const channelId = pathParts[3];
    const workerSessionId = pathParts[5];
    if (!canAccessCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "worker_session_detail_denied",
        targetType: "worker_session",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    const channel = kernel.getChannel(channelId);
    if (!channel || channel.companyId !== companyId) {
      return sendError(res, 404, "Unknown company channel");
    }
    try {
      const messageLimit = parsePositiveIntegerQuery(url.searchParams.get("messageLimit"));
      const taskLimit = parsePositiveIntegerQuery(url.searchParams.get("taskLimit"));
      return sendJson(
        res,
        200,
        kernel.getWorkerSessionDetail({
          companyId,
          channelId,
          workerSessionId,
          messageLimit,
          taskLimit,
        })
      );
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid worker session detail query"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "engines" && req.method === "PUT") {
    const companyId = pathParts[1];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "engine_write_denied",
        targetType: "engine_connection",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseEngineConnectionPayload(companyId, await readJson(req));
      const engine = kernel.upsertEngineConnection(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "engine_connection_updated",
        outcome: "success",
        ...auditActor(credential),
        targetType: "engine_connection",
        targetId: engine.engineId,
        details: {
          kind: engine.kind,
          status: engine.status,
          authMode: engine.authMode,
        },
      });
      return sendJson(res, 200, engine);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid engine connection payload"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "engines" && pathParts[3] === "verify" && req.method === "POST") {
    const companyId = pathParts[1];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "engine_verify_denied",
        targetType: "engine_connection",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseEngineVerificationPayload(companyId, await readJson(req));
      const verified = await kernel.verifyEngineConnection(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "engine_connection_verified",
        outcome: "success",
        ...auditActor(credential),
        targetType: "engine_connection",
        targetId: verified.engine.engineId,
        details: {
          kind: verified.engine.kind,
          status: verified.engine.status,
          authMode: verified.engine.authMode,
          vendor: verified.verification.vendor,
          model: verified.verification.model,
        },
      });
      return sendJson(res, 200, verified);
    } catch (error) {
      const failedEngine = error && typeof error === "object" && "engine" in error
        ? ((error as { engine?: EngineConnection }).engine || null)
        : null;
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "engine_connection_verify_failed",
        targetType: "engine_connection",
        targetId: failedEngine?.engineId,
        details: {
          message: error instanceof Error ? error.message : "Engine verification failed",
        },
      });
      return sendJson(res, error instanceof ValidationError ? 422 : 400, {
        error: error instanceof Error ? error.message : "Engine verification failed",
        engine: failedEngine,
      });
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "skills" && pathParts.length === 3 && req.method === "GET") {
    const companyId = pathParts[1];
    if (!canAccessCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "skill_read_denied",
        targetType: "skill_installation",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    return sendJson(res, 200, { skills: kernel.listSkillInstallations(companyId) });
  }

  if (pathParts[0] === "companies" && pathParts[2] === "skills" && pathParts[3] === "install" && req.method === "POST") {
    const companyId = pathParts[1];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "skill_install_denied",
        targetType: "skill_installation",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseSkillInstallPayload(companyId, await readJson(req));
      const skill = kernel.installSkillPackage(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "skill_installation_created",
        outcome: "success",
        ...auditActor(credential),
        targetType: "skill_installation",
        targetId: skill.installationId,
        details: {
          packageId: skill.packageId,
          source: skill.source,
          status: skill.status,
        },
      });
      return sendJson(res, 201, skill);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid skill install payload"
      );
    }
  }

  if (
    pathParts[0] === "companies" &&
    pathParts[2] === "skills" &&
    pathParts[3] === "import" &&
    pathParts[4] === "openclaw" &&
    pathParts.length === 5 &&
    req.method === "POST"
  ) {
    const companyId = pathParts[1];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "openclaw_skill_import_denied",
        targetType: "skill_installation",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseOpenClawSkillImportPayload(companyId, await readJson(req));
      const skill = await kernel.importOpenClawSkill(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "openclaw_skill_imported",
        outcome: "success",
        ...auditActor(credential),
        targetType: "skill_installation",
        targetId: skill.installationId,
        details: {
          packageId: skill.packageId,
          source: skill.source,
          ecosystem: skill.externalMetadata?.ecosystem || "openclaw",
          reference: skill.externalMetadata?.sourceReference || payload.reference,
          status: skill.status,
        },
      });
      return sendJson(res, 201, skill);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "OpenClaw skill import failed"
      );
    }
  }

  if (
    pathParts[0] === "companies" &&
    pathParts[2] === "skills" &&
    pathParts[4] === "review-adapter" &&
    pathParts.length === 5 &&
    req.method === "POST"
  ) {
    const companyId = pathParts[1];
    const installationId = pathParts[3];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "skill_adapter_review_denied",
        targetType: "skill_installation",
        targetId: installationId,
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseSkillAdapterReviewPayload(companyId, installationId, await readJson(req));
      const skill = kernel.reviewImportedSkillAdapter(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "skill_adapter_reviewed",
        outcome: skill.status === "installed" ? "success" : skill.status === "failed" ? "failure" : "success",
        ...auditActor(credential),
        targetType: "skill_installation",
        targetId: skill.installationId,
        details: {
          packageId: skill.packageId,
          status: skill.status,
          runtimeStatus: skill.externalMetadata?.runtimeStatus || null,
          adapterReviewStatus: skill.externalMetadata?.adapterReviewStatus || null,
        },
      });
      return sendJson(res, 200, skill);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Skill adapter review failed"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "skills" && pathParts.length === 5 && req.method === "PUT") {
    const companyId = pathParts[1];
    const installationId = pathParts[3];
    if (pathParts[4] !== "status") {
      return sendJson(res, 404, { error: "Not found" });
    }
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "skill_update_denied",
        targetType: "skill_installation",
        targetId: installationId,
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseSkillInstallationUpdatePayload(companyId, installationId, await readJson(req));
      const skill = kernel.updateSkillInstallation(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "skill_installation_updated",
        outcome: "success",
        ...auditActor(credential),
        targetType: "skill_installation",
        targetId: skill.installationId,
        details: {
          packageId: skill.packageId,
          status: skill.status,
          failureReason: skill.failureReason || null,
        },
      });
      return sendJson(res, 200, skill);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid skill installation update payload"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "revisions" && pathParts.length === 3 && req.method === "POST") {
    const companyId = pathParts[1];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "revision_create_denied",
        targetType: "staged_revision",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseStagedRevisionPayload(companyId, await readJson(req));
      if (payload.projectId) {
        const project = kernel.getProjectRoot(payload.projectId);
        if (!project || project.companyId !== companyId) {
          return sendError(res, 422, "projectId must reference an existing company project");
        }
      }
      if (payload.channelId) {
        const channel = kernel.getChannel(payload.channelId);
        if (!channel || channel.companyId !== companyId) {
          return sendError(res, 422, "channelId must reference an existing company channel");
        }
      }
      const revision = kernel.createStagedRevision(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "staged_revision_created",
        outcome: "success",
        ...auditActor(credential),
        targetType: "staged_revision",
        targetId: revision.revisionId,
        details: {
          scope: revision.scope,
          status: revision.status,
          projectId: revision.projectId || null,
        },
      });
      return sendJson(res, 201, revision);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid staged revision payload"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "revisions" && pathParts.length === 5 && req.method === "POST") {
    const companyId = pathParts[1];
    const revisionId = pathParts[3];
    const action = pathParts[4];
    const actionLabel: Record<string, string> = {
      prepare: "prepared",
      validate: "validated",
      promote: "promoted",
      rollback: "rolled_back",
    };
    if (!["prepare", "validate", "promote", "rollback"].includes(action)) {
      return sendJson(res, 404, { error: "Not found" });
    }
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: `revision_${action}_denied`,
        targetType: "staged_revision",
        targetId: revisionId,
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const revision =
        action === "prepare"
          ? kernel.prepareStagedRevision(companyId, revisionId)
          : action === "validate"
            ? kernel.validateStagedRevision(companyId, revisionId)
            : action === "promote"
              ? kernel.promoteStagedRevision(companyId, revisionId)
              : kernel.rollbackToRevision(companyId, revisionId);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: `staged_revision_${actionLabel[action]}`,
        outcome: "success",
        ...auditActor(credential),
        targetType: "staged_revision",
        targetId: revision.revisionId,
        details: {
          status: revision.status,
          projectId: revision.projectId || null,
          stagingRootPath: revision.stagingRootPath || null,
          backupRootPath: revision.backupRootPath || null,
        },
      });
      return sendJson(res, 200, revision);
    } catch (error) {
      return sendError(res, 400, error instanceof Error ? error.message : `Revision ${action} failed`);
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "recovery" && req.method === "PUT") {
    const companyId = pathParts[1];
    if (!canWriteCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "recovery_write_denied",
        targetType: "recovery_state",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const payload = parseRecoveryStatePayload(companyId, await readJson(req));
      const state = kernel.upsertRecoveryState(payload);
      kernel.recordAuditEvent({
        companyId,
        category: "tenant",
        action: "recovery_state_updated",
        outcome: "success",
        ...auditActor(credential),
        targetType: "recovery_state",
        targetId: companyId,
        details: {
          status: state.status,
          activeRevisionId: state.activeRevisionId || null,
          rollbackRevisionId: state.rollbackRevisionId || null,
        },
      });
      return sendJson(res, 200, state);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid recovery payload"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "tasks" && pathParts.length === 3 && req.method === "GET") {
    const companyId = pathParts[1];
    if (!canAccessCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "tenant",
        action: "task_list_denied",
        targetType: "task",
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const workspaceId = String(url.searchParams.get("workspaceId") || "").trim() || undefined;
      const channelId = String(url.searchParams.get("channelId") || "").trim() || undefined;
      const projectId = String(url.searchParams.get("projectId") || "").trim() || undefined;
      const workerSessionId = String(url.searchParams.get("workerSessionId") || "").trim() || undefined;
      const limit = parsePositiveIntegerQuery(url.searchParams.get("limit"));
      const beforeTaskId = String(url.searchParams.get("before") || "").trim() || undefined;
      return sendJson(
        res,
        200,
        kernel.pageTasks({
          companyId,
          workspaceId,
          channelId,
          projectId,
          workerSessionId,
          limit,
          beforeTaskId,
        })
      );
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid task list query"
      );
    }
  }

  if (pathParts[0] === "companies" && pathParts[2] === "tasks" && pathParts.length === 4 && req.method === "GET") {
    const companyId = pathParts[1];
    const taskId = pathParts[3];
    if (!canAccessCompany(credential, companyId)) {
      recordAuditFailure({
        credential,
        companyId,
        category: "runtime",
        action: "task_read_denied",
        targetType: "task",
        targetId: taskId,
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    try {
      const messageLimit = parsePositiveIntegerQuery(url.searchParams.get("messageLimit"));
      const auditLimit = parsePositiveIntegerQuery(url.searchParams.get("auditLimit"));
      return sendJson(res, 200, kernel.getTaskDetail({ companyId, taskId, messageLimit, auditLimit }));
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : error instanceof Error && error.message === "Unknown company task" ? 404 : 400,
        error instanceof Error ? error.message : "Invalid task detail query"
      );
    }
  }

  if (req.method === "POST" && url.pathname === "/tasks") {
    try {
      const payload = parseTaskRequestPayload(await readJson(req)) as TaskRequest;
      if (!canCreateTask(credential, payload.company.companyId)) {
        recordAuditFailure({
          credential,
          companyId: payload.company.companyId,
          category: "runtime",
          action: "task_create_denied",
          targetType: "task_request",
        });
        return sendError(res, 403, "Forbidden for this company");
      }
      kernel.getCompanyPolicy(payload.company);
      const task = await kernel.handleTask(payload);
      return sendJson(res, 201, task);
    } catch (error) {
      return sendError(
        res,
        error instanceof ValidationError ? 422 : 400,
        error instanceof Error ? error.message : "Invalid task payload"
      );
    }
  }

  if (req.method === "GET" && url.pathname.startsWith("/tasks/")) {
    const taskId = url.pathname.split("/")[2];
    const task = kernel.getTask(taskId);
    if (task && !canAccessCompany(credential, task.request.company.companyId)) {
      recordAuditFailure({
        credential,
        companyId: task.request.company.companyId,
        category: "runtime",
        action: "task_read_denied",
        targetType: "task",
        targetId: task.taskId,
      });
      return sendError(res, 403, "Forbidden for this company");
    }
    return task ? sendJson(res, 200, task) : sendError(res, 404, "Task not found");
  }

  return sendJson(res, 404, { error: "Not found" });
});

server.once("close", () => {
  auditReplayWorker?.stop();
  frontierRunner?.stop();
  setupRunner?.stop();
  skillInstallRunner?.stop();
});

const port = Number(process.env.PORT || 4321);
server.listen(port, () => {
  auditReplayWorker?.start();
  frontierRunner?.start();
  setupRunner?.start();
  skillInstallRunner?.start();
  console.log(`ChipOS listening on http://127.0.0.1:${port}`);
});
