import http from "node:http";
import crypto from "node:crypto";
import process from "node:process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  createBootstrapInstallSnapshot,
  type BootstrapInstallerInput,
  type BootstrapInstallerInputSummary,
  type BootstrapInstallerValidationIssue,
  validateBootstrapInstallerInput,
} from "./bootstrap-installer.js";
import {
  bootstrapInstallerServicePort,
  deriveBootstrapInstallerCompanyId,
  deriveBootstrapInstallerWorkspaceId,
} from "./bootstrap-installer-commands.js";
import {
  createBootstrapInstallerCheckpointReportEnvelope,
  createBootstrapInstallerPlanReportEnvelope,
  type BootstrapInstallerCheckpointReportEnvelope,
  type BootstrapInstallerPlanReportEnvelope,
} from "./bootstrap-installer-report.js";
import {
  createDryRunBootstrapInstallerTransport,
  runBootstrapInstallerToBoundary,
} from "./bootstrap-installer-runner.js";
import { createSshBootstrapInstallerTransport } from "./bootstrap-installer-ssh.js";
import {
  BootstrapInstallerCheckpointFileStore,
  type BootstrapInstallerCheckpoint,
} from "./bootstrap-installer-state.js";
import {
  renderBootstrapInstallerHtml,
  renderBootstrapInstallerScript,
  renderBootstrapInstallerStyles,
} from "./bootstrap-installer-web.js";

const MAX_BODY_BYTES = 1024 * 1024;
const MAX_INSTALLER_STEPS_PER_REQUEST = 100;
const MAX_STATE_FILE_PATH_LENGTH = 4096;
const DEFAULT_INSTALLER_HOST = "127.0.0.1";
const DEFAULT_INSTALLER_PORT = 4330;
const DEFAULT_HANDOFF_CONFIRMATION_PENDING_TTL_MS = 45 * 60 * 1000;
const DEFAULT_HANDOFF_CONFIRMATION_CONFIRMED_TTL_MS = 6 * 60 * 60 * 1000;
const DEFAULT_HANDOFF_CONFIRMATION_MIN_VALIDITY_MS = 30 * 1000;
const installerHtml = renderBootstrapInstallerHtml();
const installerScript = renderBootstrapInstallerScript();
const installerStyles = renderBootstrapInstallerStyles();

function shouldExposeInstallerStateFilePath(): boolean {
  return process.env.CHIPOS_INSTALLER_EXPOSE_STATEFILE_PATHS === "1";
}

function apiStateFilePath(stateFilePath: string): string {
  if (shouldExposeInstallerStateFilePath()) return stateFilePath;
  const runtimeRoot = path.resolve(defaultInstallerStateRoot());
  const resolved = path.resolve(stateFilePath);
  const relative = path.relative(runtimeRoot, resolved);
  if (relative && !relative.startsWith("..") && !path.isAbsolute(relative)) {
    return `runtime-state/${relative.split(path.sep).join("/")}`;
  }
  return "runtime-state/chipos-bootstrap-installer.json";
}

function makeInstallerHandoffConfirmationId(): string {
  return `installer_confirm_${crypto.randomBytes(20).toString("hex")}`;
}

export type BootstrapInstallerTransportName = "dry-run" | "ssh";

export interface BootstrapInstallerPlanApiResponse
  extends BootstrapInstallerPlanReportEnvelope {
  issues: BootstrapInstallerValidationIssue[];
}

export interface BootstrapInstallerCheckpointApiResponse
  extends BootstrapInstallerCheckpointReportEnvelope {
  issues: BootstrapInstallerValidationIssue[];
  stateFilePath: string;
}

export interface BootstrapInstallerRunRequest {
  installer: BootstrapInstallerInput;
  transport?: BootstrapInstallerTransportName;
  stateFile?: string;
  maxSteps?: number;
}

export interface BootstrapInstallerHandoffCheckRequest {
  installer: BootstrapInstallerInput;
  browserHandoffUrl?: string;
}

export interface BootstrapInstallerHandoffSessionRequest
  extends BootstrapInstallerHandoffCheckRequest {
  installerOrigin?: string;
}

export interface BootstrapInstallerHandoffCheckResponse {
  ok: true;
  browserHandoffUrl: string;
  appReachable: boolean;
  ownerLoginReady: boolean;
  founderNeedsFirstSignIn: boolean;
  healthStatus: number;
  whoamiStatus: number;
  loginStatus: number;
  summary: string;
}

export interface BootstrapInstallerHandoffSessionResponse {
  ok: true;
  browserHandoffUrl: string;
  sessionHandoffUrl: string;
  handoffTokenExpiresAt: string;
  confirmationExpiresAt?: string;
  confirmationToken: string;
  founderAccessKit: BootstrapInstallerFounderAccessKit;
  summary: string;
}

export interface BootstrapInstallerFounderAccessKit {
  previewUrl: string;
  accessUrl: string;
  accessMode: "one_time_founder_handoff";
  ownerEmail: string;
  expiresAt: string;
  nextStep: string;
}

export interface BootstrapInstallerHandoffConfirmationResponse {
  ok: true;
  confirmationToken: string;
  status: "pending" | "confirmed";
  expiresAt?: string;
  confirmedAt?: string;
  companyId?: string;
  workspaceId?: string;
  setupProgress?: {
    status: string;
    percentComplete: number;
    completedStepCount: number;
    totalStepCount: number;
    estimatedMinutesRemaining?: number;
    currentStepTitle?: string;
    founderCanChat?: boolean;
  };
  summary: string;
}

export interface BootstrapInstallerHttpServerOptions {
  host?: string;
  port?: number;
}

interface InstallerHandoffConfirmationEntry {
  status: "pending" | "confirmed";
  createdAt: string;
  expiresAt: string;
  confirmedAt?: string;
  companyId: string;
  workspaceId: string;
  ownerEmail: string;
  setupProgress?: BootstrapInstallerHandoffConfirmationResponse["setupProgress"];
}

interface BootstrapInstallerHttpRuntimeOptions {
  handoffConfirmationPendingTtlMs?: number;
  handoffConfirmationConfirmedTtlMs?: number;
  handoffConfirmationMinValidityMs?: number;
}

function exampleInstallerInput(): BootstrapInstallerInput {
  return {
    serverHost: "203.0.113.10",
    rootPassword: "replace-with-real-root-password",
    ownerEmail: "founder@example.com",
    ownerPassword: "replace-with-a-strong-owner-password",
    preferredLanguage: "en",
    installerFlavor: "codex",
    engineAuthMode: "account_login",
    engineAccountLabel: "founder@example.com",
  };
}

function jsonHeaders(status = 200): Record<string, string> {
  return {
    ...buildSharedSecurityHeaders(),
    "cache-control": "no-store",
    "content-type": "application/json; charset=utf-8",
    ...(status === 204 ? { "content-length": "0" } : {}),
  };
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, jsonHeaders(status));
  if (status === 204) {
    res.end();
    return;
  }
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

function sendError(
  res: http.ServerResponse,
  status: number,
  message: string,
  extra?: Record<string, unknown>
): void {
  sendJson(res, status, {
    error: message,
    ...(extra || {}),
  });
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

function readJson(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let tooLarge = false;
    req.on("data", (chunk) => {
      if (tooLarge) return;
      const buffer = Buffer.from(chunk);
      totalBytes += buffer.byteLength;
      if (totalBytes > MAX_BODY_BYTES) {
        tooLarge = true;
        return;
      }
      chunks.push(buffer);
    });
    req.on("end", () => {
      if (tooLarge) {
        const error = new Error("Request body too large.");
        Object.assign(error, { statusCode: 413 });
        reject(error);
        return;
      }
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        const error = new Error("Invalid JSON request body.");
        Object.assign(error, { statusCode: 400 });
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function parseTransportName(
  input: unknown
): BootstrapInstallerTransportName {
  if (input == null || input === "") return "dry-run";
  if (input === "ssh" || input === "dry-run") return input;
  const error = new Error("Invalid transport. Use \"dry-run\" or \"ssh\".");
  Object.assign(error, { statusCode: 400 });
  throw error;
}

function parsePositiveInteger(value: unknown): number | undefined {
  if (value == null || value === "") return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    const error = new Error("Expected maxSteps to be a positive integer.");
    Object.assign(error, { statusCode: 400 });
    throw error;
  }
  if (parsed > MAX_INSTALLER_STEPS_PER_REQUEST) {
    const error = new Error(
      `Expected maxSteps to be <= ${MAX_INSTALLER_STEPS_PER_REQUEST}.`
    );
    Object.assign(error, { statusCode: 400 });
    throw error;
  }
  return Math.floor(parsed);
}

function parseInstallerInput(body: unknown): BootstrapInstallerInput {
  if (body && typeof body === "object" && "installer" in body) {
    return (body as { installer: BootstrapInstallerInput }).installer;
  }
  return body as BootstrapInstallerInput;
}

function parseHandoffUrl(
  installer: BootstrapInstallerInput,
  input: unknown
): string {
  const requested =
    input && typeof input === "object" && "browserHandoffUrl" in input
      ? String(
          (input as { browserHandoffUrl?: string }).browserHandoffUrl || ""
        ).trim()
      : "";
  const fallback = `http://${installer.serverHost.trim()}:${bootstrapInstallerServicePort()}`;
  const candidate = requested || fallback;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    const error = new Error("Invalid browserHandoffUrl. Use a valid http(s) URL.");
    Object.assign(error, { statusCode: 400 });
    throw error;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    const error = new Error("Invalid browserHandoffUrl protocol. Use http or https.");
    Object.assign(error, { statusCode: 400 });
    throw error;
  }
  if (parsed.username || parsed.password) {
    const error = new Error(
      "Invalid browserHandoffUrl. Embedded credentials are not allowed."
    );
    Object.assign(error, { statusCode: 400 });
    throw error;
  }
  return candidate;
}

function defaultInstallerStateRoot(): string {
  return (
    process.env.CHIPOS_DATA_DIR?.trim() ||
    path.join(process.cwd(), "runtime-state")
  );
}

function parseStateFilePath(input: unknown): string | undefined {
  if (typeof input !== "string") return undefined;
  const trimmed = input.trim();
  if (!trimmed) return undefined;
  if (trimmed.includes("\u0000")) {
    const error = new Error("Invalid stateFile path.");
    Object.assign(error, { statusCode: 400 });
    throw error;
  }
  if (trimmed.length > MAX_STATE_FILE_PATH_LENGTH) {
    const error = new Error("Invalid stateFile path. Path is too long.");
    Object.assign(error, { statusCode: 400 });
    throw error;
  }
  const allowedRoot = path.resolve(defaultInstallerStateRoot());
  const candidate = path.isAbsolute(trimmed)
    ? trimmed
    : path.join(allowedRoot, trimmed);
  const resolved = path.resolve(candidate);
  const allowedPrefix = `${allowedRoot}${path.sep}`;
  if (resolved !== allowedRoot && !resolved.startsWith(allowedPrefix)) {
    const error = new Error(
      "Invalid stateFile path. Use a path inside the installer runtime-state root."
    );
    Object.assign(error, { statusCode: 400 });
    throw error;
  }
  return resolved;
}

function checkpointStoreFor(stateFile?: unknown): BootstrapInstallerCheckpointFileStore {
  return new BootstrapInstallerCheckpointFileStore(
    parseStateFilePath(stateFile)
  );
}

function validateInstaller(
  installer: BootstrapInstallerInput
): BootstrapInstallerValidationIssue[] {
  return validateBootstrapInstallerInput(installer);
}

function validateOrThrow(installer: BootstrapInstallerInput): BootstrapInstallerValidationIssue[] {
  const issues = validateInstaller(installer);
  const errors = issues.filter((issue) => issue.severity === "error");
  if (errors.length) {
    const error = new Error("Invalid bootstrap installer input.");
    Object.assign(error, { issues });
    throw error;
  }
  return issues;
}

function summarizeInstallerForResume(
  installer: BootstrapInstallerInput
): BootstrapInstallerInputSummary {
  return {
    serverHost: installer.serverHost.trim().toLowerCase(),
    ownerEmail: installer.ownerEmail.trim().toLowerCase(),
    preferredLanguage: installer.preferredLanguage,
    installerFlavor: installer.installerFlavor,
    engineAuthMode: installer.engineAuthMode,
    hasEngineAccountLabel: Boolean(installer.engineAccountLabel?.trim()),
    hasEngineApiKey: Boolean(installer.engineApiKey?.trim()),
  };
}

function findResumeConfigurationMismatches(
  checkpointConfig: BootstrapInstallerInputSummary,
  resumeConfig: BootstrapInstallerInputSummary
): string[] {
  const mismatches: string[] = [];
  if (
    String(checkpointConfig.serverHost || "").trim().toLowerCase() !==
    String(resumeConfig.serverHost || "").trim().toLowerCase()
  ) {
    mismatches.push("serverHost");
  }
  if (
    String(checkpointConfig.ownerEmail || "").trim().toLowerCase() !==
    String(resumeConfig.ownerEmail || "").trim().toLowerCase()
  ) {
    mismatches.push("ownerEmail");
  }
  if (checkpointConfig.preferredLanguage !== resumeConfig.preferredLanguage) {
    mismatches.push("preferredLanguage");
  }
  if (checkpointConfig.installerFlavor !== resumeConfig.installerFlavor) {
    mismatches.push("installerFlavor");
  }
  if (checkpointConfig.engineAuthMode !== resumeConfig.engineAuthMode) {
    mismatches.push("engineAuthMode");
  }
  if (
    Boolean(checkpointConfig.hasEngineAccountLabel) !==
    Boolean(resumeConfig.hasEngineAccountLabel)
  ) {
    mismatches.push("hasEngineAccountLabel");
  }
  if (
    Boolean(checkpointConfig.hasEngineApiKey) !==
    Boolean(resumeConfig.hasEngineApiKey)
  ) {
    mismatches.push("hasEngineApiKey");
  }
  return mismatches;
}

function createPlanResponse(
  installer: BootstrapInstallerInput,
  issues: BootstrapInstallerValidationIssue[]
): BootstrapInstallerPlanApiResponse {
  const snapshot = createBootstrapInstallSnapshot(installer);
  return {
    ...createBootstrapInstallerPlanReportEnvelope(snapshot),
    issues,
  };
}

function createCheckpointResponse(
  checkpoint: BootstrapInstallerCheckpoint,
  issues: BootstrapInstallerValidationIssue[],
  stateFilePath: string
): BootstrapInstallerCheckpointApiResponse {
  return {
    ...createBootstrapInstallerCheckpointReportEnvelope(checkpoint),
    issues,
    stateFilePath: apiStateFilePath(stateFilePath),
  };
}

async function runInstallerRequest(
  body: unknown,
  resume: boolean
): Promise<BootstrapInstallerCheckpointApiResponse> {
  const parsed = body as BootstrapInstallerRunRequest;
  const installer = parseInstallerInput(parsed);
  const issues = validateOrThrow(installer);
  const store = checkpointStoreFor(parsed.stateFile);
  const transportName = parseTransportName(parsed.transport);
  const transport =
    transportName === "ssh"
      ? createSshBootstrapInstallerTransport()
      : createDryRunBootstrapInstallerTransport();
  const checkpoint = resume ? store.load() : null;
  if (resume && !checkpoint) {
    const error = new Error("No bootstrap checkpoint found to resume.");
    Object.assign(error, {
      statusCode: 404,
      stateFilePath: store.path(),
    });
    throw error;
  }
  if (resume && checkpoint) {
    const mismatches = findResumeConfigurationMismatches(
      checkpoint.snapshot.configuration,
      summarizeInstallerForResume(installer)
    );
    if (mismatches.length > 0) {
      const error = new Error(
        `Resume installer configuration mismatch for checkpoint: ${mismatches.join(", ")}.`
      );
      Object.assign(error, {
        statusCode: 409,
        stateFilePath: store.path(),
        mismatchFields: mismatches,
      });
      throw error;
    }
  }
  const result = await runBootstrapInstallerToBoundary({
    installer,
    transport,
    checkpoint,
    maxSteps: parsePositiveInteger(parsed.maxSteps),
    onCheckpoint(checkpoint) {
      store.save(checkpoint);
    },
  });
  return createCheckpointResponse(result.checkpoint, issues, store.path());
}

async function fetchStatus(
  url: string,
  init?: RequestInit
): Promise<{ status: number; bodyText: string }> {
  try {
    const response = await fetch(url, init);
    return {
      status: response.status,
      bodyText: await response.text(),
    };
  } catch {
    return {
      status: 0,
      bodyText: "",
    };
  }
}

async function fetchJsonStatus(
  url: string,
  init?: RequestInit
): Promise<{ status: number; bodyText: string; body: Record<string, unknown> | null }> {
  const result = await fetchStatus(url, init);
  if (!result.bodyText) {
    return {
      status: result.status,
      bodyText: result.bodyText,
      body: null,
    };
  }
  try {
    return {
      status: result.status,
      bodyText: result.bodyText,
      body: JSON.parse(result.bodyText) as Record<string, unknown>,
    };
  } catch {
    return {
      status: result.status,
      bodyText: result.bodyText,
      body: null,
    };
  }
}

function parseInstallerOrigin(body: unknown): string | undefined {
  if (!body || typeof body !== "object" || Array.isArray(body)) return undefined;
  const raw = (body as { installerOrigin?: unknown }).installerOrigin;
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const url = new URL(trimmed);
    const host = url.hostname.toLowerCase();
    const isLoopbackHost =
      host === "127.0.0.1" ||
      host === "localhost" ||
      host === "::1" ||
      host === "[::1]";
    if (!isLoopbackHost) return undefined;
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    return url.origin;
  } catch {
    return undefined;
  }
}

function buildSessionHandoffUrl(input: {
  browserHandoffUrl: string;
  companyId: string;
  workspaceId: string;
  ownerEmail: string;
  handoffToken: string;
  installerOrigin?: string;
  confirmationToken: string;
}): string {
  const url = new URL(input.browserHandoffUrl);
  const fragmentParams = new URLSearchParams(String(url.hash || "").replace(/^#/, ""));
  fragmentParams.set("companyId", input.companyId);
  fragmentParams.set("workspaceId", input.workspaceId);
  fragmentParams.set("ownerEmail", input.ownerEmail);
  fragmentParams.set("handoffToken", input.handoffToken);
  if (input.installerOrigin) {
    fragmentParams.set("installerOrigin", input.installerOrigin);
  } else {
    fragmentParams.delete("installerOrigin");
  }
  fragmentParams.set("installerConfirmationToken", input.confirmationToken);
  fragmentParams.set("installerHandoff", "1");
  url.hash = fragmentParams.toString();
  return url.toString();
}

async function checkInstallerHandoff(
  body: unknown
): Promise<BootstrapInstallerHandoffCheckResponse> {
  const installer = parseInstallerInput(body);
  validateOrThrow(installer);
  const browserHandoffUrl = parseHandoffUrl(installer, body);
  const origin = new URL(browserHandoffUrl).origin;
  const companyId = deriveBootstrapInstallerCompanyId(installer);
  const health = await fetchStatus(`${origin}/health`);
  const appReachable = health.status >= 200 && health.status < 300;
  const whoami = appReachable
    ? await fetchStatus(`${origin}/auth/whoami`)
    : { status: 0, bodyText: "" };
  const login = appReachable
    ? await fetchStatus(`${origin}/companies/${encodeURIComponent(companyId)}/owner/handoff/check`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: installer.ownerEmail,
          password: installer.ownerPassword,
        }),
      })
    : { status: 0, bodyText: "" };
  const ownerLoginReady = login.status >= 200 && login.status < 300;
  const founderNeedsFirstSignIn = ownerLoginReady;
  const summary = !appReachable
    ? "Live ChipOS app is not reachable yet."
    : ownerLoginReady
      ? `Live ChipOS app is reachable and ready for founder sign-in as ${installer.ownerEmail}.`
      : "Live ChipOS app is reachable, but founder sign-in is not ready yet.";
  return {
    ok: true,
    browserHandoffUrl,
    appReachable,
    ownerLoginReady,
    founderNeedsFirstSignIn,
    healthStatus: health.status,
    whoamiStatus: whoami.status,
    loginStatus: login.status,
    summary,
  };
}

async function createInstallerHandoffSession(
  body: unknown,
  confirmations: Map<string, InstallerHandoffConfirmationEntry>,
  options: {
    pendingConfirmationTtlMs: number;
    minConfirmationValidityMs: number;
  }
): Promise<BootstrapInstallerHandoffSessionResponse> {
  const installer = parseInstallerInput(body);
  validateOrThrow(installer);
  const browserHandoffUrl = parseHandoffUrl(installer, body);
  const installerOrigin = parseInstallerOrigin(body);
  const origin = new URL(browserHandoffUrl).origin;
  const companyId = deriveBootstrapInstallerCompanyId(installer);
  const workspaceId = deriveBootstrapInstallerWorkspaceId();
  const issued = await fetchJsonStatus(
    `${origin}/companies/${encodeURIComponent(companyId)}/owner/handoff`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: installer.ownerEmail,
        password: installer.ownerPassword,
      }),
    }
  );
  if (!(issued.status >= 200 && issued.status < 300) || !issued.body) {
    const message =
      (issued.body && typeof issued.body.error === "string" && issued.body.error.trim()) ||
      "Could not prepare the live ChipOS founder handoff.";
    throw new Error(message);
  }
  const handoffToken =
    typeof issued.body.handoffToken === "string" ? issued.body.handoffToken.trim() : "";
  const handoffTokenExpiresAt =
    typeof issued.body.expiresAt === "string" ? issued.body.expiresAt.trim() : "";
  if (!handoffToken || !handoffTokenExpiresAt) {
    throw new Error("Live ChipOS did not return a valid owner handoff token.");
  }
  const nowMs = Date.now();
  const handoffTokenExpiryMs = parseIsoMs(handoffTokenExpiresAt);
  if (!Number.isFinite(handoffTokenExpiryMs)) {
    throw new Error("Live ChipOS returned an invalid handoff token expiry.");
  }
  if (
    (handoffTokenExpiryMs as number) <=
    nowMs + options.minConfirmationValidityMs
  ) {
    throw new Error(
      "Live ChipOS handoff token is too close to expiry. Retry the handoff from the installer."
    );
  }
  let confirmationToken = makeInstallerHandoffConfirmationId();
  while (confirmations.has(confirmationToken)) {
    confirmationToken = makeInstallerHandoffConfirmationId();
  }
  const confirmationExpiresAt = pendingConfirmationExpiresAt({
    nowMs,
    handoffTokenExpiresAt,
    pendingTtlMs: options.pendingConfirmationTtlMs,
    minValidityMs: options.minConfirmationValidityMs,
  });
  confirmations.set(confirmationToken, {
    status: "pending",
    createdAt: new Date(nowMs).toISOString(),
    expiresAt: confirmationExpiresAt,
    companyId,
    workspaceId,
    ownerEmail: installer.ownerEmail,
  });
  const sessionHandoffUrl = buildSessionHandoffUrl({
    browserHandoffUrl,
    companyId,
    workspaceId,
    ownerEmail: installer.ownerEmail,
    handoffToken,
    installerOrigin,
    confirmationToken,
  });
  return {
    ok: true,
    browserHandoffUrl,
    sessionHandoffUrl,
    handoffTokenExpiresAt,
    confirmationExpiresAt,
    confirmationToken,
    founderAccessKit: {
      previewUrl: browserHandoffUrl,
      accessUrl: sessionHandoffUrl,
      accessMode: "one_time_founder_handoff",
      ownerEmail: installer.ownerEmail,
      expiresAt: handoffTokenExpiresAt,
      nextStep:
        "Open the founder access URL, let ChipOS complete sign-in, and continue inside the live Chip interface.",
    },
    summary: `Prepared one-time founder handoff for ${installer.ownerEmail}. The live app will finish sign-in automatically.`,
  };
}

function readConfirmationTokenFromUrl(url: URL): string {
  return String(url.searchParams.get("confirmationToken") || "").trim();
}

function readOptionalTrimmedString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function parseIsoMs(value: string | undefined): number | null {
  if (!value || typeof value !== "string") return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function clampPositiveInteger(input: number | undefined, fallback: number): number {
  if (!Number.isFinite(input) || (input as number) <= 0) return fallback;
  return Math.floor(input as number);
}

function confirmationIsExpired(
  entry: InstallerHandoffConfirmationEntry,
  nowMs: number
): boolean {
  const expiryMs = parseIsoMs(entry.expiresAt);
  if (!Number.isFinite(expiryMs)) return false;
  return (expiryMs as number) <= nowMs;
}

function pruneExpiredConfirmations(
  confirmations: Map<string, InstallerHandoffConfirmationEntry>,
  nowMs: number
): void {
  for (const [token, entry] of confirmations.entries()) {
    if (confirmationIsExpired(entry, nowMs)) {
      confirmations.delete(token);
    }
  }
}

function pendingConfirmationExpiresAt(input: {
  nowMs: number;
  handoffTokenExpiresAt: string;
  pendingTtlMs: number;
  minValidityMs: number;
}): string {
  const hardCapMs = input.nowMs + input.pendingTtlMs;
  const handoffExpiryMs = parseIsoMs(input.handoffTokenExpiresAt);
  if (
    Number.isFinite(handoffExpiryMs) &&
    (handoffExpiryMs as number) > input.nowMs + input.minValidityMs
  ) {
    return new Date(Math.min(hardCapMs, handoffExpiryMs as number)).toISOString();
  }
  return new Date(hardCapMs).toISOString();
}

function confirmedConfirmationExpiresAt(
  nowMs: number,
  confirmedTtlMs: number
): string {
  return new Date(nowMs + confirmedTtlMs).toISOString();
}

export function createBootstrapInstallerHttpServer(
  runtimeOptions: BootstrapInstallerHttpRuntimeOptions = {}
): http.Server {
  const pendingConfirmationTtlMs = clampPositiveInteger(
    runtimeOptions.handoffConfirmationPendingTtlMs,
    DEFAULT_HANDOFF_CONFIRMATION_PENDING_TTL_MS
  );
  const confirmedConfirmationTtlMs = clampPositiveInteger(
    runtimeOptions.handoffConfirmationConfirmedTtlMs,
    DEFAULT_HANDOFF_CONFIRMATION_CONFIRMED_TTL_MS
  );
  const minConfirmationValidityMs = clampPositiveInteger(
    runtimeOptions.handoffConfirmationMinValidityMs,
    DEFAULT_HANDOFF_CONFIRMATION_MIN_VALIDITY_MS
  );
  const handoffConfirmations = new Map<string, InstallerHandoffConfirmationEntry>();
  return http.createServer(async (req, res) => {
    const method = String(req.method || "GET").toUpperCase();
    const url = new URL(req.url || "/", "http://127.0.0.1");
    try {
      if (method === "OPTIONS") {
        sendJson(res, 204, {});
        return;
      }

      const browserRequestIntegrityError = ensureSameOriginBrowserRequest(req);
      if (browserRequestIntegrityError) {
        sendError(res, 403, browserRequestIntegrityError);
        return;
      }

      if (method === "GET" && url.pathname === "/health") {
        sendJson(res, 200, { ok: true });
        return;
      }

      if (method === "GET" && url.pathname === "/") {
        sendText(res, 200, installerHtml, "text/html");
        return;
      }

      if (method === "GET" && url.pathname === "/app.js") {
        sendText(res, 200, installerScript, "text/javascript");
        return;
      }

      if (method === "GET" && url.pathname === "/app.css") {
        sendText(res, 200, installerStyles, "text/css");
        return;
      }

      if (method === "GET" && url.pathname === "/installer/example") {
        sendJson(res, 200, { installer: exampleInstallerInput() });
        return;
      }

      if (method === "GET" && url.pathname === "/installer/checkpoint") {
        const store = checkpointStoreFor(url.searchParams.get("stateFile") || undefined);
        const checkpoint = store.load();
        if (!checkpoint) {
          sendError(res, 404, "No bootstrap checkpoint found.", {
            stateFilePath: apiStateFilePath(store.path()),
          });
          return;
        }
        sendJson(
          res,
          200,
          createCheckpointResponse(checkpoint, [], store.path())
        );
        return;
      }

      if (method === "POST" && url.pathname === "/installer/plan") {
        const body = await readJson(req);
        const installer = parseInstallerInput(body);
        const issues = validateOrThrow(installer);
        sendJson(res, 200, createPlanResponse(installer, issues));
        return;
      }

      if (method === "POST" && url.pathname === "/installer/run") {
        const body = await readJson(req);
        sendJson(res, 200, await runInstallerRequest(body, false));
        return;
      }

      if (method === "POST" && url.pathname === "/installer/resume") {
        const body = await readJson(req);
        sendJson(res, 200, await runInstallerRequest(body, true));
        return;
      }

      if (method === "POST" && url.pathname === "/installer/handoff/check") {
        const body = await readJson(req);
        sendJson(res, 200, await checkInstallerHandoff(body));
        return;
      }

      if (method === "POST" && url.pathname === "/installer/handoff/session") {
        const body = await readJson(req);
        pruneExpiredConfirmations(handoffConfirmations, Date.now());
        sendJson(
          res,
          200,
          await createInstallerHandoffSession(body, handoffConfirmations, {
            pendingConfirmationTtlMs,
            minConfirmationValidityMs,
          })
        );
        return;
      }

      if (method === "GET" && url.pathname === "/installer/handoff/status") {
        const confirmationToken = readConfirmationTokenFromUrl(url);
        const confirmation = handoffConfirmations.get(confirmationToken);
        if (!confirmationToken || !confirmation) {
          sendError(res, 404, "No installer handoff confirmation found.");
          return;
        }
        if (confirmationIsExpired(confirmation, Date.now())) {
          handoffConfirmations.delete(confirmationToken);
          sendError(
            res,
            410,
            "Installer handoff confirmation expired. Open the live ChipOS app from the installer again."
          );
          return;
        }
        sendJson(res, 200, {
          ok: true,
          confirmationToken,
          status: confirmation.status,
          expiresAt: confirmation.expiresAt,
          confirmedAt: confirmation.confirmedAt,
          companyId: confirmation.companyId,
          workspaceId: confirmation.workspaceId,
          setupProgress: confirmation.setupProgress,
          summary:
            confirmation.status === "confirmed"
              ? `First live founder session confirmed for ${confirmation.ownerEmail}.`
              : `Waiting for the first live founder session for ${confirmation.ownerEmail}.`,
        } satisfies BootstrapInstallerHandoffConfirmationResponse);
        return;
      }

      if (method === "POST" && url.pathname === "/installer/handoff/confirm") {
        const body = (await readJson(req)) as {
          confirmationToken?: unknown;
          companyId?: unknown;
          workspaceId?: unknown;
          setupProgress?: unknown;
        };
        const confirmationToken =
          typeof body.confirmationToken === "string" ? body.confirmationToken.trim() : "";
        const confirmation = confirmationToken
          ? handoffConfirmations.get(confirmationToken)
          : null;
        if (!confirmationToken || !confirmation) {
          sendError(res, 404, "No installer handoff confirmation found.");
          return;
        }
        if (confirmationIsExpired(confirmation, Date.now())) {
          handoffConfirmations.delete(confirmationToken);
          sendError(
            res,
            410,
            "Installer handoff confirmation expired. Open the live ChipOS app from the installer again."
          );
          return;
        }
        const requestedCompanyId = readOptionalTrimmedString(body.companyId);
        const requestedWorkspaceId = readOptionalTrimmedString(body.workspaceId);
        if (!requestedCompanyId || !requestedWorkspaceId) {
          sendError(
            res,
            400,
            "Installer handoff confirmation requires companyId and workspaceId."
          );
          return;
        }
        if (requestedCompanyId && requestedCompanyId !== confirmation.companyId) {
          sendError(
            res,
            409,
            "Installer handoff confirmation company mismatch. Restart handoff from the installer."
          );
          return;
        }
        if (
          requestedWorkspaceId &&
          requestedWorkspaceId !== confirmation.workspaceId
        ) {
          sendError(
            res,
            409,
            "Installer handoff confirmation workspace mismatch. Restart handoff from the installer."
          );
          return;
        }
        if (confirmation.status === "confirmed") {
          sendJson(res, 200, {
            ok: true,
            confirmationToken,
            status: "confirmed",
            expiresAt: confirmation.expiresAt,
            confirmedAt: confirmation.confirmedAt,
            companyId: confirmation.companyId,
            workspaceId: confirmation.workspaceId,
            setupProgress: confirmation.setupProgress,
            summary: `First live founder session confirmed for ${confirmation.ownerEmail}.`,
          } satisfies BootstrapInstallerHandoffConfirmationResponse);
          return;
        }
        const confirmedAt = new Date().toISOString();
        const expiresAt = confirmedConfirmationExpiresAt(
          Date.now(),
          confirmedConfirmationTtlMs
        );
        const setupProgressInput =
          body.setupProgress && typeof body.setupProgress === "object" && !Array.isArray(body.setupProgress)
            ? (body.setupProgress as Record<string, unknown>)
            : null;
        const setupProgress =
          setupProgressInput &&
          Number.isFinite(Number(setupProgressInput.percentComplete)) &&
          Number.isFinite(Number(setupProgressInput.completedStepCount)) &&
          Number.isFinite(Number(setupProgressInput.totalStepCount))
            ? {
                status:
                  typeof setupProgressInput.status === "string" && setupProgressInput.status.trim()
                    ? setupProgressInput.status.trim()
                    : "running",
                percentComplete: Math.max(0, Math.min(100, Math.round(Number(setupProgressInput.percentComplete)))),
                completedStepCount: Math.max(0, Math.round(Number(setupProgressInput.completedStepCount))),
                totalStepCount: Math.max(0, Math.round(Number(setupProgressInput.totalStepCount))),
                estimatedMinutesRemaining: Number.isFinite(
                  Number(setupProgressInput.estimatedMinutesRemaining)
                )
                  ? Math.max(0, Math.round(Number(setupProgressInput.estimatedMinutesRemaining)))
                  : undefined,
                currentStepTitle:
                  typeof setupProgressInput.currentStepTitle === "string" && setupProgressInput.currentStepTitle.trim()
                    ? setupProgressInput.currentStepTitle.trim()
                    : undefined,
                founderCanChat:
                  typeof setupProgressInput.founderCanChat === "boolean"
                    ? setupProgressInput.founderCanChat
                    : undefined,
              }
            : confirmation.setupProgress;
        handoffConfirmations.set(confirmationToken, {
          ...confirmation,
          status: "confirmed",
          confirmedAt,
          expiresAt,
          companyId: requestedCompanyId,
          workspaceId: requestedWorkspaceId,
          setupProgress,
        });
        sendJson(res, 200, {
          ok: true,
          confirmationToken,
          status: "confirmed",
          expiresAt,
          confirmedAt,
          companyId: requestedCompanyId,
          workspaceId: requestedWorkspaceId,
          setupProgress,
          summary: `First live founder session confirmed for ${confirmation.ownerEmail}.`,
        } satisfies BootstrapInstallerHandoffConfirmationResponse);
        return;
      }

      if (method === "GET" && url.pathname === "/meta") {
        sendJson(res, 200, {
          ok: true,
          service: "chipos-bootstrap-installer-http",
          endpoints: [
            "GET /health",
            "GET /installer/example",
            "GET /installer/checkpoint?stateFile=...",
            "POST /installer/plan",
            "POST /installer/run",
            "POST /installer/resume",
            "POST /installer/handoff/check",
            "POST /installer/handoff/session",
            "GET /installer/handoff/status?confirmationToken=...",
            "POST /installer/handoff/confirm",
          ],
        });
        return;
      }

      sendError(res, 404, "Not found");
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : "Unexpected installer server error.";
      const statusCode =
        error &&
        typeof error === "object" &&
        "statusCode" in error &&
        Number.isFinite(Number((error as { statusCode?: unknown }).statusCode))
          ? Number((error as { statusCode?: unknown }).statusCode)
          : null;
      const stateFilePath =
        error &&
        typeof error === "object" &&
        "stateFilePath" in error &&
        typeof (error as { stateFilePath?: unknown }).stateFilePath === "string"
          ? String((error as { stateFilePath?: unknown }).stateFilePath)
          : undefined;
      const mismatchFields =
        error &&
        typeof error === "object" &&
        "mismatchFields" in error &&
        Array.isArray((error as { mismatchFields?: unknown }).mismatchFields)
          ? (error as { mismatchFields: unknown[] }).mismatchFields.filter(
              (value): value is string => typeof value === "string" && Boolean(value.trim())
            )
          : undefined;
      const issues =
        error && typeof error === "object" && "issues" in error
          ? (error as { issues?: BootstrapInstallerValidationIssue[] }).issues
          : undefined;
      const extra: Record<string, unknown> = {
        ...(issues ? { issues } : {}),
        ...(stateFilePath ? { stateFilePath: apiStateFilePath(stateFilePath) } : {}),
        ...(mismatchFields && mismatchFields.length > 0
          ? { mismatchFields }
          : {}),
      };
      sendError(
        res,
        statusCode ||
          (message === "Invalid bootstrap installer input."
          ? 400
          : /handoff token is too close to expiry|invalid handoff token expiry/i.test(
                message.toLowerCase()
              )
            ? 409
            : 500),
        message,
        Object.keys(extra).length > 0 ? extra : undefined
      );
    }
  });
}

export function startBootstrapInstallerHttpServer(
  options: BootstrapInstallerHttpServerOptions = {}
): Promise<http.Server> {
  const host = options.host || DEFAULT_INSTALLER_HOST;
  const port = options.port ?? DEFAULT_INSTALLER_PORT;
  const server = createBootstrapInstallerHttpServer();
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      server.off("error", reject);
      resolve(server);
    });
  });
}

function parseCliArgs(argv: string[]): BootstrapInstallerHttpServerOptions {
  let host: string | undefined;
  let port: number | undefined;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--host") {
      host = argv[index + 1] || undefined;
      index += 1;
      continue;
    }
    if (arg === "--port") {
      const parsed = Number(argv[index + 1] || "");
      port = Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : undefined;
      index += 1;
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      process.stdout.write(
        [
          "Usage:",
          "  npm run installer:serve",
          "  npm run installer:serve -- --host 127.0.0.1 --port 4330",
        ].join("\n") + "\n"
      );
      process.exit(0);
    }
  }
  return { host, port };
}

async function main(): Promise<void> {
  const options = parseCliArgs(process.argv.slice(2));
  const server = await startBootstrapInstallerHttpServer(options);
  const address = server.address();
  if (!address || typeof address === "string") {
    process.stdout.write("ChipOS bootstrap installer HTTP server is running.\n");
    return;
  }
  process.stdout.write(
    `ChipOS bootstrap installer HTTP server listening on http://${address.address}:${address.port}\n`
  );
}

function isMainModule(): boolean {
  if (!process.argv[1]) return false;
  return import.meta.url === pathToFileURL(process.argv[1]).href;
}

if (isMainModule()) {
  void main();
}
