import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import http from "node:http";
import net from "node:net";
import { fileURLToPath } from "node:url";
import { KernelStateStore } from "./storage.js";

const TEST_FILE_PATH = fileURLToPath(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(TEST_FILE_PATH), "..");
const SERVER_ENTRY = path.join(REPO_ROOT, "src", "server.ts");
process.env.CHIPOS_PROJECT_DISCOVERY_ROOTS ||= `/srv,${os.tmpdir()}`;

interface StartedServer {
  baseUrl: string;
  stop: () => Promise<void>;
}

function createFakeOllamaPath(models: string[]): string {
  const binDir = path.join(os.tmpdir(), `chipos-fake-ollama-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  mkdirSync(binDir, {
    recursive: true,
  });
  const gitBinary = process.env.PATH?.split(path.delimiter)
    .map((entry) => path.join(entry, "git"))
    .find((candidate) => existsSync(candidate));
  if (gitBinary) {
    writeFileSync(path.join(binDir, "git"), `#!/bin/sh\nexec "${gitBinary}" "$@"\n`, { mode: 0o755 });
  }
  const ollamaPath = path.join(binDir, "ollama");
  const lines = [
    "#!/bin/sh",
    "if [ \"$1\" = \"--version\" ]; then",
    "  echo \"ollama version 0.6.0\"",
    "  exit 0",
    "fi",
    "if [ \"$1\" = \"list\" ]; then",
    "  echo \"NAME ID SIZE MODIFIED\"",
  ];
  for (const model of models) {
    lines.push(`  echo \"${model} test-id 4 GB now\"`);
  }
  lines.push("  exit 0");
  lines.push("fi");
  lines.push("exit 1");
  lines.push("");
  writeFileSync(ollamaPath, lines.join("\n"), {
    mode: 0o755,
  });
  return binDir;
}

function createGitOnlyPath(): string {
  const binDir = path.join(os.tmpdir(), `chipos-git-only-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  mkdirSync(binDir, {
    recursive: true,
  });
  const gitBinary = process.env.PATH?.split(path.delimiter)
    .map((entry) => path.join(entry, "git"))
    .find((candidate) => existsSync(candidate));
  if (gitBinary) {
    writeFileSync(path.join(binDir, "git"), `#!/bin/sh\nexec "${gitBinary}" "$@"\n`, { mode: 0o755 });
  }
  return binDir;
}

async function advanceSetupToStep(
  baseUrl: string,
  input: {
    companyId: string;
    workspaceId: string;
    channelId: string;
    targetKind: string;
  }
): Promise<{ status: number; body: unknown }> {
  let setup = await jsonRequest(baseUrl, `/companies/${encodeURIComponent(input.companyId)}/setup?workspaceId=${encodeURIComponent(input.workspaceId)}`, {
    apiKey: "test-bootstrap-key",
  });
  for (
    let attempt = 0;
    attempt < 10 &&
    setup.status === 200 &&
    ((setup.body as { nextExecution?: { kind?: string } | null }).nextExecution?.kind || null) !== input.targetKind;
    attempt += 1
  ) {
    await jsonRequest(baseUrl, `/companies/${encodeURIComponent(input.companyId)}/setup/dispatch`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: input.workspaceId,
        channelId: input.channelId,
        automatic: true,
      },
    });
    setup = await jsonRequest(baseUrl, `/companies/${encodeURIComponent(input.companyId)}/setup?workspaceId=${encodeURIComponent(input.workspaceId)}`, {
      apiKey: "test-bootstrap-key",
    });
  }
  return setup;
}

async function waitForHealthy(baseUrl: string): Promise<void> {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/health`);
      if (response.ok) return;
    } catch {
      // Keep polling.
    }
    await delay(100);
  }
  throw new Error(`Server did not become healthy at ${baseUrl}`);
}

async function waitForCondition(check: () => Promise<boolean>, timeoutMs = 5_000): Promise<void> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (await check()) return;
    await delay(100);
  }
  throw new Error("Condition was not met before timeout");
}

async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      if (!address || typeof address === "string") {
        probe.close();
        reject(new Error("Failed to acquire a free port"));
        return;
      }
      const { port } = address;
      probe.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(port);
      });
    });
  });
}

async function startServer(envOverrides: Record<string, string> = {}): Promise<StartedServer> {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const dataDir =
    envOverrides.CHIPOS_DATA_DIR ||
    path.join(os.tmpdir(), `chipos-server-test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const child = spawn(
    process.execPath,
    ["--import", "tsx", SERVER_ENTRY],
    {
      cwd: REPO_ROOT,
      env: {
        ...process.env,
        PORT: String(port),
        CHIPOS_BOOTSTRAP_API_KEY: "test-bootstrap-key",
        CHIPOS_ALLOW_MOCK_PROVIDERS: "1",
        CHIPOS_STATE_SECRET: "test-server-state-secret",
        CHIPOS_REQUIRE_ENCRYPTED_STATE: "1",
        CHIPOS_DATA_DIR: dataDir,
        CHIPOS_SETUP_RUNNER_INTERVAL_MS: "0",
        CHIPOS_SKILL_RUNNER_INTERVAL_MS: "0",
        CHIPOS_FRONTIER_RUNNER_INTERVAL_MS: "0",
        ...envOverrides,
      },
      stdio: "ignore",
    }
  );

  await waitForHealthy(baseUrl);

  return {
    baseUrl,
    stop: async () => {
      child.kill("SIGTERM");
      await new Promise<void>((resolve) => {
        child.once("exit", () => resolve());
        setTimeout(() => resolve(), 2000);
      });
    },
  };
}

function createGatewayScript(source: string): string {
  const scriptPath = path.join(os.tmpdir(), `chipos-gateway-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.mjs`);
  writeFileSync(scriptPath, source, "utf8");
  return scriptPath;
}

async function jsonRequest(
  baseUrl: string,
  pathName: string,
  options: {
    method?: string;
    apiKey?: string;
    body?: unknown;
  } = {}
): Promise<{ status: number; body: unknown }> {
  const headers: Record<string, string> = {};
  if (options.apiKey) {
    headers.authorization = `Bearer ${options.apiKey}`;
  }
  if (options.body !== undefined) {
    headers["content-type"] = "application/json";
  }
  const response = await fetch(`${baseUrl}${pathName}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  return {
    status: response.status,
    body: (await response.json()) as unknown,
  };
}

test("server audits missing auth and denied credential escalation attempts", async () => {
  const server = await startServer({
    CHIPOS_AUTH_MAX_FAILURES: "2",
    CHIPOS_AUTH_WINDOW_MS: "60000",
  });
  try {
    const unauthorized = await jsonRequest(server.baseUrl, "/companies/c1/policy");
    assert.equal(unauthorized.status, 401);
    const unauthorizedAgain = await jsonRequest(server.baseUrl, "/companies/c1/policy");
    assert.equal(unauthorizedAgain.status, 429);

    const invalidApiKey = await jsonRequest(server.baseUrl, "/companies/c1/policy", {
      apiKey: "bad-key-1",
    });
    assert.equal(invalidApiKey.status, 401);
    const invalidApiKeyRotated = await jsonRequest(server.baseUrl, "/companies/c1/policy", {
      apiKey: "bad-key-2",
    });
    assert.equal(invalidApiKeyRotated.status, 429);

    const issueAdmin = await jsonRequest(server.baseUrl, "/companies/c1/credentials", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        role: "company_admin",
        label: "company admin",
      },
    });
    assert.equal(issueAdmin.status, 201);
    const adminKey = String((issueAdmin.body as { apiKey: string }).apiKey);

    const deniedEscalation = await jsonRequest(server.baseUrl, "/companies/c1/credentials", {
      method: "POST",
      apiKey: adminKey,
      body: {
        role: "company_admin",
        label: "escalation attempt",
      },
    });
    assert.equal(deniedEscalation.status, 403);

    const globalAudit = await jsonRequest(server.baseUrl, "/audit?companyId=c1&limit=50", {
      apiKey: "test-bootstrap-key",
    });
    assert.equal(globalAudit.status, 200);
    const events = (globalAudit.body as { events: Array<{ action: string; outcome: string }> }).events;
    assert.equal(events.some((event) => event.action === "credential_issue_denied" && event.outcome === "failure"), true);
    assert.equal(events.some((event) => event.action === "credential_issued" && event.outcome === "success"), true);

    const allAudit = await jsonRequest(server.baseUrl, "/audit?limit=50", {
      apiKey: "test-bootstrap-key",
    });
    assert.equal(allAudit.status, 200);
    const allEvents = (allAudit.body as { events: Array<{ action: string; outcome: string }> }).events;
    assert.equal(allEvents.some((event) => event.action === "auth_missing_api_key" && event.outcome === "failure"), true);
    assert.equal(allEvents.some((event) => event.action === "auth_rate_limited" && event.outcome === "failure"), true);

    const verifyAudit = await jsonRequest(server.baseUrl, "/audit/verify", {
      apiKey: "test-bootstrap-key",
    });
    assert.equal(verifyAudit.status, 200);
    assert.equal((verifyAudit.body as { ok: boolean }).ok, true);
  } finally {
    await server.stop();
  }
});

test("server serves the built-in ChipOS web app shell and assets without API auth", async () => {
  const server = await startServer();
  try {
    const html = await fetch(`${server.baseUrl}/`);
    assert.equal(html.status, 200);
    assert.match(String(html.headers.get("content-type")), /text\/html/);
    assert.equal(html.headers.get("cache-control"), "no-store");
    assert.equal(html.headers.get("x-content-type-options"), "nosniff");
    assert.equal(html.headers.get("x-frame-options"), "DENY");
    assert.equal(html.headers.get("referrer-policy"), "no-referrer");
    assert.match(String(html.headers.get("content-security-policy") || ""), /default-src 'self'/i);
    const htmlBody = await html.text();
    assert.match(htmlBody, /Talk to your server and let ChipOS turn it into company software/i);
    assert.match(htmlBody, /src="\/app\.js"/i);
    assert.match(htmlBody, /href="\/app\.css"/i);
    assert.match(htmlBody, /Primary Engine/i);
    assert.match(htmlBody, /id="engine-form"/i);

    const script = await fetch(`${server.baseUrl}/app.js`);
    assert.equal(script.status, 200);
    assert.match(String(script.headers.get("content-type")), /text\/javascript/);
    assert.equal(script.headers.get("x-content-type-options"), "nosniff");
    assert.equal(script.headers.get("x-frame-options"), "DENY");
    const scriptBody = await script.text();
    assert.match(scriptBody, /chat\/bootstrap/i);
    assert.match(scriptBody, /General/i);
    assert.match(scriptBody, /saveEngineConnection/i);
    assert.match(scriptBody, /engine-form/i);

    const css = await fetch(`${server.baseUrl}/app.css`);
    assert.equal(css.status, 200);
    assert.match(String(css.headers.get("content-type")), /text\/css/);
    assert.equal(css.headers.get("x-content-type-options"), "nosniff");
    assert.equal(css.headers.get("x-frame-options"), "DENY");
    const cssBody = await css.text();
    assert.match(cssBody, /page-shell/i);
    assert.match(cssBody, /workspace-grid/i);
  } finally {
    await server.stop();
  }
});

test("server lets the configured owner log in with email and password and receive an opaque browser session", async () => {
  const server = await startServer();
  try {
    const firstWhoami = await fetch(`${server.baseUrl}/auth/whoami`);
    assert.equal(firstWhoami.status, 401);
    const secondWhoami = await fetch(`${server.baseUrl}/auth/whoami`);
    assert.equal(secondWhoami.status, 401);

    const owner = await jsonRequest(server.baseUrl, "/companies/c5/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "en",
        password: "founder-secret",
      },
    });
    assert.equal(owner.status, 200);

    const loginResponse = await fetch(`${server.baseUrl}/companies/c5/owner/login`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        email: "founder@example.com",
        password: "founder-secret",
      }),
    });
    assert.equal(loginResponse.status, 200);
    const loginBody = (await loginResponse.json()) as {
      credential: { companyId: string | null; role: string };
      owner: { email: string };
      sessionMode: string;
    };
    const cookieHeader = String(loginResponse.headers.get("set-cookie") || "");
    const sessionCookie = cookieHeader.split(";")[0] || "";
    const sessionValue = sessionCookie.split("=")[1] || "";
    assert.equal(loginBody.owner.email, "founder@example.com");
    assert.equal(loginBody.credential.companyId, "c5");
    assert.equal(loginBody.credential.role, "company_admin");
    assert.equal(loginBody.sessionMode, "cookie");
    assert.match(cookieHeader, /chipos_session=session_/i);
    assert.match(cookieHeader, /HttpOnly/i);
    assert.match(cookieHeader, /SameSite=Strict/i);
    assert.ok(sessionValue.length >= "session_".length + 24);
    assert.equal(sessionValue.startsWith("chipos_"), false);

    const whoamiResponse = await fetch(`${server.baseUrl}/auth/whoami`, {
      headers: {
        cookie: sessionCookie,
      },
    });
    assert.equal(whoamiResponse.status, 200);
    assert.equal(((await whoamiResponse.json()) as { companyId: string | null }).companyId, "c5");

    const engineReconnect = await fetch(`${server.baseUrl}/companies/c5/engines`, {
      method: "PUT",
      headers: {
        cookie: sessionCookie,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        installerFlavor: "codex",
        kind: "codex",
        authMode: "account_login",
        status: "connected",
        accountLabel: "founder@openai",
      }),
    });
    assert.equal(engineReconnect.status, 200);
    const engineBody = (await engineReconnect.json()) as { status: string; accountLabel?: string };
    assert.equal(engineBody.status, "connected");
    assert.equal(engineBody.accountLabel, "founder@openai");

    const logoutResponse = await fetch(`${server.baseUrl}/auth/logout`, {
      method: "POST",
      headers: {
        cookie: sessionCookie,
      },
    });
    assert.equal(logoutResponse.status, 200);
    assert.match(String(logoutResponse.headers.get("set-cookie") || ""), /Max-Age=0/i);

    const afterLogout = await fetch(`${server.baseUrl}/auth/whoami`, {
      headers: {
        cookie: sessionCookie,
      },
    });
    assert.equal(afterLogout.status, 401);

    const denied = await jsonRequest(server.baseUrl, "/companies/c5/owner/login", {
      method: "POST",
      body: {
        email: "founder@example.com",
        password: "wrong-secret",
      },
    });
    assert.equal(denied.status, 401);
  } finally {
    await server.stop();
  }
});

test("server can bridge installer handoff into a real owner browser session", async () => {
  const server = await startServer();
  try {
    const owner = await jsonRequest(server.baseUrl, "/companies/c5handoff/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "en",
        password: "founder-secret",
      },
    });
    assert.equal(owner.status, 200);

    const readinessResponse = await fetch(`${server.baseUrl}/companies/c5handoff/owner/handoff/check`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        email: "founder@example.com",
        password: "founder-secret",
      }),
    });
    assert.equal(readinessResponse.status, 200);

    const handoffResponse = await fetch(`${server.baseUrl}/companies/c5handoff/owner/handoff`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        email: "founder@example.com",
        password: "founder-secret",
      }),
    });
    assert.equal(handoffResponse.status, 200);
    const handoffBody = (await handoffResponse.json()) as {
      handoffToken: string;
      expiresAt: string;
      owner: { email: string };
    };
    assert.equal(handoffBody.owner.email, "founder@example.com");
    assert.match(handoffBody.handoffToken, /^handoff_/);
    assert.ok(handoffBody.handoffToken.length >= "handoff_".length + 24);
    assert.match(handoffBody.expiresAt, /^\d{4}-\d{2}-\d{2}T/);

    const exchangeResponse = await fetch(`${server.baseUrl}/auth/handoff/exchange`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        handoffToken: handoffBody.handoffToken,
      }),
    });
    assert.equal(exchangeResponse.status, 200);
    const exchangeBody = (await exchangeResponse.json()) as {
      owner: { email: string };
      sessionMode: string;
    };
    const cookieHeader = String(exchangeResponse.headers.get("set-cookie") || "");
    const sessionCookie = cookieHeader.split(";")[0] || "";
    assert.equal(exchangeBody.owner.email, "founder@example.com");
    assert.equal(exchangeBody.sessionMode, "cookie");
    assert.match(cookieHeader, /chipos_session=session_/i);

    const whoamiResponse = await fetch(`${server.baseUrl}/auth/whoami`, {
      headers: {
        cookie: sessionCookie,
      },
    });
    assert.equal(whoamiResponse.status, 200);
    assert.equal(((await whoamiResponse.json()) as { companyId: string | null }).companyId, "c5handoff");

    const secondExchange = await fetch(`${server.baseUrl}/auth/handoff/exchange`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        handoffToken: handoffBody.handoffToken,
      }),
    });
    assert.equal(secondExchange.status, 401);
  } finally {
    await server.stop();
  }
});

test("server rejects cross-site browser POSTs before mutating founder auth or session state", async () => {
  const server = await startServer();
  try {
    const owner = await jsonRequest(server.baseUrl, "/companies/c5csrf/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "en",
        password: "founder-secret",
      },
    });
    assert.equal(owner.status, 200);

    const crossSiteLogin = await fetch(`${server.baseUrl}/companies/c5csrf/owner/login`, {
      method: "POST",
      headers: {
        origin: "https://evil.example",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        email: "founder@example.com",
        password: "founder-secret",
      }),
    });
    assert.equal(crossSiteLogin.status, 403);
    assert.equal(((await crossSiteLogin.json()) as { error: string }).error, "Cross-site browser request blocked");

    const loginResponse = await fetch(`${server.baseUrl}/companies/c5csrf/owner/login`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        email: "founder@example.com",
        password: "founder-secret",
      }),
    });
    assert.equal(loginResponse.status, 200);
    const sessionCookie = String(loginResponse.headers.get("set-cookie") || "").split(";")[0] || "";

    const crossSiteMutation = await fetch(`${server.baseUrl}/companies/c5csrf/engines`, {
      method: "PUT",
      headers: {
        cookie: sessionCookie,
        "content-type": "application/json",
        "sec-fetch-site": "cross-site",
      },
      body: JSON.stringify({
        installerFlavor: "codex",
        kind: "codex",
        authMode: "account_login",
        status: "connected",
        accountLabel: "founder@openai",
      }),
    });
    assert.equal(crossSiteMutation.status, 403);
    assert.equal(((await crossSiteMutation.json()) as { error: string }).error, "Cross-site browser request blocked");
  } finally {
    await server.stop();
  }
});

test("server rate limits repeated invalid owner handoff exchanges from the same source", async () => {
  const server = await startServer({
    CHIPOS_AUTH_MAX_FAILURES: "2",
    CHIPOS_AUTH_WINDOW_MS: "60000",
  });
  try {
    const firstExchange = await fetch(`${server.baseUrl}/auth/handoff/exchange`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        handoffToken: "handoff_invalid_one",
      }),
    });
    assert.equal(firstExchange.status, 401);

    const secondExchange = await fetch(`${server.baseUrl}/auth/handoff/exchange`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        handoffToken: "handoff_invalid_two",
      }),
    });
    assert.equal(secondExchange.status, 429);
  } finally {
    await server.stop();
  }
});

test("server rate limits repeated failed owner login attempts", async () => {
  const server = await startServer({
    CHIPOS_OWNER_LOGIN_MAX_FAILURES: "1",
    CHIPOS_OWNER_LOGIN_WINDOW_MS: "60000",
  });
  try {
    const owner = await jsonRequest(server.baseUrl, "/companies/c55/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "en",
        password: "founder-secret",
      },
    });
    assert.equal(owner.status, 200);

    const firstDenied = await jsonRequest(server.baseUrl, "/companies/c55/owner/login", {
      method: "POST",
      body: {
        email: "founder@example.com",
        password: "wrong-secret",
      },
    });
    assert.equal(firstDenied.status, 401);

    const secondDenied = await jsonRequest(server.baseUrl, "/companies/c55/owner/login", {
      method: "POST",
      body: {
        email: "founder@example.com",
        password: "wrong-secret",
      },
    });
    assert.equal(secondDenied.status, 429);
  } finally {
    await server.stop();
  }
});

test("server can verify a primary engine through the owner browser session", async () => {
  const verifyPort = await getFreePort();
  const verifyBaseUrl = `http://127.0.0.1:${verifyPort}/v1`;
  let verifyServer: http.Server | null = null;
  const server = await startServer({
    CHIPOS_ENGINE_VERIFY_OPENAI_BASE_URL: verifyBaseUrl,
  });
  try {
    verifyServer = http.createServer(async (req, res) => {
      assert.equal(req.method, "POST");
      assert.equal(req.url, "/v1/responses");
      assert.equal(String(req.headers.authorization || ""), "Bearer openai-secret");
      for await (const _chunk of req) {
        // Drain request body.
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ output_text: "ENGINE_OK" }));
    });
    await new Promise<void>((resolve) => verifyServer!.listen(verifyPort, "127.0.0.1", () => resolve()));

    const owner = await jsonRequest(server.baseUrl, "/companies/c56/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "en",
        password: "founder-secret",
      },
    });
    assert.equal(owner.status, 200);

    const project = await jsonRequest(server.baseUrl, "/companies/c56/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w56",
        label: "Company app",
        rootPath: "/srv/company-app-engine-success",
        source: "server_existing",
        gitInitialized: true,
      },
    });
    assert.equal(project.status, 201);
    const projectId = String((project.body as { projectId: string }).projectId);

    const activated = await jsonRequest(
      server.baseUrl,
      `/companies/c56/projects/${encodeURIComponent(projectId)}/activate`,
      {
        method: "POST",
        apiKey: "test-bootstrap-key",
        body: {
          workspaceId: "w56",
        },
      }
    );
    assert.equal(activated.status, 200);

    const loginResponse = await fetch(`${server.baseUrl}/companies/c56/owner/login`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        email: "founder@example.com",
        password: "founder-secret",
      }),
    });
    assert.equal(loginResponse.status, 200);
    const sessionCookie = String(loginResponse.headers.get("set-cookie") || "").split(";")[0] || "";

    const verifyResponse = await fetch(`${server.baseUrl}/companies/c56/engines/verify`, {
      method: "POST",
      headers: {
        cookie: sessionCookie,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        installerFlavor: "codex",
        authMode: "api_key",
        accountLabel: "founder@openai",
        apiKey: "openai-secret",
      }),
    });
    assert.equal(verifyResponse.status, 200);
    const verified = (await verifyResponse.json()) as {
      engine: { engineId: string; status: string; authMode: string; accountLabel?: string };
      verification: { vendor: string; model: string; output: string };
    };
    assert.equal(verified.engine.status, "connected");
    assert.equal(verified.engine.authMode, "api_key");
    assert.equal(verified.engine.accountLabel, "founder@openai");
    assert.equal(verified.verification.vendor, "openai");
    assert.equal(verified.verification.output, "ENGINE_OK");

    const setupResponse = await fetch(`${server.baseUrl}/companies/c56/setup?workspaceId=w56`, {
      headers: {
        cookie: sessionCookie,
      },
    });
    assert.equal(setupResponse.status, 200);
    const setup = (await setupResponse.json()) as {
      plan: { status: string };
      installReadiness: {
        status: string;
        transition: { nextAction?: { kind: string } };
        milestones: {
          engineConnected: { state: string };
          localRuntimeComplete: { state: string };
        };
      };
    };
    assert.equal(setup.plan.status, "running");
    assert.equal(setup.installReadiness.status, "engine_connected");
    assert.equal(setup.installReadiness.transition.nextAction?.kind, "finish_local_setup");
    assert.equal(setup.installReadiness.milestones.engineConnected.state, "completed");
    assert.equal(setup.installReadiness.milestones.localRuntimeComplete.state, "blocked");

    const memoryResponse = await fetch(
      `${server.baseUrl}/memory/c56?domain=workflow&tag=engine&relationshipId=${encodeURIComponent(verified.engine.engineId)}`,
      {
        headers: {
          cookie: sessionCookie,
        },
      }
    );
    assert.equal(memoryResponse.status, 200);
    const memoryPage = (await memoryResponse.json()) as {
      nodes: Array<{ title: string; tags: string[] }>;
    };
    assert.equal(memoryPage.nodes[0]?.title, "Primary engine connected for founder@openai");
    assert.equal(memoryPage.nodes[0]?.tags.includes("connected"), true);
  } finally {
    await server.stop();
    if (verifyServer) {
      await new Promise<void>((resolve) => verifyServer!.close(() => resolve()));
    }
  }
});

test("server returns the failed primary-engine record when verification fails", async () => {
  const verifyPort = await getFreePort();
  const verifyBaseUrl = `http://127.0.0.1:${verifyPort}/v1`;
  let verifyServer: http.Server | null = null;
  const server = await startServer({
    CHIPOS_ENGINE_VERIFY_OPENAI_BASE_URL: verifyBaseUrl,
  });
  try {
    verifyServer = http.createServer(async (req, res) => {
      assert.equal(req.method, "POST");
      assert.equal(req.url, "/v1/responses");
      for await (const _chunk of req) {
        // Drain request body.
      }
      res.writeHead(401, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: { message: "Incorrect API key provided." } }));
    });
    await new Promise<void>((resolve) => verifyServer!.listen(verifyPort, "127.0.0.1", () => resolve()));

    const owner = await jsonRequest(server.baseUrl, "/companies/c56f/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "en",
        password: "founder-secret",
      },
    });
    assert.equal(owner.status, 200);

    const loginResponse = await fetch(`${server.baseUrl}/companies/c56f/owner/login`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        email: "founder@example.com",
        password: "founder-secret",
      }),
    });
    assert.equal(loginResponse.status, 200);
    const sessionCookie = String(loginResponse.headers.get("set-cookie") || "").split(";")[0] || "";

    const verifyResponse = await fetch(`${server.baseUrl}/companies/c56f/engines/verify`, {
      method: "POST",
      headers: {
        cookie: sessionCookie,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        installerFlavor: "codex",
        authMode: "api_key",
        accountLabel: "founder@openai",
        apiKey: "bad-openai-secret",
      }),
    });
    assert.equal(verifyResponse.status, 400);
    const failed = (await verifyResponse.json()) as {
      error: string;
      engine: { status: string; failureReason?: string; accountLabel?: string } | null;
    };
    assert.match(failed.error, /Incorrect API key provided\./);
    assert.equal(failed.engine?.status, "disconnected");
    assert.match(String(failed.engine?.failureReason || ""), /Incorrect API key provided\./);
    assert.equal(failed.engine?.accountLabel, "founder@openai");
  } finally {
    await server.stop();
    if (verifyServer) {
      await new Promise<void>((resolve) => verifyServer!.close(() => resolve()));
    }
  }
});

test("server can verify and use an account-login primary engine through the installed gateway", async () => {
  const scriptPath = createGatewayScript(`
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  input += chunk;
});
process.stdin.on('end', () => {
  const payload = input ? JSON.parse(input) : {};
  const action = process.argv[2];
  if (action === 'verify') {
    process.stdout.write(JSON.stringify({
      connected: true,
      accountLabel: payload.accountLabel || 'founder@openai',
      model: 'codex-gateway-model',
      output: 'ACCOUNT_OK'
    }));
    return;
  }
  process.stdout.write(JSON.stringify({
    model: 'codex-gateway-model',
    summary: 'Gateway executed founder task.',
    output: 'ACCOUNT_GATEWAY_TASK_OK'
  }));
});
`);
  const server = await startServer({
    CHIPOS_CODEX_ACCOUNT_GATEWAY_COMMAND: `${process.execPath} ${scriptPath}`,
  });
  try {
    const owner = await jsonRequest(server.baseUrl, "/companies/c56a/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "en",
        password: "founder-secret",
      },
    });
    assert.equal(owner.status, 200);

    const loginResponse = await fetch(`${server.baseUrl}/companies/c56a/owner/login`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        email: "founder@example.com",
        password: "founder-secret",
      }),
    });
    assert.equal(loginResponse.status, 200);
    const sessionCookie = String(loginResponse.headers.get("set-cookie") || "").split(";")[0] || "";

    const verifyResponse = await fetch(`${server.baseUrl}/companies/c56a/engines/verify`, {
      method: "POST",
      headers: {
        cookie: sessionCookie,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        installerFlavor: "codex",
        authMode: "account_login",
        accountLabel: "founder@openai",
      }),
    });
    assert.equal(verifyResponse.status, 200);
    const verified = (await verifyResponse.json()) as {
      engine: { status: string; authMode: string; accountLabel?: string };
      verification: { vendor: string; model: string; output: string };
    };
    assert.equal(verified.engine.status, "connected");
    assert.equal(verified.engine.authMode, "account_login");
    assert.equal(verified.engine.accountLabel, "founder@openai");
    assert.equal(verified.verification.vendor, "openai");
    assert.equal(verified.verification.output, "ACCOUNT_OK");

    const taskResponse = await fetch(`${server.baseUrl}/tasks`, {
      method: "POST",
      headers: {
        cookie: sessionCookie,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        company: { companyId: "c56a", name: "Gateway Co", primaryJurisdiction: "US" },
        workspace: { workspaceId: "w56a", companyId: "c56a", name: "Main" },
        actor: { actorId: "a56a", workspaceId: "w56a", name: "Founder", role: "owner", isOwner: true },
        input: {
          text: "Review the active code flow and suggest the next change.",
          dataClassification: "internal",
        },
      }),
    });
    assert.equal(taskResponse.status, 201);
    const task = (await taskResponse.json()) as {
      status: string;
      result?: { provider?: string; output?: string };
    };
    assert.equal(task.status, "completed");
    assert.match(String(task.result?.provider || ""), /^managed-account-/);
    assert.equal(task.result?.output, "ACCOUNT_GATEWAY_TASK_OK");
  } finally {
    await server.stop();
  }
});

test("server preserves auth rate limits across restart when using durable limiter storage", async () => {
  const dataDir = path.join(
    os.tmpdir(),
    `chipos-server-rate-limit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  const env = {
    CHIPOS_AUTH_MAX_FAILURES: "2",
    CHIPOS_AUTH_WINDOW_MS: "60000",
    CHIPOS_AUTH_LIMITER_BACKEND: "file",
    CHIPOS_DATA_DIR: dataDir,
  };

  const firstServer = await startServer(env);
  try {
    const firstFailure = await jsonRequest(firstServer.baseUrl, "/companies/c1/policy");
    assert.equal(firstFailure.status, 401);
    const blocked = await jsonRequest(firstServer.baseUrl, "/companies/c1/policy");
    assert.equal(blocked.status, 429);
  } finally {
    await firstServer.stop();
  }

  const secondServer = await startServer(env);
  try {
    const stillBlocked = await jsonRequest(secondServer.baseUrl, "/companies/c1/policy");
    assert.equal(stillBlocked.status, 429);
  } finally {
    await secondServer.stop();
    rmSync(dataDir, { recursive: true, force: true });
  }
});

test("server reads and updates company execution bias policy", async () => {
  const server = await startServer();
  try {
    const issueAdmin = await jsonRequest(server.baseUrl, "/companies/c9/credentials", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        role: "company_admin",
        label: "company admin",
      },
    });
    assert.equal(issueAdmin.status, 201);
    const adminKey = String((issueAdmin.body as { apiKey: string }).apiKey);

    const initial = await jsonRequest(server.baseUrl, "/companies/c9/policy", {
      apiKey: adminKey,
    });
    assert.equal(initial.status, 200);
    assert.equal((initial.body as { executionBias: string }).executionBias, "prefer_local");

    const updated = await jsonRequest(server.baseUrl, "/companies/c9/policy", {
      method: "PUT",
      apiKey: adminKey,
      body: {
        executionBias: "prefer_cloud",
      },
    });
    assert.equal(updated.status, 200);
    assert.equal((updated.body as { executionBias: string }).executionBias, "prefer_cloud");

    const reread = await jsonRequest(server.baseUrl, "/companies/c9/policy", {
      apiKey: adminKey,
    });
    assert.equal(reread.status, 200);
    assert.equal((reread.body as { executionBias: string }).executionBias, "prefer_cloud");
  } finally {
    await server.stop();
  }
});

test("server exposes audit mirror dead letters and replay results to platform admins", async () => {
  const server = await startServer({
    CHIPOS_AUDIT_MIRROR_URL: "http://127.0.0.1:9/unreachable",
    CHIPOS_AUDIT_MIRROR_TIMEOUT_MS: "250",
  });
  try {
    const issueAdmin = await jsonRequest(server.baseUrl, "/companies/c2/credentials", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        role: "company_admin",
        label: "company admin",
      },
    });
    assert.equal(issueAdmin.status, 201);

    await delay(200);

    const deadLetters = await jsonRequest(server.baseUrl, "/audit/dead-letters?limit=10", {
      apiKey: "test-bootstrap-key",
    });
    assert.equal(deadLetters.status, 200);
    const records = (deadLetters.body as { records: Array<{ sink: string; event: { action: string } }> }).records;
    assert.equal(records.length >= 1, true);
    assert.equal(records[0]?.sink, "http://127.0.0.1:9/unreachable");
    assert.equal(records.some((record) => record.event.action === "credential_issued"), true);

    const replay = await jsonRequest(server.baseUrl, "/audit/dead-letters/replay?limit=1", {
      method: "POST",
      apiKey: "test-bootstrap-key",
    });
    assert.equal(replay.status, 200);
    assert.equal((replay.body as { attempted: number }).attempted, 1);
  } finally {
    await server.stop();
  }
});

test("server can auto-replay audit mirror dead letters when the sink comes back", async () => {
  const mirrorPort = await getFreePort();
  const mirrorUrl = `http://127.0.0.1:${mirrorPort}/mirror`;
  const server = await startServer({
    CHIPOS_AUDIT_MIRROR_URL: mirrorUrl,
    CHIPOS_AUDIT_MIRROR_TIMEOUT_MS: "250",
    CHIPOS_AUDIT_MIRROR_REPLAY_INTERVAL_MS: "200",
    CHIPOS_AUDIT_MIRROR_REPLAY_LIMIT: "5",
  });

  let deliveredEvents = 0;
  let mirrorServer: http.Server | null = null;
  try {
    const issueAdmin = await jsonRequest(server.baseUrl, "/companies/c3/credentials", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        role: "company_admin",
        label: "company admin",
      },
    });
    assert.equal(issueAdmin.status, 201);

    await waitForCondition(async () => {
      const deadLetters = await jsonRequest(server.baseUrl, "/audit/dead-letters?limit=10", {
        apiKey: "test-bootstrap-key",
      });
      const records = (deadLetters.body as { records: Array<unknown> }).records;
      return deadLetters.status === 200 && records.length >= 1;
    });

    mirrorServer = http.createServer(async (req, res) => {
      for await (const _chunk of req) {
        // Drain request body.
      }
      deliveredEvents += 1;
      res.writeHead(202, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
    });
    await new Promise<void>((resolve) => mirrorServer!.listen(mirrorPort, "127.0.0.1", () => resolve()));

    await waitForCondition(async () => {
      const deadLetters = await jsonRequest(server.baseUrl, "/audit/dead-letters?limit=10", {
        apiKey: "test-bootstrap-key",
      });
      const records = (deadLetters.body as { records: Array<unknown> }).records;
      return deadLetters.status === 200 && records.length === 0;
    }, 12_000);

    assert.equal(deliveredEvents >= 1, true);
  } finally {
    await server.stop();
    if (mirrorServer) {
      await new Promise<void>((resolve) => mirrorServer!.close(() => resolve()));
    }
  }
});

test("server exposes provider telemetry to platform admins", async () => {
  const server = await startServer();
  try {
    const task = await jsonRequest(server.baseUrl, "/tasks", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        company: { companyId: "c4", name: "Telemetry Co", primaryJurisdiction: "US" },
        workspace: { workspaceId: "w4", companyId: "c4", name: "Ops" },
        actor: { actorId: "a4", workspaceId: "w4", name: "Owner", role: "owner", isOwner: true },
        input: { text: "Summarize this public update.", dataClassification: "public" },
      },
    });
    assert.equal(task.status, 201);

    const telemetry = await jsonRequest(server.baseUrl, "/providers/telemetry", {
      apiKey: "test-bootstrap-key",
    });
    assert.equal(telemetry.status, 200);
    const providers = (telemetry.body as { providers: Array<{ providerId: string; totalAttempts: number }> }).providers;
    assert.equal(providers.length >= 1, true);
    assert.equal(providers[0]?.totalAttempts >= 1, true);
  } finally {
    await server.stop();
  }
});

test("server persists and exposes company instance state", async () => {
  const server = await startServer();
  try {
    const owner = await jsonRequest(server.baseUrl, "/companies/c5/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "de",
        displayName: "Founder",
      },
    });
    assert.equal(owner.status, 200);

    const project = await jsonRequest(server.baseUrl, "/companies/c5/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5",
        label: "Main product",
        rootPath: "/srv/main-product",
        source: "server_existing",
        gitInitialized: true,
      },
    });
    assert.equal(project.status, 201);
    const projectId = String((project.body as { projectId: string }).projectId);

    const channel = await jsonRequest(server.baseUrl, "/companies/c5/channels", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5",
        kind: "general",
        name: "General",
        boundProjectId: projectId,
      },
    });
    assert.equal(channel.status, 201);
    const channelId = String((channel.body as { channelId: string }).channelId);

    const engine = await jsonRequest(server.baseUrl, "/companies/c5/engines", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        installerFlavor: "codex",
        kind: "codex",
        authMode: "account_login",
        status: "connected",
      },
    });
    assert.equal(engine.status, 200);

    const skill = await jsonRequest(server.baseUrl, "/companies/c5/skills/install", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        packageId: "official_customer_intake",
        source: "official",
        status: "installed",
      },
    });
    assert.equal(skill.status, 201);
    const skillInstallationId = String((skill.body as { installationId: string }).installationId);

    const updatedSkill = await jsonRequest(server.baseUrl, `/companies/c5/skills/${skillInstallationId}/status`, {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        status: "installed",
        approvedAt: "2026-04-01T00:00:00.000Z",
        installedAt: "2026-04-01T00:01:00.000Z",
      },
    });
    assert.equal(updatedSkill.status, 200);

    const revision = await jsonRequest(server.baseUrl, "/companies/c5/revisions", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5",
        channelId,
        projectId,
        scope: "application",
        summary: "Add onboarding panel",
        rootPath: "/srv/main-product",
        status: "staged",
      },
    });
    assert.equal(revision.status, 201);
    const revisionId = String((revision.body as { revisionId: string }).revisionId);

    const recovery = await jsonRequest(server.baseUrl, "/companies/c5/recovery", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        status: "rollback_available",
        activeRevisionId: revisionId,
        rollbackRevisionId: revisionId,
        recoveryPageEnabled: true,
      },
    });
    assert.equal(recovery.status, 200);

    const instance = await jsonRequest(server.baseUrl, "/companies/c5/instance", {
      apiKey: "test-bootstrap-key",
    });
    assert.equal(instance.status, 200);
    const body = instance.body as {
      owner: { preferredLanguage: string } | null;
      projects: Array<{ projectId: string }>;
      channels: Array<{ channelId: string }>;
      engines: Array<{ status: string }>;
      skills: Array<{ installationId: string; status: string }>;
      stagedRevisions: Array<{ revisionId: string }>;
      recovery: { status: string } | null;
    };
    assert.equal(body.owner?.preferredLanguage, "de");
    assert.equal(body.projects.some((entry) => entry.projectId === projectId), true);
    assert.equal(body.channels.some((entry) => entry.channelId === channelId), true);
    assert.equal(body.engines.some((entry) => entry.status === "connected"), true);
    assert.equal(body.skills.some((entry) => entry.installationId === skillInstallationId && entry.status === "installed"), true);
    assert.equal(body.stagedRevisions.some((entry) => entry.revisionId === revisionId), true);
    assert.equal(body.recovery?.status, "rollback_available");
  } finally {
    await server.stop();
  }
});

test("server lists and creates child workstream channels beneath General", async () => {
  const server = await startServer();
  try {
    const project = await jsonRequest(server.baseUrl, "/companies/c5c/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5c",
        label: "Company app",
        rootPath: "/srv/company-app",
        source: "server_existing",
        gitInitialized: true,
      },
    });
    assert.equal(project.status, 201);
    const projectId = String((project.body as { projectId: string }).projectId);

    const activated = await jsonRequest(server.baseUrl, `/companies/c5c/projects/${projectId}/activate`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5c",
      },
    });
    assert.equal(activated.status, 200);
    const generalChannelId = String((activated.body as { channel: { channelId: string } }).channel.channelId);

    const created = await jsonRequest(server.baseUrl, "/companies/c5c/channels", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5c",
        kind: "project",
        name: "Landing page",
        boundProjectId: projectId,
        parentChannelId: generalChannelId,
      },
    });
    assert.equal(created.status, 201);
    const createdBody = created.body as { parentChannelId?: string };
    assert.equal(createdBody.parentChannelId, generalChannelId);

    const listed = await jsonRequest(server.baseUrl, "/companies/c5c/channels?workspaceId=w5c", {
      apiKey: "test-bootstrap-key",
    });
    assert.equal(listed.status, 200);
    const listedBody = listed.body as {
      channels: Array<{ channelId: string; parentChannelId?: string; name: string }>;
    };
    assert.equal(listedBody.channels.length, 2);
    assert.equal(listedBody.channels[0]?.channelId, generalChannelId);
    assert.equal(listedBody.channels[1]?.parentChannelId, generalChannelId);
    assert.equal(listedBody.channels[1]?.name, "Landing page");

    const activatedChild = await jsonRequest(
      server.baseUrl,
      `/companies/c5c/channels/${encodeURIComponent(String((created.body as { channelId: string }).channelId))}/activate`,
      {
        method: "POST",
        apiKey: "test-bootstrap-key",
        body: {
          workspaceId: "w5c",
        },
      }
    );
    assert.equal(activatedChild.status, 200);
    const activatedChildBody = activatedChild.body as {
      channel: { channelId: string };
      project: { projectId: string };
    };
    assert.equal(activatedChildBody.channel.channelId, String((created.body as { channelId: string }).channelId));
    assert.equal(activatedChildBody.project.projectId, projectId);

    const onboarding = await jsonRequest(server.baseUrl, "/companies/c5c/onboarding?workspaceId=w5c", {
      apiKey: "test-bootstrap-key",
    });
    assert.equal(onboarding.status, 200);
    const onboardingBody = onboarding.body as {
      activeChannel: { channelId: string } | null;
    };
    assert.equal(onboardingBody.activeChannel?.channelId, String((created.body as { channelId: string }).channelId));
  } finally {
    await server.stop();
  }
});

test("server can create a frontier, plan bounded shards, and dispatch the next shard into a task", async () => {
  const server = await startServer();
  try {
    const owner = await jsonRequest(server.baseUrl, "/companies/c5f/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "en",
        password: "founder-secret",
      },
    });
    assert.equal(owner.status, 200);

    const engine = await jsonRequest(server.baseUrl, "/companies/c5f/engines", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        installerFlavor: "codex",
        kind: "codex",
        authMode: "account_login",
        status: "connected",
      },
    });
    assert.equal(engine.status, 200);

    const project = await jsonRequest(server.baseUrl, "/companies/c5f/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5f",
        label: "Crawler",
        rootPath: "/srv/crawler",
        source: "server_existing",
        gitInitialized: true,
      },
    });
    assert.equal(project.status, 201);
    const projectId = String((project.body as { projectId: string }).projectId);

    const activated = await jsonRequest(server.baseUrl, `/companies/c5f/projects/${projectId}/activate`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5f",
      },
    });
    assert.equal(activated.status, 200);
    const channelId = String((activated.body as { channel: { channelId: string } }).channel.channelId);

    const createdFrontier = await jsonRequest(server.baseUrl, "/companies/c5f/frontiers", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5f",
        kind: "crawl",
        title: "VN chamber crawl",
        objective: "Split the chamber directory into bounded alphabet shards.",
        shardStrategy: "alphabet_range",
        sourceLabel: "Vietnam Chamber",
      },
    });
    assert.equal(createdFrontier.status, 201);
    const frontierId = String((createdFrontier.body as { frontierId: string }).frontierId);

    const planned = await jsonRequest(
      server.baseUrl,
      `/companies/c5f/frontiers/${encodeURIComponent(frontierId)}/shards/plan`,
      {
        method: "POST",
        apiKey: "test-bootstrap-key",
        body: {
          shards: [
            {
              label: "A-C",
              objective: "Inspect the A-C chamber range only.",
              coverageKey: "alphabet:A-C",
              inputHints: ["A-C", "members 1-10"],
            },
          ],
        },
      }
    );
    assert.equal(planned.status, 200);
    const plannedBody = planned.body as {
      frontier: { totalShards: number; pendingShards: number };
      shards: Array<{ shardId: string; coverageKey?: string }>;
    };
    assert.equal(plannedBody.frontier.totalShards, 1);
    assert.equal(plannedBody.frontier.pendingShards, 1);
    assert.equal(plannedBody.shards[0]?.coverageKey, "alphabet:A-C");

    const dispatched = await jsonRequest(
      server.baseUrl,
      `/companies/c5f/frontiers/${encodeURIComponent(frontierId)}/dispatch`,
      {
        method: "POST",
        apiKey: "test-bootstrap-key",
        body: {
          channelId,
          automatic: true,
        },
      }
    );
    assert.equal(dispatched.status, 200);
    const dispatchedBody = dispatched.body as {
      frontier: { frontierId: string };
      shard: { status: string; lastTaskId?: string };
      task: { taskId: string; status: string; request: { channelId?: string; metadata?: { source?: string; frontierAutomaticDispatch?: boolean } } };
    };
    assert.equal(dispatchedBody.frontier.frontierId, frontierId);
    assert.equal(dispatchedBody.shard.status, "completed");
    assert.equal(dispatchedBody.task.request.channelId, channelId);
    assert.equal(dispatchedBody.task.request.metadata?.source, "frontier_dispatch");
    assert.equal(dispatchedBody.task.request.metadata?.frontierAutomaticDispatch, true);
    assert.equal(dispatchedBody.shard.lastTaskId, dispatchedBody.task.taskId);

    const detail = await jsonRequest(server.baseUrl, `/companies/c5f/frontiers/${encodeURIComponent(frontierId)}`, {
      apiKey: "test-bootstrap-key",
    });
    assert.equal(detail.status, 200);
    const detailBody = detail.body as {
      nextShard: unknown;
      shards: Array<{ status: string }>;
      analytics: { readyToMergeShards: number };
    };
    assert.equal(detailBody.nextShard, null);
    assert.equal(detailBody.shards[0]?.status, "completed");
    assert.equal(detailBody.analytics.readyToMergeShards, 1);
  } finally {
    await server.stop();
  }
});

test("server can merge a completed frontier shard into coverage state", async () => {
  const server = await startServer();
  try {
    await jsonRequest(server.baseUrl, "/companies/c5fm/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "en",
        password: "founder-secret",
      },
    });
    await jsonRequest(server.baseUrl, "/companies/c5fm/engines", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        installerFlavor: "codex",
        kind: "codex",
        authMode: "account_login",
        status: "connected",
      },
    });

    const project = await jsonRequest(server.baseUrl, "/companies/c5fm/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5fm",
        label: "Crawler",
        rootPath: "/srv/crawler",
        source: "server_existing",
        gitInitialized: true,
      },
    });
    const projectId = String((project.body as { projectId: string }).projectId);

    const activated = await jsonRequest(server.baseUrl, `/companies/c5fm/projects/${projectId}/activate`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5fm",
      },
    });
    const channelId = String((activated.body as { channel: { channelId: string } }).channel.channelId);

    const frontier = await jsonRequest(server.baseUrl, "/companies/c5fm/frontiers", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5fm",
        kind: "crawl",
        title: "VN chamber crawl",
        objective: "Split the chamber directory into bounded alphabet shards.",
        shardStrategy: "alphabet_range",
      },
    });
    const frontierId = String((frontier.body as { frontierId: string }).frontierId);

    await jsonRequest(server.baseUrl, `/companies/c5fm/frontiers/${encodeURIComponent(frontierId)}/shards/plan`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        shards: [
          {
            label: "A-C",
            objective: "Inspect the A-C chamber range only.",
            coverageKey: "alphabet:A-C",
          },
        ],
      },
    });

    const dispatched = await jsonRequest(server.baseUrl, `/companies/c5fm/frontiers/${encodeURIComponent(frontierId)}/dispatch`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        channelId,
      },
    });
    const shardId = String((dispatched.body as { shard: { shardId: string } }).shard.shardId);

    const validated = await jsonRequest(server.baseUrl, `/companies/c5fm/frontiers/${encodeURIComponent(frontierId)}/validate`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        shardId,
      },
    });
    assert.equal(validated.status, 200);
    const validatedBody = validated.body as {
      validationStatus: string;
      shard: { validationStatus?: string };
      analytics: { heuristicFallbackShards: number };
    };
    assert.equal(validatedBody.validationStatus, "heuristic_fallback");
    assert.equal(validatedBody.shard.validationStatus, "heuristic_fallback");
    assert.equal(validatedBody.analytics.heuristicFallbackShards, 1);

    const merged = await jsonRequest(server.baseUrl, `/companies/c5fm/frontiers/${encodeURIComponent(frontierId)}/merge`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        shardId,
      },
    });
    assert.equal(merged.status, 200);
    const mergedBody = merged.body as {
      shard: { status: string; mergeMode?: string; mergeIssues?: string[] };
      coverage: { coverageHints: string[]; heuristicMergeCount: number; structuredMergeCount: number } | null;
      analytics: { heuristicMergeShards: number; structuredMergeShards: number; readyToMergeShards: number };
    };
    assert.equal(mergedBody.shard.status, "merged");
    assert.equal(mergedBody.shard.mergeMode, "heuristic");
    assert.equal(mergedBody.shard.mergeIssues?.some((entry) => /heuristic coverage fallback/i.test(entry)), true);
    assert.equal(mergedBody.coverage?.coverageHints.includes("alphabet:A-C"), true);
    assert.equal(mergedBody.coverage?.heuristicMergeCount, 1);
    assert.equal(mergedBody.coverage?.structuredMergeCount, 0);
    assert.equal(mergedBody.analytics.heuristicMergeShards, 1);
    assert.equal(mergedBody.analytics.structuredMergeShards, 0);
    assert.equal(mergedBody.analytics.readyToMergeShards, 0);
  } finally {
    await server.stop();
  }
});

test("server requires founder triage before continuing past heuristic frontier merges", async () => {
  const server = await startServer();
  try {
    await jsonRequest(server.baseUrl, "/companies/c5ft/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "en",
        password: "founder-secret",
      },
    });
    await jsonRequest(server.baseUrl, "/companies/c5ft/engines", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        installerFlavor: "codex",
        kind: "codex",
        authMode: "account_login",
        status: "connected",
      },
    });
    const project = await jsonRequest(server.baseUrl, "/companies/c5ft/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5ft",
        label: "Crawler",
        rootPath: "/srv/crawler-triage",
        source: "server_existing",
        gitInitialized: true,
      },
    });
    const projectId = String((project.body as { projectId: string }).projectId);

    const activated = await jsonRequest(server.baseUrl, `/companies/c5ft/projects/${projectId}/activate`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5ft",
      },
    });
    const channelId = String((activated.body as { channel: { channelId: string } }).channel.channelId);

    const frontier = await jsonRequest(server.baseUrl, "/companies/c5ft/frontiers", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5ft",
        kind: "crawl",
        title: "Triage frontier",
        objective: "Require founder triage before continuing past heuristic merges.",
        shardStrategy: "alphabet_range",
      },
    });
    const frontierId = String((frontier.body as { frontierId: string }).frontierId);

    await jsonRequest(server.baseUrl, `/companies/c5ft/frontiers/${encodeURIComponent(frontierId)}/shards/plan`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        shards: [
          {
            label: "A-C",
            objective: "Inspect the A-C chamber range only.",
            coverageKey: "alphabet:A-C",
          },
          {
            label: "D-F",
            objective: "Inspect the D-F chamber range only.",
            coverageKey: "alphabet:D-F",
          },
        ],
      },
    });

    const firstDispatch = await jsonRequest(server.baseUrl, `/companies/c5ft/frontiers/${encodeURIComponent(frontierId)}/dispatch`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        channelId,
      },
    });
    const firstShardId = String((firstDispatch.body as { shard: { shardId: string } }).shard.shardId);

    const merged = await jsonRequest(server.baseUrl, `/companies/c5ft/frontiers/${encodeURIComponent(frontierId)}/merge`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        shardId: firstShardId,
      },
    });
    assert.equal(merged.status, 200);
    const mergedBody = merged.body as {
      analytics: { reviewRequiredShards: number };
      shard: { validationStatus?: string };
    };
    assert.equal(mergedBody.shard.validationStatus, "heuristic_fallback");
    assert.equal(mergedBody.analytics.reviewRequiredShards, 1);

    const blockedDispatch = await jsonRequest(
      server.baseUrl,
      `/companies/c5ft/frontiers/${encodeURIComponent(frontierId)}/dispatch`,
      {
        method: "POST",
        apiKey: "test-bootstrap-key",
        body: {
          channelId,
        },
      }
    );
    assert.equal(blockedDispatch.status, 400);
    assert.match(String((blockedDispatch.body as { error?: string }).error || ""), /founder review/i);

    const manualFollowUp = await jsonRequest(
      server.baseUrl,
      `/companies/c5ft/frontiers/${encodeURIComponent(frontierId)}/triage`,
      {
        method: "POST",
        apiKey: "test-bootstrap-key",
        body: {
          shardId: firstShardId,
          reviewDecision: "manual_follow_up",
          reviewNote: "Need a founder check on the heuristic contact dedupe before more shard work continues.",
        },
      }
    );
    assert.equal(manualFollowUp.status, 200);
    const manualBody = manualFollowUp.body as {
      shard: { reviewDecision?: string; reviewNote?: string };
      analytics: { reviewRequiredShards: number; manualFollowUpShards: number };
    };
    assert.equal(manualBody.shard.reviewDecision, "manual_follow_up");
    assert.equal(
      manualBody.shard.reviewNote,
      "Need a founder check on the heuristic contact dedupe before more shard work continues."
    );
    assert.equal(manualBody.analytics.reviewRequiredShards, 1);
    assert.equal(manualBody.analytics.manualFollowUpShards, 1);

    const guidance = await jsonRequest(
      server.baseUrl,
      `/companies/c5ft/chat/guidance?workspaceId=w5ft&channelId=${encodeURIComponent(channelId)}`,
      {
        apiKey: "test-bootstrap-key",
      }
    );
    assert.equal(guidance.status, 200);
    const guidanceBody = guidance.body as {
      nextActions: Array<{
        kind: string;
        frontierReviewNote?: string;
        frontierShardLabel?: string;
        detail?: string;
      }>;
    };
    const reviewAction = guidanceBody.nextActions.find((entry) => entry.kind === "review_frontier");
    assert.equal(reviewAction?.frontierShardLabel, "A-C");
    assert.equal(
      reviewAction?.frontierReviewNote,
      "Need a founder check on the heuristic contact dedupe before more shard work continues."
    );
    assert.match(reviewAction?.detail || "", /Founder note: Need a founder check on the heuristic contact dedupe before more shard work continues\./i);

    const memory = await jsonRequest(server.baseUrl, "/memory/c5ft", {
      apiKey: "test-bootstrap-key",
    });
    assert.equal(memory.status, 200);
    const memoryBody = memory.body as {
      nodes: Array<{ workflowId?: string; relationshipId?: string; taskId?: string; tags: string[]; body: string }>;
    };
    const reviewMemory = memoryBody.nodes.find(
      (entry) =>
        entry.workflowId === frontierId &&
        entry.relationshipId === firstShardId &&
        entry.tags.includes("manual_follow_up")
    );
    assert.equal(typeof reviewMemory?.taskId, "string");
    assert.ok(reviewMemory?.taskId);
    assert.match(reviewMemory?.body || "", /Need a founder check on the heuristic contact dedupe before more shard work continues\./i);

    const stillBlockedDispatch = await jsonRequest(
      server.baseUrl,
      `/companies/c5ft/frontiers/${encodeURIComponent(frontierId)}/dispatch`,
      {
        method: "POST",
        apiKey: "test-bootstrap-key",
        body: {
          channelId,
        },
      }
    );
    assert.equal(stillBlockedDispatch.status, 400);
    assert.match(String((stillBlockedDispatch.body as { error?: string }).error || ""), /founder review/i);

    const triaged = await jsonRequest(
      server.baseUrl,
      `/companies/c5ft/frontiers/${encodeURIComponent(frontierId)}/triage`,
      {
        method: "POST",
        apiKey: "test-bootstrap-key",
        body: {
          shardId: firstShardId,
          reviewDecision: "safe_to_continue",
          reviewNote: "Founder reviewed the heuristic merge and approved bounded continuation.",
        },
      }
    );
    assert.equal(triaged.status, 200);
    const triagedBody = triaged.body as {
      shard: { reviewDecision?: string; reviewNote?: string };
      analytics: { reviewRequiredShards: number; safeToContinueShards: number };
    };
    assert.equal(triagedBody.shard.reviewDecision, "safe_to_continue");
    assert.equal(triagedBody.shard.reviewNote, "Founder reviewed the heuristic merge and approved bounded continuation.");
    assert.equal(triagedBody.analytics.reviewRequiredShards, 0);
    assert.equal(triagedBody.analytics.safeToContinueShards, 1);

    const resumedDispatch = await jsonRequest(
      server.baseUrl,
      `/companies/c5ft/frontiers/${encodeURIComponent(frontierId)}/dispatch`,
      {
        method: "POST",
        apiKey: "test-bootstrap-key",
        body: {
          channelId,
        },
      }
    );
    assert.equal(resumedDispatch.status, 200);
  } finally {
    await server.stop();
  }
});

test("server pages operational history by workspace, cursor, and filters", async () => {
  const server = await startServer();
  try {
    const firstNote = await jsonRequest(server.baseUrl, "/memory/c5mem", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        domain: "workflow",
        workspaceId: "w5mem",
        workflowId: "frontier-mem",
        relationshipId: "shard-mem-1",
        taskId: "task-mem-1",
        title: "Shard review",
        body: "Need manual follow-up before more bounded shard work continues.",
        tags: ["frontier", "manual_follow_up"],
        glyphs: [],
        confidence: 0.95,
      },
    });
    assert.equal(firstNote.status, 201);
    await delay(10);

    const secondNote = await jsonRequest(server.baseUrl, "/memory/c5mem", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        domain: "workflow",
        workspaceId: "w5mem",
        title: "Setup milestone",
        body: "Background setup completed the local runtime checks.",
        tags: ["setup", "completed"],
        glyphs: [],
        confidence: 0.9,
      },
    });
    assert.equal(secondNote.status, 201);
    await delay(10);

    const thirdNote = await jsonRequest(server.baseUrl, "/memory/c5mem", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        domain: "workflow",
        title: "Recovery note",
        body: "Global recovery returned to healthy.",
        tags: ["recovery", "healthy"],
        glyphs: [],
        confidence: 0.88,
      },
    });
    assert.equal(thirdNote.status, 201);
    await delay(10);

    const ignoredOtherWorkspace = await jsonRequest(server.baseUrl, "/memory/c5mem", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        domain: "skill",
        workspaceId: "w5other",
        title: "Other workspace skill",
        body: "This should not appear in the w5mem history view.",
        tags: ["starter_skill"],
        glyphs: [],
        confidence: 0.86,
      },
    });
    assert.equal(ignoredOtherWorkspace.status, 201);

    const firstPage = await jsonRequest(server.baseUrl, "/memory/c5mem?workspaceId=w5mem&limit=2", {
      apiKey: "test-bootstrap-key",
    });
    assert.equal(firstPage.status, 200);
    const firstPageBody = firstPage.body as {
      nodes: Array<{ nodeId: string; title: string }>;
      hasMore: boolean;
      nextCursor?: string;
    };
    assert.deepEqual(
      firstPageBody.nodes.map((entry) => entry.title),
      ["Recovery note", "Setup milestone"]
    );
    assert.equal(firstPageBody.hasMore, true);
    assert.ok(firstPageBody.nextCursor);

    const secondPage = await jsonRequest(
      server.baseUrl,
      `/memory/c5mem?workspaceId=w5mem&limit=2&beforeNodeId=${encodeURIComponent(String(firstPageBody.nextCursor || ""))}`,
      {
        apiKey: "test-bootstrap-key",
      }
    );
    assert.equal(secondPage.status, 200);
    const secondPageBody = secondPage.body as {
      nodes: Array<{ title: string; taskId?: string }>;
      hasMore: boolean;
    };
    assert.deepEqual(
      secondPageBody.nodes.map((entry) => entry.title),
      ["Shard review"]
    );
    assert.equal(secondPageBody.nodes[0]?.taskId, "task-mem-1");
    assert.equal(secondPageBody.hasMore, false);

    const filtered = await jsonRequest(
      server.baseUrl,
      "/memory/c5mem?workspaceId=w5mem&domain=workflow&tag=frontier&tag=manual_follow_up&workflowId=frontier-mem&relationshipId=shard-mem-1&taskId=task-mem-1&query=task-mem-1",
      {
        apiKey: "test-bootstrap-key",
      }
    );
    assert.equal(filtered.status, 200);
    const filteredBody = filtered.body as {
      nodes: Array<{ title: string; workflowId?: string; relationshipId?: string }>;
    };
    assert.deepEqual(
      filteredBody.nodes.map((entry) => entry.title),
      ["Shard review"]
    );
    assert.equal(filteredBody.nodes[0]?.workflowId, "frontier-mem");
    assert.equal(filteredBody.nodes[0]?.relationshipId, "shard-mem-1");
    assert.equal((filtered.body as { totalMatching?: number }).totalMatching, 1);

    const attention = await jsonRequest(
      server.baseUrl,
      "/memory/c5mem?workspaceId=w5mem&statusFacet=attention",
      {
        apiKey: "test-bootstrap-key",
      }
    );
    assert.equal(attention.status, 200);
    const attentionBody = attention.body as {
      nodes: Array<{ title: string }>;
    };
    assert.deepEqual(
      attentionBody.nodes.map((entry) => entry.title),
      ["Shard review"]
    );

    const stable = await jsonRequest(
      server.baseUrl,
      "/memory/c5mem?workspaceId=w5mem&statusFacet=stable",
      {
        apiKey: "test-bootstrap-key",
      }
    );
    assert.equal(stable.status, 200);
    const stableBody = stable.body as {
      nodes: Array<{ title: string }>;
    };
    assert.deepEqual(
      stableBody.nodes.map((entry) => entry.title),
      ["Recovery note", "Setup milestone"]
    );
  } finally {
    await server.stop();
  }
});

test("server can retry or skip frontier shards after a failed dispatch", async () => {
  const server = await startServer({
    CHIPOS_ALLOW_MOCK_PROVIDERS: "0",
    NODE_ENV: "production",
  });
  try {
    const project = await jsonRequest(server.baseUrl, "/companies/c5fr/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5fr",
        label: "Crawler",
        rootPath: "/srv/crawler-retry",
        source: "server_existing",
        gitInitialized: true,
      },
    });
    const projectId = String((project.body as { projectId: string }).projectId);

    const activated = await jsonRequest(server.baseUrl, `/companies/c5fr/projects/${projectId}/activate`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5fr",
      },
    });
    const channelId = String((activated.body as { channel: { channelId: string } }).channel.channelId);

    const createdFrontier = await jsonRequest(server.baseUrl, "/companies/c5fr/frontiers", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5fr",
        kind: "crawl",
        title: "VN chamber crawl",
        objective: "Split the chamber directory into bounded alphabet shards.",
        shardStrategy: "alphabet_range",
      },
    });
    const frontierId = String((createdFrontier.body as { frontierId: string }).frontierId);

    const planned = await jsonRequest(
      server.baseUrl,
      `/companies/c5fr/frontiers/${encodeURIComponent(frontierId)}/shards/plan`,
      {
        method: "POST",
        apiKey: "test-bootstrap-key",
        body: {
          shards: [
            {
              label: "A-C",
              objective: "Inspect the A-C chamber range only.",
              coverageKey: "alphabet:A-C",
            },
          ],
        },
      }
    );
    const shardId = String((planned.body as { shards: Array<{ shardId: string }> }).shards[0]!.shardId);

    const dispatched = await jsonRequest(
      server.baseUrl,
      `/companies/c5fr/frontiers/${encodeURIComponent(frontierId)}/dispatch`,
      {
        method: "POST",
        apiKey: "test-bootstrap-key",
        body: {
          channelId,
        },
      }
    );
    assert.equal(dispatched.status, 200);
    const dispatchedBody = dispatched.body as {
      shard: { status: string };
      task: { status: string };
    };
    assert.equal(dispatchedBody.shard.status, "failed");
    assert.equal(dispatchedBody.task.status, "failed");

    const retried = await jsonRequest(
      server.baseUrl,
      `/companies/c5fr/frontiers/${encodeURIComponent(frontierId)}/retry`,
      {
        method: "POST",
        apiKey: "test-bootstrap-key",
        body: {
          shardId,
        },
      }
    );
    assert.equal(retried.status, 200);
    const retriedBody = retried.body as {
      frontier: { status: string };
      shard: { status: string; retryCount: number };
    };
    assert.equal(retriedBody.frontier.status, "running");
    assert.equal(retriedBody.shard.status, "pending");
    assert.equal(retriedBody.shard.retryCount, 1);

    const skipped = await jsonRequest(
      server.baseUrl,
      `/companies/c5fr/frontiers/${encodeURIComponent(frontierId)}/skip`,
      {
        method: "POST",
        apiKey: "test-bootstrap-key",
        body: {
          shardId,
        },
      }
    );
    assert.equal(skipped.status, 200);
    const skippedBody = skipped.body as {
      frontier: { status: string };
      shard: { status: string };
      analytics: { skippedShards: number };
    };
    assert.equal(skippedBody.frontier.status, "completed");
    assert.equal(skippedBody.shard.status, "skipped");
    assert.equal(skippedBody.analytics.skippedShards, 1);
  } finally {
    await server.stop();
  }
});

test("server can pause and resume bounded frontier work", async () => {
  const server = await startServer();
  try {
    await jsonRequest(server.baseUrl, "/companies/c5fp/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "en",
        password: "founder-secret",
      },
    });
    await jsonRequest(server.baseUrl, "/companies/c5fp/engines", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        installerFlavor: "codex",
        kind: "codex",
        authMode: "account_login",
        status: "connected",
      },
    });
    const project = await jsonRequest(server.baseUrl, "/companies/c5fp/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5fp",
        label: "Crawler",
        rootPath: "/srv/crawler-pause",
        source: "server_existing",
        gitInitialized: true,
      },
    });
    const projectId = String((project.body as { projectId: string }).projectId);

    await jsonRequest(server.baseUrl, `/companies/c5fp/projects/${projectId}/activate`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5fp",
      },
    });

    const frontier = await jsonRequest(server.baseUrl, "/companies/c5fp/frontiers", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5fp",
        kind: "crawl",
        title: "Paused frontier",
        objective: "Pause bounded frontier work and resume it later.",
        shardStrategy: "manual",
      },
    });
    const frontierId = String((frontier.body as { frontierId: string }).frontierId);

    await jsonRequest(server.baseUrl, `/companies/c5fp/frontiers/${encodeURIComponent(frontierId)}/shards/plan`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        shards: [
          {
            label: "Seed batch",
            objective: "Inspect the first bounded shard only.",
          },
        ],
      },
    });

    const paused = await jsonRequest(
      server.baseUrl,
      `/companies/c5fp/frontiers/${encodeURIComponent(frontierId)}/pause`,
      {
        method: "POST",
        apiKey: "test-bootstrap-key",
      }
    );
    assert.equal(paused.status, 200);
    const pausedBody = paused.body as {
      frontier: { status: string };
    };
    assert.equal(pausedBody.frontier.status, "paused");

    const blockedDispatch = await jsonRequest(
      server.baseUrl,
      `/companies/c5fp/frontiers/${encodeURIComponent(frontierId)}/dispatch`,
      {
        method: "POST",
        apiKey: "test-bootstrap-key",
        body: {},
      }
    );
    assert.equal(blockedDispatch.status, 400);
    assert.match(String((blockedDispatch.body as { error?: string }).error || ""), /paused/i);

    const resumed = await jsonRequest(
      server.baseUrl,
      `/companies/c5fp/frontiers/${encodeURIComponent(frontierId)}/resume`,
      {
        method: "POST",
        apiKey: "test-bootstrap-key",
      }
    );
    assert.equal(resumed.status, 200);
    const resumedBody = resumed.body as {
      frontier: { status: string };
      nextShard: { shardId: string } | null;
    };
    assert.equal(resumedBody.frontier.status, "running");
    assert.equal(Boolean(resumedBody.nextShard?.shardId), true);
  } finally {
    await server.stop();
  }
});

test("server exposes and updates structured background setup progress for a workspace", async () => {
  const server = await startServer();
  try {
    const owner = await jsonRequest(server.baseUrl, "/companies/c5s/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "en",
        password: "founder-secret",
      },
    });
    assert.equal(owner.status, 200);

    const setup = await jsonRequest(server.baseUrl, "/companies/c5s/setup?workspaceId=w5s", {
      apiKey: "test-bootstrap-key",
    });
    assert.equal(setup.status, 200);
    const setupBody = setup.body as {
      plan: { percentComplete: number; status: string };
      glyphState: {
        protectedBase: { state: string };
        companyLayer: { state: string };
        movement: { state: string };
      };
      steps: Array<{
        setupStepId: string;
        kind: string;
        status: string;
        readiness?: string;
        readinessReason?: string;
        actionable?: boolean;
        recommendedAction?: { kind: string };
      }>;
    };
    assert.equal(setupBody.plan.status, "running");
    assert.equal(setupBody.glyphState.protectedBase.state, "active");
    assert.equal(setupBody.glyphState.companyLayer.state, "expanding");
    assert.equal(setupBody.glyphState.movement.state, "running");
    assert.equal(
      setupBody.steps.some(
        (step) =>
          step.kind === "confirm_primary_engine_health" &&
          step.readiness === "blocked" &&
          /connect the primary engine first/i.test(step.readinessReason || "") &&
          step.recommendedAction?.kind === "connect_engine"
      ),
      true
    );
    const strongModelStep = setupBody.steps.find((step) => step.kind === "install_local_strong_model");
    assert.ok(strongModelStep);

    const updated = await jsonRequest(
      server.baseUrl,
      `/companies/c5s/setup/steps/${encodeURIComponent(String(strongModelStep.setupStepId))}`,
      {
        method: "PUT",
        apiKey: "test-bootstrap-key",
        body: {
          workspaceId: "w5s",
          status: "completed",
        },
      }
    );
    assert.equal(updated.status, 200);
    const updatedBody = updated.body as {
      plan: { percentComplete: number };
      steps: Array<{ setupStepId: string; status: string }>;
    };
    assert.equal(
      updatedBody.steps.some((step) => step.setupStepId === String(strongModelStep.setupStepId) && step.status === "completed"),
      true
    );
    assert.equal(updatedBody.plan.percentComplete > setupBody.plan.percentComplete, true);

    const failed = await jsonRequest(
      server.baseUrl,
      `/companies/c5s/setup/steps/${encodeURIComponent(String(strongModelStep.setupStepId))}`,
      {
        method: "PUT",
        apiKey: "test-bootstrap-key",
        body: {
          workspaceId: "w5s",
          status: "failed",
          errorSummary: "Runtime mirror timed out",
        },
      }
    );
    assert.equal(failed.status, 200);
    const failedBody = failed.body as {
      plan: { status: string; lastErrorSummary?: string };
    };
    assert.equal(failedBody.plan.status, "failed");
    assert.equal(failedBody.plan.lastErrorSummary, "Runtime mirror timed out");

    const resumed = await jsonRequest(server.baseUrl, "/companies/c5s/setup/resume", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5s",
      },
    });
    assert.equal(resumed.status, 200);
    const resumedBody = resumed.body as {
      plan: { status: string; lastErrorSummary?: string };
      steps: Array<{ setupStepId: string; status: string; retryCount: number }>;
    };
    assert.equal(resumedBody.plan.status, "running");
    assert.equal(resumedBody.plan.lastErrorSummary, undefined);
    assert.equal(
      resumedBody.steps.some(
        (step) => step.setupStepId === String(strongModelStep.setupStepId) && step.status === "pending" && step.retryCount === 1
      ),
      true
    );
  } finally {
    await server.stop();
  }
});

test("server surfaces failed primary-engine health directly in setup progress", async () => {
  const server = await startServer();
  try {
    const owner = await jsonRequest(server.baseUrl, "/companies/c5sengine/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "en",
        password: "founder-secret",
      },
    });
    assert.equal(owner.status, 200);

    const engine = await jsonRequest(server.baseUrl, "/companies/c5sengine/engines", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        installerFlavor: "codex",
        kind: "codex",
        authMode: "account_login",
        status: "disconnected",
        failureReason: "Incorrect API key provided.",
      },
    });
    assert.equal(engine.status, 200);

    const createdProject = await jsonRequest(server.baseUrl, "/companies/c5sengine/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5sengine",
        label: "Company app",
        rootPath: "/srv/company-app-engine",
        source: "server_existing",
        gitInitialized: true,
      },
    });
    assert.equal(createdProject.status, 201);
    const projectId = String((createdProject.body as { projectId: string }).projectId);

    const activated = await jsonRequest(
      server.baseUrl,
      `/companies/c5sengine/projects/${encodeURIComponent(projectId)}/activate`,
      {
        method: "POST",
        apiKey: "test-bootstrap-key",
        body: {
          workspaceId: "w5sengine",
        },
      }
    );
    assert.equal(activated.status, 200);

    const setup = await jsonRequest(server.baseUrl, "/companies/c5sengine/setup?workspaceId=w5sengine", {
      apiKey: "test-bootstrap-key",
    });
    assert.equal(setup.status, 200);
    const setupBody = setup.body as {
      plan: { status: string };
      installReadiness: {
        missing: string[];
        primaryEngine: {
          verificationStatus: string;
          detail: string;
        };
        transition: {
          targetStatus: string;
          nextAction?: { kind: string };
        };
        milestones: {
          engineConnected: { state: string };
          localRuntimeComplete: { state: string };
        };
      };
      steps: Array<{
        kind: string;
        status: string;
        readiness: string;
        errorSummary?: string;
        lastTaskSummary?: string;
        recommendedAction?: { kind: string };
        artifacts?: {
          primaryEngineProbe?: {
            verificationStatus: string;
            detail: string;
            nextAction?: { kind: string };
          };
        };
      }>;
    };
    const primaryEngineStep = setupBody.steps.find((step) => step.kind === "confirm_primary_engine_health");
    assert.equal(primaryEngineStep?.status, "failed");
    assert.equal(primaryEngineStep?.readiness, "blocked");
    assert.equal(primaryEngineStep?.errorSummary, "Incorrect API key provided.");
    assert.equal(primaryEngineStep?.lastTaskSummary, "Incorrect API key provided.");
    assert.equal(primaryEngineStep?.recommendedAction?.kind, "connect_engine");
    assert.equal(primaryEngineStep?.artifacts?.primaryEngineProbe?.verificationStatus, "reconnect_required");
    assert.equal(primaryEngineStep?.artifacts?.primaryEngineProbe?.detail, "Incorrect API key provided.");
    assert.equal(primaryEngineStep?.artifacts?.primaryEngineProbe?.nextAction?.kind, "connect_engine");
    assert.equal(setupBody.installReadiness.missing.some((entry) => /primary engine/i.test(entry)), true);
    assert.equal(setupBody.installReadiness.primaryEngine.verificationStatus, "reconnect_required");
    assert.equal(setupBody.installReadiness.primaryEngine.detail, "Incorrect API key provided.");
    assert.equal(setupBody.installReadiness.transition.targetStatus, "fully_ready");
    assert.equal(setupBody.installReadiness.transition.nextAction?.kind, "connect_engine");
    assert.equal(setupBody.installReadiness.milestones.engineConnected.state, "blocked");
    assert.equal(setupBody.installReadiness.milestones.localRuntimeComplete.state, "blocked");
    assert.equal(setupBody.plan.status, "failed");
  } finally {
    await server.stop();
  }
});

test("server can safely verify the local strong-model path through built-in bring-up logic", async () => {
  const gitOnlyPath = createGitOnlyPath();
  const server = await startServer({
    CHIPOS_LOCAL_PROVIDER_READY: "1",
    CHIPOS_LOCAL_VENDOR: "ollama",
    CHIPOS_LOCAL_SMALL_MODEL: "qwen3:8b",
    CHIPOS_LOCAL_STRONG_MODEL: "qwen3:30b",
    PATH: gitOnlyPath,
  });
  try {
    const owner = await jsonRequest(server.baseUrl, "/companies/c5sx/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "en",
        password: "founder-secret",
      },
    });
    assert.equal(owner.status, 200);

    const engine = await jsonRequest(server.baseUrl, "/companies/c5sx/engines", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        installerFlavor: "codex",
        kind: "codex",
        authMode: "account_login",
        status: "connected",
      },
    });
    assert.equal(engine.status, 200);
    const localFastEngine = await jsonRequest(server.baseUrl, "/companies/c5sx/engines", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        installerFlavor: "codex",
        kind: "local_small",
        authMode: "account_login",
        status: "connected",
        accountLabel: "Local fast runtime",
      },
    });
    assert.equal(localFastEngine.status, 200);

    const createdProject = await jsonRequest(server.baseUrl, "/companies/c5sx/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5sx",
        label: "Company app",
        rootPath: "/srv/company-app",
        source: "server_existing",
        gitInitialized: true,
      },
    });
    assert.equal(createdProject.status, 201);
    const projectId = String((createdProject.body as { projectId: string }).projectId);

    const activated = await jsonRequest(
      server.baseUrl,
      `/companies/c5sx/projects/${encodeURIComponent(projectId)}/activate`,
      {
        method: "POST",
        apiKey: "test-bootstrap-key",
        body: {
          workspaceId: "w5sx",
        },
      }
    );
    assert.equal(activated.status, 200);
    const channelId = String((activated.body as { channel: { channelId: string } }).channel.channelId);

    const setup = await advanceSetupToStep(server.baseUrl, {
      companyId: "c5sx",
      workspaceId: "w5sx",
      channelId,
      targetKind: "install_local_strong_model",
    });
    assert.equal(setup.status, 200);
    const setupBody = setup.body as {
      nextExecution: { kind: string } | null;
    };
    assert.equal(setupBody.nextExecution?.kind, "install_local_strong_model");

    const dispatched = await jsonRequest(server.baseUrl, "/companies/c5sx/setup/dispatch", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5sx",
        channelId,
        automatic: true,
      },
    });
    assert.equal(dispatched.status, 200);
    const dispatchedBody = dispatched.body as {
      execution: { kind: string; executionMode: string; requestedAppId: string; setupStepId: string };
      task: null;
      snapshot: {
        steps: Array<{
          setupStepId: string;
          status: string;
          lastTaskId?: string;
          lastTaskStatus?: string;
          lastTaskSummary?: string;
          artifacts?: {
            localModelProbe?: {
              runtimeReachable: boolean;
              installed: boolean;
              configuredModel?: string;
            };
          };
        }>;
      };
    };
    assert.equal(dispatchedBody.execution.kind, "install_local_strong_model");
    assert.equal(dispatchedBody.execution.executionMode, "builtin");
    assert.equal(dispatchedBody.execution.requestedAppId, "code");
    assert.equal(dispatchedBody.task, null);
    assert.equal(
      dispatchedBody.snapshot.steps.some(
        (step) =>
          step.setupStepId === dispatchedBody.execution.setupStepId &&
          step.status === "pending" &&
          step.lastTaskId === undefined &&
          step.lastTaskStatus === undefined &&
          /runtime is not reachable/i.test(String(step.lastTaskSummary || "")) &&
          step.artifacts?.localModelProbe?.runtimeReachable === false &&
          step.artifacts?.localModelProbe?.installed === false &&
          step.artifacts?.localModelProbe?.configuredModel === "qwen3:30b"
      ),
      true
    );
  } finally {
    await server.stop();
    rmSync(gitOnlyPath, {
      recursive: true,
      force: true,
    });
  }
});

test("server can dispatch a built-in setup step without creating a task", async () => {
  const server = await startServer({
    CHIPOS_LOCAL_PROVIDER_READY: "1",
    CHIPOS_LOCAL_VENDOR: "ollama",
    CHIPOS_LOCAL_SMALL_MODEL: "qwen3:8b",
    CHIPOS_LOCAL_STRONG_MODEL: "qwen3:30b",
  });
  try {
    const owner = await jsonRequest(server.baseUrl, "/companies/c5sbuiltin/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "en",
        password: "founder-secret",
      },
    });
    assert.equal(owner.status, 200);

    const engine = await jsonRequest(server.baseUrl, "/companies/c5sbuiltin/engines", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        installerFlavor: "codex",
        kind: "codex",
        authMode: "account_login",
        status: "connected",
      },
    });
    assert.equal(engine.status, 200);
    const localFastEngine = await jsonRequest(server.baseUrl, "/companies/c5sbuiltin/engines", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        installerFlavor: "codex",
        kind: "local_small",
        authMode: "account_login",
        status: "connected",
        accountLabel: "Local fast runtime",
      },
    });
    assert.equal(localFastEngine.status, 200);
    const localStrongEngine = await jsonRequest(server.baseUrl, "/companies/c5sbuiltin/engines", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        installerFlavor: "codex",
        kind: "local_strong",
        authMode: "account_login",
        status: "connected",
        accountLabel: "Local strong runtime",
      },
    });
    assert.equal(localStrongEngine.status, 200);

    const createdProject = await jsonRequest(server.baseUrl, "/companies/c5sbuiltin/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5sbuiltin",
        label: "Company app",
        rootPath: "/srv/company-app",
        source: "server_existing",
        gitInitialized: true,
      },
    });
    assert.equal(createdProject.status, 201);
    const projectId = String((createdProject.body as { projectId: string }).projectId);

    const activated = await jsonRequest(
      server.baseUrl,
      `/companies/c5sbuiltin/projects/${encodeURIComponent(projectId)}/activate`,
      {
        method: "POST",
        apiKey: "test-bootstrap-key",
        body: {
          workspaceId: "w5sbuiltin",
        },
      }
    );
    assert.equal(activated.status, 200);
    const channelId = String((activated.body as { channel: { channelId: string } }).channel.channelId);

    const setup = await jsonRequest(server.baseUrl, "/companies/c5sbuiltin/setup?workspaceId=w5sbuiltin", {
      apiKey: "test-bootstrap-key",
    });
    assert.equal(setup.status, 200);
    const setupBody = setup.body as {
      nextExecution: { kind: string; executionMode: string } | null;
    };
    assert.equal(setupBody.nextExecution?.kind, "scan_safe_project_roots");
    assert.equal(setupBody.nextExecution?.executionMode, "builtin");

    const dispatched = await jsonRequest(server.baseUrl, "/companies/c5sbuiltin/setup/dispatch", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5sbuiltin",
        channelId,
        automatic: true,
      },
    });
    assert.equal(dispatched.status, 200);
    const dispatchedBody = dispatched.body as {
      execution: { kind: string; executionMode: string; setupStepId: string };
      task: null;
      snapshot: {
        nextExecution: { kind: string } | null;
        steps: Array<{
          setupStepId: string;
          status: string;
          lastTaskId?: string;
          lastTaskStatus?: string;
          lastTaskSummary?: string;
          artifacts?: {
            discoveredProjects?: Array<{ rootPath: string }>;
          };
        }>;
      };
    };
    assert.equal(dispatchedBody.execution.kind, "scan_safe_project_roots");
    assert.equal(dispatchedBody.execution.executionMode, "builtin");
    assert.equal(dispatchedBody.task, null);
    assert.equal(
      dispatchedBody.snapshot.steps.some(
        (step) =>
          step.setupStepId === dispatchedBody.execution.setupStepId &&
          step.status === "completed" &&
          step.lastTaskId === undefined &&
          step.lastTaskStatus === undefined &&
          /Scanned the safe project roots/.test(String(step.lastTaskSummary || "")) &&
          Array.isArray(step.artifacts?.discoveredProjects)
      ),
      true
    );
    assert.equal(dispatchedBody.snapshot.nextExecution?.kind, "prepare_starter_skills");
  } finally {
    await server.stop();
  }
});

test("server setup runner automatically dispatches the next safe setup step", async () => {
  const fakeOllamaPath = createFakeOllamaPath(["qwen3:8b", "qwen3:30b"]);
  const server = await startServer({
    CHIPOS_SETUP_RUNNER_INTERVAL_MS: "100",
    CHIPOS_SETUP_RUNNER_LIMIT: "1",
    CHIPOS_LOCAL_VENDOR: "ollama",
    CHIPOS_LOCAL_SMALL_MODEL: "qwen3:8b",
    CHIPOS_LOCAL_STRONG_MODEL: "qwen3:30b",
    PATH: `${fakeOllamaPath}:${process.env.PATH || ""}`,
  });
  try {
    const owner = await jsonRequest(server.baseUrl, "/companies/c5sauto/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "en",
        password: "founder-secret",
      },
    });
    assert.equal(owner.status, 200);

    const engine = await jsonRequest(server.baseUrl, "/companies/c5sauto/engines", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        installerFlavor: "codex",
        kind: "codex",
        authMode: "account_login",
        status: "connected",
      },
    });
    assert.equal(engine.status, 200);
    const localFastEngine = await jsonRequest(server.baseUrl, "/companies/c5sauto/engines", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        installerFlavor: "codex",
        kind: "local_small",
        authMode: "account_login",
        status: "connected",
        accountLabel: "Local fast runtime",
      },
    });
    assert.equal(localFastEngine.status, 200);

    const createdProject = await jsonRequest(server.baseUrl, "/companies/c5sauto/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5sauto",
        label: "Company app",
        rootPath: "/srv/company-app",
        source: "server_existing",
        gitInitialized: true,
      },
    });
    assert.equal(createdProject.status, 201);
    const projectId = String((createdProject.body as { projectId: string }).projectId);

    const activated = await jsonRequest(
      server.baseUrl,
      `/companies/c5sauto/projects/${encodeURIComponent(projectId)}/activate`,
      {
        method: "POST",
        apiKey: "test-bootstrap-key",
        body: {
          workspaceId: "w5sauto",
        },
      }
    );
    assert.equal(activated.status, 200);

    const exported = await jsonRequest(server.baseUrl, "/companies/c5sauto/export", {
      apiKey: "test-bootstrap-key",
    });
    assert.equal(exported.status, 200);
    const exportedBody = exported.body as {
      setupPlans: Array<{ workspaceId: string; phase: string }>;
      setupSteps: Array<{ workspaceId: string }>;
    };
    assert.equal(
      exportedBody.setupPlans.some(
        (plan) => plan.workspaceId === "w5sauto" && plan.phase === "background_expansion"
      ),
      true
    );
    assert.equal(exportedBody.setupSteps.some((step) => step.workspaceId === "w5sauto"), true);

    await waitForCondition(async () => {
      const current = await jsonRequest(server.baseUrl, "/companies/c5sauto/setup?workspaceId=w5sauto", {
        apiKey: "test-bootstrap-key",
      });
      if (current.status !== 200) return false;
      const body = current.body as {
        steps: Array<{
          kind: string;
          status: string;
          lastTaskId?: string;
          lastTaskStatus?: string;
          lastTaskSummary?: string;
          artifacts?: {
            discoveredProjects?: Array<{ rootPath: string }>;
          };
        }>;
      };
      return body.steps.some(
        (step) =>
          step.kind === "scan_safe_project_roots" &&
          step.status === "completed" &&
          step.lastTaskId === undefined &&
          step.lastTaskStatus === undefined &&
          /Scanned the safe project roots/i.test(String(step.lastTaskSummary || "")) &&
          Array.isArray(step.artifacts?.discoveredProjects)
      );
    });

    const settledSetup = await jsonRequest(server.baseUrl, "/companies/c5sauto/setup?workspaceId=w5sauto", {
      apiKey: "test-bootstrap-key",
    });
    assert.equal(settledSetup.status, 200);
    const settledBody = settledSetup.body as {
      steps: Array<{
        kind: string;
        lastTaskId?: string;
        lastTaskStatus?: string;
        lastTaskSummary?: string;
        artifacts?: {
          discoveredProjects?: Array<{ rootPath: string }>;
        };
      }>;
    };
    const completedStep = settledBody.steps.find((step) => step.kind === "scan_safe_project_roots");
    assert.equal(completedStep?.lastTaskId, undefined);
    assert.equal(completedStep?.lastTaskStatus, undefined);
    assert.match(String(completedStep?.lastTaskSummary || ""), /Scanned the safe project roots/i);
    assert.equal(Array.isArray(completedStep?.artifacts?.discoveredProjects), true);
  } finally {
    await server.stop();
    rmSync(fakeOllamaPath, {
      recursive: true,
      force: true,
    });
  }
});

test("server setup runner automatically retries transient setup failures within budget", async () => {
  const gitOnlyPath = createGitOnlyPath();
  const dataDir = path.join(
    os.tmpdir(),
    `chipos-server-test-retry-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  let server = await startServer({
    CHIPOS_DATA_DIR: dataDir,
    CHIPOS_SETUP_RUNNER_INTERVAL_MS: "0",
    CHIPOS_SETUP_RUNNER_LIMIT: "1",
    CHIPOS_SETUP_AUTO_RETRY_LIMIT: "2",
    CHIPOS_LOCAL_VENDOR: "ollama",
    CHIPOS_LOCAL_SMALL_MODEL: "qwen3:8b",
    CHIPOS_LOCAL_STRONG_MODEL: "qwen3:30b",
    PATH: gitOnlyPath,
  });
  try {
    const owner = await jsonRequest(server.baseUrl, "/companies/c5sretry/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "en",
        password: "founder-secret",
      },
    });
    assert.equal(owner.status, 200);

    const engine = await jsonRequest(server.baseUrl, "/companies/c5sretry/engines", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        installerFlavor: "codex",
        kind: "codex",
        authMode: "account_login",
        status: "connected",
      },
    });
    assert.equal(engine.status, 200);
    const createdProject = await jsonRequest(server.baseUrl, "/companies/c5sretry/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5sretry",
        label: "Company app",
        rootPath: "/srv/company-app",
        source: "server_existing",
        gitInitialized: true,
      },
    });
    assert.equal(createdProject.status, 201);
    const projectId = String((createdProject.body as { projectId: string }).projectId);

    const activated = await jsonRequest(
      server.baseUrl,
      `/companies/c5sretry/projects/${encodeURIComponent(projectId)}/activate`,
      {
        method: "POST",
        apiKey: "test-bootstrap-key",
        body: {
          workspaceId: "w5sretry",
        },
      }
    );
    assert.equal(activated.status, 200);
    const channelId = String((activated.body as { channel: { channelId: string } }).channel.channelId);

    const setup = await advanceSetupToStep(server.baseUrl, {
      companyId: "c5sretry",
      workspaceId: "w5sretry",
      channelId,
      targetKind: "install_local_runtime",
    });
    assert.equal(setup.status, 200);
    const setupBody = setup.body as {
      steps: Array<{ setupStepId: string; kind: string }>;
    };
    const runtimeStep = setupBody.steps.find((step) => step.kind === "install_local_runtime");
    assert.ok(runtimeStep);

    const failed = await jsonRequest(
      server.baseUrl,
      `/companies/c5sretry/setup/steps/${encodeURIComponent(String(runtimeStep.setupStepId))}`,
      {
        method: "PUT",
        apiKey: "test-bootstrap-key",
        body: {
          workspaceId: "w5sretry",
          status: "failed",
          errorSummary: "Runtime mirror timed out while checking the local runtime.",
        },
      }
    );
    assert.equal(failed.status, 200);
    const failedBody = failed.body as {
      plan: { status: string };
      steps: Array<{
        setupStepId: string;
        autoRetryEligible?: boolean;
        autoRetryRemaining?: number;
        needsFounderAttention?: boolean;
      }>;
    };
    const failedStep = failedBody.steps.find((step) => step.setupStepId === String(runtimeStep.setupStepId));
    assert.equal(failedBody.plan.status, "failed");
    assert.equal(failedStep?.autoRetryEligible, true);
    assert.equal(failedStep?.autoRetryRemaining, 2);
    assert.equal(failedStep?.needsFounderAttention, false);

    await server.stop();
    server = await startServer({
      CHIPOS_DATA_DIR: dataDir,
      CHIPOS_SETUP_RUNNER_INTERVAL_MS: "1000",
      CHIPOS_SETUP_RUNNER_LIMIT: "1",
      CHIPOS_SETUP_AUTO_RETRY_LIMIT: "2",
      CHIPOS_LOCAL_VENDOR: "ollama",
      CHIPOS_LOCAL_SMALL_MODEL: "qwen3:8b",
      CHIPOS_LOCAL_STRONG_MODEL: "qwen3:30b",
      PATH: gitOnlyPath,
    });

    await waitForCondition(async () => {
      const current = await jsonRequest(server.baseUrl, "/companies/c5sretry/setup?workspaceId=w5sretry", {
        apiKey: "test-bootstrap-key",
      });
      if (current.status !== 200) return false;
      const body = current.body as {
        steps: Array<{
          kind: string;
          status: string;
          retryCount: number;
          lastTaskStatus?: string;
          lastTaskSummary?: string;
          artifacts?: {
            localRuntimeProbe?: {
              runtimeReachable: boolean;
              installedModels: string[];
            };
          };
        }>;
      };
      return body.steps.some(
        (step) =>
          step.kind === "install_local_runtime" &&
          step.status === "pending" &&
          step.retryCount === 1 &&
          step.lastTaskStatus === undefined &&
          /did not auto-install/i.test(String(step.lastTaskSummary || "")) &&
          step.artifacts?.localRuntimeProbe?.runtimeReachable === false
      );
    }, 8_000);
  } finally {
    await server.stop();
    rmSync(dataDir, {
      recursive: true,
      force: true,
    });
    rmSync(gitOnlyPath, {
      recursive: true,
      force: true,
    });
  }
});

test("server skill install runner automatically completes queued official starter skills", async () => {
  const server = await startServer({
    CHIPOS_SKILL_RUNNER_INTERVAL_MS: "150",
    CHIPOS_SKILL_RUNNER_LIMIT: "2",
  });
  try {
    const queued = await jsonRequest(server.baseUrl, "/companies/c5skills/skills/install", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        packageId: "official_customer_intake",
        source: "official",
        status: "installing",
      },
    });
    assert.equal(queued.status, 201);
    const installationId = String((queued.body as { installationId: string }).installationId);

    await waitForCondition(async () => {
      const listed = await jsonRequest(server.baseUrl, "/companies/c5skills/skills", {
        apiKey: "test-bootstrap-key",
      });
      if (listed.status !== 200) return false;
      const body = listed.body as {
        skills: Array<{ installationId: string; status: string }>;
      };
      return body.skills.some((entry) => entry.installationId === installationId && entry.status === "installed");
    }, 5_000);
  } finally {
    await server.stop();
  }
});

test("server rejects local-path OpenClaw imports over the HTTP API", async () => {
  const server = await startServer();
  const tempDir = path.join(os.tmpdir(), `chipos-openclaw-server-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  mkdirSync(tempDir, { recursive: true });
  writeFileSync(
    path.join(tempDir, "SKILL.md"),
    [
      "---",
      "name: Browser Intake",
      "description: Browser workflow for intake forms.",
      "---",
      "",
      "# Browser Intake",
      "",
      "Use browser automation for intake forms.",
      "",
    ].join("\n"),
    "utf8"
  );
  writeFileSync(
    path.join(tempDir, "manifest.yaml"),
    [
      "version: 1.0.0",
      "entrypoint: dist/index.js",
      "required_permissions:",
      "  - browser:use",
    ].join("\n"),
    "utf8"
  );
  try {
    const imported = await jsonRequest(server.baseUrl, "/companies/c5openclaw/skills/import/openclaw", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        reference: tempDir,
      },
    });
    assert.equal(imported.status, 422);
    const body = imported.body as { error?: string };
    assert.match(String(body.error), /reference must use https/i);
  } finally {
    await server.stop();
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test("server can pause setup progress for a workspace", async () => {
  const server = await startServer({
    CHIPOS_LOCAL_VENDOR: "ollama",
    CHIPOS_LOCAL_SMALL_MODEL: "qwen3:8b",
  });
  try {
    const owner = await jsonRequest(server.baseUrl, "/companies/c5sp/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "en",
        password: "founder-secret",
      },
    });
    assert.equal(owner.status, 200);

    const engine = await jsonRequest(server.baseUrl, "/companies/c5sp/engines", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        installerFlavor: "codex",
        kind: "codex",
        authMode: "account_login",
        status: "connected",
      },
    });
    assert.equal(engine.status, 200);

    const paused = await jsonRequest(server.baseUrl, "/companies/c5sp/setup/pause", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w5sp",
      },
    });
    assert.equal(paused.status, 200);
    const pausedBody = paused.body as {
      plan: { status: string };
      nextExecution: { setupStepId: string } | null;
    };
    assert.equal(pausedBody.plan.status, "paused");
    assert.equal(pausedBody.nextExecution?.setupStepId ? true : false, true);
  } finally {
    await server.stop();
  }
});

test("server exposes onboarding state and can activate a project into the General channel", async () => {
  const dataDir = path.join(
    os.tmpdir(),
    `chipos-server-onboarding-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  const discoveryRoot = path.join(dataDir, "discovery");
  const projectRoot = path.join(discoveryRoot, "main-app");
  mkdirSync(projectRoot, { recursive: true });
  writeFileSync(path.join(projectRoot, "package.json"), JSON.stringify({ name: "main-app" }));

  const server = await startServer({
    CHIPOS_DATA_DIR: dataDir,
    CHIPOS_PROJECT_DISCOVERY_ROOTS: discoveryRoot,
    CHIPOS_PROJECT_DISCOVERY_MAX_DEPTH: "2",
  });
  try {
    const owner = await jsonRequest(server.baseUrl, "/companies/c6/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "de",
      },
    });
    assert.equal(owner.status, 200);

    const onboardingBefore = await jsonRequest(server.baseUrl, "/companies/c6/onboarding?workspaceId=w6", {
      apiKey: "test-bootstrap-key",
    });
    assert.equal(onboardingBefore.status, 200);
    const beforeBody = onboardingBefore.body as {
      message: string;
      discoveredProjects: Array<{ rootPath: string }>;
      hasMoreDiscoveredProjects: boolean;
      nextActions: Array<{ kind: string }>;
    };
    assert.match(beforeBody.message, /ChipOS laeuft/i);
    assert.match(beforeBody.message, /bevorzugt lokal/i);
    assert.equal(beforeBody.discoveredProjects.some((entry) => entry.rootPath === projectRoot), true);
    assert.equal(beforeBody.hasMoreDiscoveredProjects, false);
    assert.equal(beforeBody.nextActions.some((entry) => entry.kind === "create_project"), true);

    const project = await jsonRequest(server.baseUrl, "/companies/c6/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w6",
        label: "Main app",
        rootPath: projectRoot,
        source: "server_existing",
        gitInitialized: false,
      },
    });
    assert.equal(project.status, 201);
    const projectId = String((project.body as { projectId: string }).projectId);

    const activated = await jsonRequest(server.baseUrl, `/companies/c6/projects/${projectId}/activate`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w6",
      },
    });
    assert.equal(activated.status, 200);
    const activatedBody = activated.body as {
      channel: { kind: string; boundProjectId: string };
    };
    assert.equal(activatedBody.channel.kind, "general");
    assert.equal(activatedBody.channel.boundProjectId, projectId);

    const onboardingAfter = await jsonRequest(server.baseUrl, "/companies/c6/onboarding?workspaceId=w6", {
      apiKey: "test-bootstrap-key",
    });
    assert.equal(onboardingAfter.status, 200);
    const afterBody = onboardingAfter.body as {
      activeChannel: { boundProjectId: string } | null;
      hasMoreDiscoveredProjects: boolean;
      nextActions: Array<{ kind: string }>;
    };
    assert.equal(afterBody.activeChannel?.boundProjectId, projectId);
    assert.equal(afterBody.hasMoreDiscoveredProjects, false);
    assert.equal(afterBody.nextActions.some((entry) => entry.kind === "continue_chat"), true);
  } finally {
    await server.stop();
    rmSync(dataDir, { recursive: true, force: true });
  }
});

test("server exposes a unified chat bootstrap for the active General channel", async () => {
  const discoveryRoot = path.join(
    os.tmpdir(),
    `chipos-chat-bootstrap-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  const projectRoot = path.join(discoveryRoot, "company-app");
  mkdirSync(projectRoot, { recursive: true });
  writeFileSync(path.join(projectRoot, "package.json"), JSON.stringify({ name: "company-app" }), "utf8");
  const server = await startServer({
    CHIPOS_PROJECT_DISCOVERY_ROOTS: discoveryRoot,
  });
  try {
    const owner = await jsonRequest(server.baseUrl, "/companies/c62/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "vi",
      },
    });
    assert.equal(owner.status, 200);

    const project = await jsonRequest(server.baseUrl, "/companies/c62/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w62",
        label: "Company app",
        rootPath: projectRoot,
        source: "server_existing",
        gitInitialized: true,
      },
    });
    assert.equal(project.status, 201);
    const projectId = String((project.body as { projectId: string }).projectId);

    const activated = await jsonRequest(server.baseUrl, `/companies/c62/projects/${projectId}/activate`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w62",
      },
    });
    assert.equal(activated.status, 200);
    const channelId = String((activated.body as { channel: { channelId: string } }).channel.channelId);

    const engine = await jsonRequest(server.baseUrl, "/companies/c62/engines", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        installerFlavor: "codex",
        kind: "codex",
        authMode: "account_login",
        status: "disconnected",
        failureReason: "expired_login",
      },
    });
    assert.equal(engine.status, 200);
    const localFastEngine = await jsonRequest(server.baseUrl, "/companies/c62/engines", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        installerFlavor: "codex",
        kind: "local_small",
        authMode: "account_login",
        status: "connected",
        accountLabel: "Local fast runtime",
      },
    });
    assert.equal(localFastEngine.status, 200);
    const localStrongEngine = await jsonRequest(server.baseUrl, "/companies/c62/engines", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        installerFlavor: "codex",
        kind: "local_strong",
        authMode: "account_login",
        status: "installing",
        accountLabel: "Local strong runtime",
      },
    });
    assert.equal(localStrongEngine.status, 200);

    const recovery = await jsonRequest(server.baseUrl, "/companies/c62/recovery", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        status: "rollback_available",
        activeRevisionId: "rev_live",
        rollbackRevisionId: "rev_live",
        recoveryPageEnabled: true,
      },
    });
    assert.equal(recovery.status, 200);

    const firstTask = await jsonRequest(server.baseUrl, "/tasks", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        company: { companyId: "c62", name: "CompanyCo", primaryJurisdiction: "US" },
        workspace: { workspaceId: "w62", companyId: "c62", name: "Main" },
        actor: { actorId: "a62", workspaceId: "w62", name: "Owner", role: "owner", isOwner: true },
        channelId,
        input: {
          text: "Summarize the current company app state.",
          dataClassification: "internal",
        },
      },
    });
    assert.equal(firstTask.status, 201);

    const secondTask = await jsonRequest(server.baseUrl, "/tasks", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        company: { companyId: "c62", name: "CompanyCo", primaryJurisdiction: "US" },
        workspace: { workspaceId: "w62", companyId: "c62", name: "Main" },
        actor: { actorId: "a62", workspaceId: "w62", name: "Owner", role: "owner", isOwner: true },
        channelId,
        input: {
          text: "Tell me the next safe improvement for ChipOS.",
          dataClassification: "internal",
        },
      },
    });
    assert.equal(secondTask.status, 201);

    const bootstrap = await jsonRequest(server.baseUrl, "/companies/c62/chat/bootstrap?workspaceId=w62", {
      apiKey: "test-bootstrap-key",
    });
    assert.equal(bootstrap.status, 200);
    const body = bootstrap.body as {
      ready: boolean;
      operatingMode: string;
      installReadiness: {
        status: string;
        fullyReady: boolean;
        primaryEngine: { verificationStatus: string };
        transition: { targetStatus: string; nextAction?: { kind: string } };
        milestones: {
          engineConnected: { state: string };
          localRuntimeComplete: { state: string };
        };
      };
      channel: { boundProjectId: string } | null;
      project: { projectId: string; label: string } | null;
      engines: Array<{ kind: string; status: string }>;
      workerSession: { backend: string } | null;
      messages: Array<{ role: string }>;
      hasOlderMessages: boolean;
      recentTasks: Array<{ taskId: string }>;
      hasOlderTasks: boolean;
    };
    assert.equal(body.ready, true);
    assert.equal(body.operatingMode, "local_fallback");
    assert.equal(body.installReadiness.status, "fallback_usable");
    assert.equal(body.installReadiness.fullyReady, false);
    assert.equal(body.installReadiness.primaryEngine.verificationStatus, "reconnect_required");
    assert.equal(body.installReadiness.transition.targetStatus, "fully_ready");
    assert.equal(body.installReadiness.transition.nextAction?.kind, "connect_engine");
    assert.equal(body.installReadiness.milestones.engineConnected.state, "blocked");
    assert.equal(body.installReadiness.milestones.localRuntimeComplete.state, "blocked");
    assert.equal(body.channel?.boundProjectId, projectId);
    assert.equal(body.project?.projectId, projectId);
    assert.equal(body.engines.some((entry) => entry.kind === "local_small" && entry.status === "connected"), true);
    assert.equal(body.engines.some((entry) => entry.kind === "local_strong" && entry.status === "installing"), true);
    assert.equal(body.workerSession?.backend, "local_model");
    assert.equal(body.messages.length, 4);
    assert.equal(body.hasOlderMessages, false);
    assert.equal(body.messages[0]?.role, "user");
    assert.equal(body.messages[1]?.role, "assistant");
    assert.equal(body.recentTasks.length, 2);
    assert.equal(body.hasOlderTasks, false);
    assert.equal(body.recentTasks[0]?.taskId, String((secondTask.body as { taskId: string }).taskId));

    const guidance = await jsonRequest(server.baseUrl, "/companies/c62/chat/guidance?workspaceId=w62", {
      apiKey: "test-bootstrap-key",
    });
    assert.equal(guidance.status, 200);
    const guidanceBody = guidance.body as {
      setup: { status: string; installReadiness: { status: string } } | null;
      hasMoreDiscoveredProjects: boolean;
      warnings: string[];
      suggestedPrompts: string[];
      nextActions: Array<{ kind: string }>;
    };
    assert.equal(guidanceBody.setup?.status, "failed");
    assert.equal(guidanceBody.setup?.installReadiness.status, "fallback_usable");
    assert.equal(guidanceBody.hasMoreDiscoveredProjects, false);
    assert.equal(guidanceBody.warnings.some((entry) => /local fallback/i.test(entry)), true);
    assert.equal(guidanceBody.suggestedPrompts.some((entry) => /background setup|buoc background/i.test(entry)), true);
    assert.equal(guidanceBody.nextActions.some((entry) => entry.kind === "review_setup"), false);
    assert.equal(guidanceBody.suggestedPrompts.some((entry) => entry.includes("Company app")), true);
    assert.equal(guidanceBody.nextActions.some((entry) => entry.kind === "continue_chat"), true);

    const listedTasks = await jsonRequest(
      server.baseUrl,
      `/companies/c62/tasks?workspaceId=w62&channelId=${encodeURIComponent(channelId)}&projectId=${encodeURIComponent(projectId)}&limit=5`,
      {
        apiKey: "test-bootstrap-key",
      }
    );
    assert.equal(listedTasks.status, 200);
    const listedBody = listedTasks.body as {
      tasks: Array<{ taskId: string }>;
      nextCursor?: string;
      hasMore: boolean;
    };
    assert.equal(listedBody.tasks.length, 2);
    assert.equal(listedBody.tasks[0]?.taskId, String((secondTask.body as { taskId: string }).taskId));
    assert.equal(listedBody.hasMore, false);
  } finally {
    await server.stop();
    rmSync(discoveryRoot, { recursive: true, force: true });
  }
});

test("server can return a session-only bootstrap without channel history", async () => {
  const server = await startServer();
  try {
    const project = await jsonRequest(server.baseUrl, "/companies/c62s/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w62s",
        label: "Company app",
        rootPath: "/srv/company-app",
        source: "server_existing",
        gitInitialized: true,
      },
    });
    assert.equal(project.status, 201);
    const projectId = String((project.body as { projectId: string }).projectId);

    const activated = await jsonRequest(server.baseUrl, `/companies/c62s/projects/${projectId}/activate`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w62s",
      },
    });
    assert.equal(activated.status, 200);
    const channelId = String((activated.body as { channel: { channelId: string } }).channel.channelId);

    const firstTask = await jsonRequest(server.baseUrl, "/tasks", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        company: { companyId: "c62s", name: "CompanyCo", primaryJurisdiction: "US" },
        workspace: { workspaceId: "w62s", companyId: "c62s", name: "Main" },
        actor: { actorId: "a62s", workspaceId: "w62s", name: "Owner", role: "owner", isOwner: true },
        channelId,
        input: {
          text: "Do not include this history in the session-only bootstrap.",
          dataClassification: "internal",
        },
      },
    });
    assert.equal(firstTask.status, 201);

    const bootstrap = await jsonRequest(
      server.baseUrl,
      "/companies/c62s/chat/bootstrap?workspaceId=w62s&includeHistory=0",
      {
        apiKey: "test-bootstrap-key",
      }
    );
    assert.equal(bootstrap.status, 200);
    const body = bootstrap.body as {
      ready: boolean;
      installReadiness: { status: string };
      channel: { channelId: string } | null;
      project: { projectId: string } | null;
      messages: Array<{ role: string }>;
      hasOlderMessages: boolean;
      recentTasks: Array<{ taskId: string }>;
      hasOlderTasks: boolean;
    };
    assert.equal(body.ready, false);
    assert.equal(body.installReadiness.status, "awaiting_owner");
    assert.equal(body.channel?.channelId, channelId);
    assert.equal(body.project?.projectId, projectId);
    assert.equal(body.messages.length, 0);
    assert.equal(body.hasOlderMessages, false);
    assert.equal(body.recentTasks.length, 0);
    assert.equal(body.hasOlderTasks, false);
  } finally {
    await server.stop();
  }
});

test("server keeps bootstrap ready false when the session project is not channel-bound", async () => {
  const server = await startServer();
  try {
    const project = await jsonRequest(server.baseUrl, "/companies/c62u/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w62u",
        label: "Loose app",
        rootPath: "/srv/loose-app",
        source: "server_existing",
        gitInitialized: true,
      },
    });
    assert.equal(project.status, 201);
    const projectId = String((project.body as { projectId: string }).projectId);
    const owner = await jsonRequest(server.baseUrl, "/companies/c62u/owner", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        email: "founder@example.com",
        preferredLanguage: "en",
        password: "founder-secret",
      },
    });
    assert.equal(owner.status, 200);

    const bootstrap = await jsonRequest(server.baseUrl, "/companies/c62u/chat/bootstrap?workspaceId=w62u", {
      apiKey: "test-bootstrap-key",
    });
    assert.equal(bootstrap.status, 200);
    const body = bootstrap.body as {
      ready: boolean;
      installReadiness: { status: string; handoffReady: boolean };
      channel: { channelId: string } | null;
      project: { projectId: string } | null;
    };
    assert.equal(body.channel, null);
    assert.equal(body.project?.projectId, projectId);
    assert.equal(body.installReadiness.status, "bootstrap_incomplete");
    assert.equal(body.installReadiness.handoffReady, false);
    assert.equal(body.ready, false);
  } finally {
    await server.stop();
  }
});

test("server pages channel messages and worker sessions for an active channel", async () => {
  const server = await startServer();
  try {
    const project = await jsonRequest(server.baseUrl, "/companies/c62p/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w62p",
        label: "Company app",
        rootPath: "/srv/company-app",
        source: "server_existing",
        gitInitialized: true,
      },
    });
    assert.equal(project.status, 201);
    const projectId = String((project.body as { projectId: string }).projectId);

    const activated = await jsonRequest(server.baseUrl, `/companies/c62p/projects/${projectId}/activate`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w62p",
      },
    });
    assert.equal(activated.status, 200);
    const channelId = String((activated.body as { channel: { channelId: string } }).channel.channelId);

    const connectEngine = await jsonRequest(server.baseUrl, "/companies/c62p/engines", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        installerFlavor: "codex",
        kind: "codex",
        authMode: "account_login",
        status: "connected",
      },
    });
    assert.equal(connectEngine.status, 200);

    const firstTask = await jsonRequest(server.baseUrl, "/tasks", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        company: { companyId: "c62p", name: "PagedCo", primaryJurisdiction: "US" },
        workspace: { workspaceId: "w62p", companyId: "c62p", name: "Main" },
        actor: { actorId: "a62p", workspaceId: "w62p", name: "Owner", role: "owner", isOwner: true },
        channelId,
        input: {
          text: "First founder update.",
          dataClassification: "internal",
        },
      },
    });
    assert.equal(firstTask.status, 201);

    const disconnectEngine = await jsonRequest(server.baseUrl, "/companies/c62p/engines", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        installerFlavor: "codex",
        kind: "codex",
        authMode: "account_login",
        status: "disconnected",
        failureReason: "expired_login",
      },
    });
    assert.equal(disconnectEngine.status, 200);

    const secondTask = await jsonRequest(server.baseUrl, "/tasks", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        company: { companyId: "c62p", name: "PagedCo", primaryJurisdiction: "US" },
        workspace: { workspaceId: "w62p", companyId: "c62p", name: "Main" },
        actor: { actorId: "a62p", workspaceId: "w62p", name: "Owner", role: "owner", isOwner: true },
        channelId,
        input: {
          text: "Second founder update.",
          dataClassification: "internal",
        },
      },
    });
    assert.equal(secondTask.status, 201);

    const reconnectEngine = await jsonRequest(server.baseUrl, "/companies/c62p/engines", {
      method: "PUT",
      apiKey: "test-bootstrap-key",
      body: {
        installerFlavor: "codex",
        kind: "codex",
        authMode: "account_login",
        status: "connected",
      },
    });
    assert.equal(reconnectEngine.status, 200);

    const thirdTask = await jsonRequest(server.baseUrl, "/tasks", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        company: { companyId: "c62p", name: "PagedCo", primaryJurisdiction: "US" },
        workspace: { workspaceId: "w62p", companyId: "c62p", name: "Main" },
        actor: { actorId: "a62p", workspaceId: "w62p", name: "Owner", role: "owner", isOwner: true },
        channelId,
        input: {
          text: "Third founder update.",
          dataClassification: "internal",
        },
      },
    });
    assert.equal(thirdTask.status, 201);

    const latestMessages = await jsonRequest(
      server.baseUrl,
      `/companies/c62p/channels/${encodeURIComponent(channelId)}/messages?limit=2`,
      {
        apiKey: "test-bootstrap-key",
      }
    );
    assert.equal(latestMessages.status, 200);
    const latestMessageBody = latestMessages.body as {
      messages: Array<{ messageId: string; body: string; role: string }>;
      nextCursor?: string;
      hasMore: boolean;
    };
    assert.equal(latestMessageBody.messages.length, 2);
    assert.equal(latestMessageBody.messages[0]?.body, "Third founder update.");
    assert.equal(latestMessageBody.messages[1]?.role, "assistant");
    assert.equal(latestMessageBody.hasMore, true);
    assert.equal(Boolean(latestMessageBody.nextCursor), true);

    const previousMessages = await jsonRequest(
      server.baseUrl,
      `/companies/c62p/channels/${encodeURIComponent(channelId)}/messages?limit=2&before=${encodeURIComponent(String(latestMessageBody.nextCursor))}`,
      {
        apiKey: "test-bootstrap-key",
      }
    );
    assert.equal(previousMessages.status, 200);
    const previousMessageBody = previousMessages.body as {
      messages: Array<{ body: string; role: string }>;
    };
    assert.equal(previousMessageBody.messages.length, 2);
    assert.equal(previousMessageBody.messages[0]?.body, "Second founder update.");
    assert.equal(previousMessageBody.messages[1]?.role, "assistant");

    const latestSessions = await jsonRequest(
      server.baseUrl,
      `/companies/c62p/channels/${encodeURIComponent(channelId)}/worker-sessions?limit=1`,
      {
        apiKey: "test-bootstrap-key",
      }
    );
    assert.equal(latestSessions.status, 200);
    const latestSessionBody = latestSessions.body as {
      workerSessions: Array<{ workerSessionId: string; status: string; backend: string }>;
      nextCursor?: string;
      hasMore: boolean;
    };
    assert.equal(latestSessionBody.workerSessions.length, 1);
    assert.equal(latestSessionBody.workerSessions[0]?.status, "active");
    assert.equal(latestSessionBody.workerSessions[0]?.backend, "codex");
    assert.equal(latestSessionBody.hasMore, true);
    assert.equal(Boolean(latestSessionBody.nextCursor), true);

    const previousSessions = await jsonRequest(
      server.baseUrl,
      `/companies/c62p/channels/${encodeURIComponent(channelId)}/worker-sessions?limit=1&before=${encodeURIComponent(String(latestSessionBody.nextCursor))}`,
      {
        apiKey: "test-bootstrap-key",
      }
    );
    assert.equal(previousSessions.status, 200);
    const previousSessionBody = previousSessions.body as {
      workerSessions: Array<{ status: string; backend: string }>;
    };
    assert.equal(previousSessionBody.workerSessions.length, 1);
    assert.equal(previousSessionBody.workerSessions[0]?.status, "rotated");
    assert.equal(previousSessionBody.workerSessions[0]?.backend, "local_model");

    const detail = await jsonRequest(
      server.baseUrl,
      `/companies/c62p/channels/${encodeURIComponent(channelId)}/worker-sessions/${encodeURIComponent(String(latestSessionBody.workerSessions[0]?.workerSessionId))}?messageLimit=4&taskLimit=4`,
      {
        apiKey: "test-bootstrap-key",
      }
    );
    assert.equal(detail.status, 200);
    const detailBody = detail.body as {
      workerSession: { workerSessionId: string; status: string };
      previousSession: { status: string } | null;
      messages: Array<{ body: string }>;
      tasks: Array<{ request: { input: { text: string } } }>;
    };
    assert.equal(detailBody.workerSession.workerSessionId, String(latestSessionBody.workerSessions[0]?.workerSessionId));
    assert.equal(detailBody.workerSession.status, "active");
    assert.equal(detailBody.previousSession?.status, "rotated");
    assert.equal(detailBody.messages.length >= 1, true);
    assert.equal(detailBody.tasks.length >= 1, true);
    assert.equal(detailBody.tasks[0]?.request.input.text.includes("Third founder update."), true);

    const taskDetail = await jsonRequest(
      server.baseUrl,
      `/companies/c62p/tasks/${encodeURIComponent(String((thirdTask.body as { taskId: string }).taskId))}?messageLimit=4&auditLimit=4`,
      {
        apiKey: "test-bootstrap-key",
      }
    );
    assert.equal(taskDetail.status, 200);
    const taskDetailBody = taskDetail.body as {
      task: { taskId: string; status: string; request: { input: { text: string } } };
      glyphState: { becoming: { stage: string }; consent: { state: string }; return: { state: string } };
      workerSession: { workerSessionId: string } | null;
      messages: Array<{ role: string; body: string }>;
      auditEvents: Array<{ targetId?: string; action: string }>;
    };
    assert.equal(taskDetailBody.task.taskId, (thirdTask.body as { taskId: string }).taskId);
    assert.equal(taskDetailBody.task.status, "completed");
    assert.equal(taskDetailBody.task.request.input.text, "Third founder update.");
    assert.equal(taskDetailBody.glyphState.becoming.stage, "recursive_return");
    assert.equal(taskDetailBody.glyphState.consent.state, "not_required");
    assert.equal(taskDetailBody.glyphState.return.state, "returned");
    assert.equal(Boolean(taskDetailBody.workerSession?.workerSessionId), true);
    assert.equal(taskDetailBody.messages.length >= 1, true);
    assert.equal(taskDetailBody.auditEvents.length >= 1, true);
    assert.equal(taskDetailBody.auditEvents[0]?.targetId, (thirdTask.body as { taskId: string }).taskId);

    const latestTasks = await jsonRequest(
      server.baseUrl,
      `/companies/c62p/tasks?workspaceId=w62p&channelId=${encodeURIComponent(channelId)}&projectId=${encodeURIComponent(projectId)}&limit=2`,
      {
        apiKey: "test-bootstrap-key",
      }
    );
    assert.equal(latestTasks.status, 200);
    const latestTaskBody = latestTasks.body as {
      tasks: Array<{ taskId: string; request: { input: { text: string } } }>;
      nextCursor?: string;
      hasMore: boolean;
    };
    assert.equal(latestTaskBody.tasks.length, 2);
    assert.equal(latestTaskBody.tasks[0]?.request.input.text, "Third founder update.");
    assert.equal(latestTaskBody.tasks[1]?.request.input.text, "Second founder update.");
    assert.equal(latestTaskBody.hasMore, true);
    assert.equal(Boolean(latestTaskBody.nextCursor), true);

    const previousTasks = await jsonRequest(
      server.baseUrl,
      `/companies/c62p/tasks?workspaceId=w62p&channelId=${encodeURIComponent(channelId)}&projectId=${encodeURIComponent(projectId)}&limit=2&before=${encodeURIComponent(String(latestTaskBody.nextCursor))}`,
      {
        apiKey: "test-bootstrap-key",
      }
    );
    assert.equal(previousTasks.status, 200);
    const previousTaskBody = previousTasks.body as {
      tasks: Array<{ request: { input: { text: string } } }>;
      hasMore: boolean;
    };
    assert.equal(previousTaskBody.tasks.length, 1);
    assert.equal(previousTaskBody.tasks[0]?.request.input.text, "First founder update.");
    assert.equal(previousTaskBody.hasMore, false);
  } finally {
    await server.stop();
  }
});

test("server can adopt a discovered project and bind it to the General channel in one step", async () => {
  const dataDir = path.join(
    os.tmpdir(),
    `chipos-server-adopt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  const discoveryRoot = path.join(dataDir, "discovery");
  const projectRoot = path.join(discoveryRoot, "adopted-app");
  mkdirSync(projectRoot, { recursive: true });
  writeFileSync(path.join(projectRoot, "package.json"), JSON.stringify({ name: "adopted-app" }));

  const server = await startServer({
    CHIPOS_DATA_DIR: dataDir,
    CHIPOS_PROJECT_DISCOVERY_ROOTS: discoveryRoot,
    CHIPOS_PROJECT_DISCOVERY_MAX_DEPTH: "2",
  });
  try {
    const adopted = await jsonRequest(server.baseUrl, "/companies/c61/projects/adopt-discovered", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w61",
        rootPath: projectRoot,
      },
    });
    assert.equal(adopted.status, 201);
    const body = adopted.body as {
      project: { rootPath: string; projectId: string };
      channel: { kind: string; boundProjectId: string };
    };
    assert.equal(body.project.rootPath, projectRoot);
    assert.equal(body.channel.kind, "general");
    assert.equal(body.channel.boundProjectId, body.project.projectId);
  } finally {
    await server.stop();
    rmSync(dataDir, { recursive: true, force: true });
  }
});

test("server discovers likely projects for a company and excludes already tracked roots", async () => {
  const discoveryRoot = path.join(
    os.tmpdir(),
    `chipos-server-discovery-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  const existingProject = path.join(discoveryRoot, "existing-web");
  const discoveredProject = path.join(discoveryRoot, "new-api");
  const discoveredProjectTwo = path.join(discoveryRoot, "new-worker");

  rmSync(discoveryRoot, { recursive: true, force: true });
  rmSync(existingProject, { recursive: true, force: true });
  rmSync(discoveredProject, { recursive: true, force: true });
  rmSync(discoveredProjectTwo, { recursive: true, force: true });

  mkdirSync(path.join(existingProject, ".git"), { recursive: true });
  writeFileSync(path.join(existingProject, "package.json"), JSON.stringify({ name: "existing-web" }));
  mkdirSync(discoveredProject, { recursive: true });
  writeFileSync(path.join(discoveredProject, "pyproject.toml"), "[project]\nname='new-api'\n");
  mkdirSync(discoveredProjectTwo, { recursive: true });
  writeFileSync(path.join(discoveredProjectTwo, "package.json"), JSON.stringify({ name: "new-worker" }));

  const server = await startServer({
    CHIPOS_PROJECT_DISCOVERY_ROOTS: discoveryRoot,
    CHIPOS_PROJECT_DISCOVERY_MAX_DEPTH: "2",
  });
  try {
    const created = await jsonRequest(server.baseUrl, "/companies/c6/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w6",
        label: "Existing web",
        rootPath: existingProject,
        source: "server_existing",
        gitInitialized: true,
      },
    });
    assert.equal(created.status, 201);

    const discovered = await jsonRequest(
      server.baseUrl,
      "/companies/c6/projects/discover?workspaceId=w6&limit=10",
      {
        apiKey: "test-bootstrap-key",
      }
    );
    assert.equal(discovered.status, 200);
    const body = discovered.body as {
      candidates: Array<{ rootPath: string; programmingLanguage?: string }>;
      hasMore: boolean;
    };
    assert.equal(body.candidates.some((entry) => entry.rootPath === existingProject), false);
    assert.equal(body.candidates.some((entry) => entry.rootPath === discoveredProject), true);
    assert.equal(
      body.candidates.find((entry) => entry.rootPath === discoveredProject)?.programmingLanguage,
      "python"
    );
    assert.equal(body.hasMore, false);

    const limitedDiscovered = await jsonRequest(
      server.baseUrl,
      "/companies/c6/projects/discover?workspaceId=w6&limit=1",
      {
        apiKey: "test-bootstrap-key",
      }
    );
    assert.equal(limitedDiscovered.status, 200);
    const limitedBody = limitedDiscovered.body as {
      candidates: Array<{ rootPath: string }>;
      hasMore: boolean;
    };
    assert.equal(limitedBody.candidates.length, 1);
    assert.equal(limitedBody.hasMore, true);

    const outsideRoot = path.join(os.tmpdir(), `chipos-server-discovery-outside-${Date.now()}`);
    const outsideProject = path.join(outsideRoot, "outside-secret");
    mkdirSync(outsideProject, { recursive: true });
    writeFileSync(path.join(outsideProject, "package.json"), JSON.stringify({ name: "outside-secret" }));
    const attemptedOverride = await jsonRequest(
      server.baseUrl,
      `/companies/c6/projects/discover?workspaceId=w6&limit=10&roots=${encodeURIComponent(outsideRoot)}`,
      {
        apiKey: "test-bootstrap-key",
      }
    );
    assert.equal(attemptedOverride.status, 200);
    const overrideBody = attemptedOverride.body as {
      candidates: Array<{ rootPath: string }>;
    };
    assert.equal(overrideBody.candidates.some((entry) => entry.rootPath === outsideProject), false);
    rmSync(outsideRoot, { recursive: true, force: true });
  } finally {
    await server.stop();
    rmSync(discoveryRoot, { recursive: true, force: true });
  }
});

test("server rejects existing project roots outside configured discovery roots", async () => {
  const discoveryRoot = path.join(os.tmpdir(), `chipos-server-safe-root-${Date.now()}`);
  const safeProject = path.join(discoveryRoot, "safe-app");
  const outsideProject = path.join(os.tmpdir(), `chipos-server-outside-${Date.now()}`);
  mkdirSync(safeProject, { recursive: true });
  writeFileSync(path.join(safeProject, "package.json"), JSON.stringify({ name: "safe-app" }));
  mkdirSync(outsideProject, { recursive: true });
  writeFileSync(path.join(outsideProject, "package.json"), JSON.stringify({ name: "outside-app" }));

  const server = await startServer({
    CHIPOS_PROJECT_DISCOVERY_ROOTS: discoveryRoot,
  });
  try {
    const rejected = await jsonRequest(server.baseUrl, "/companies/c8/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w8",
        label: "Outside app",
        rootPath: outsideProject,
        source: "server_existing",
        gitInitialized: true,
      },
    });
    assert.equal(rejected.status, 400);

    const accepted = await jsonRequest(server.baseUrl, "/companies/c8/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w8",
        label: "Safe app",
        rootPath: safeProject,
        source: "server_existing",
        gitInitialized: true,
      },
    });
    assert.equal(accepted.status, 201);
  } finally {
    await server.stop();
    rmSync(discoveryRoot, { recursive: true, force: true });
    rmSync(outsideProject, { recursive: true, force: true });
  }
});

test("server blocks revision promotion when a persisted existing-project root drifts outside configured discovery roots", async () => {
  const dataDir = path.join(os.tmpdir(), `chipos-server-stale-project-${Date.now()}`);
  const discoveryRoot = path.join(dataDir, "discovery");
  const safeProject = path.join(discoveryRoot, "safe-app");
  const outsideProject = path.join(os.tmpdir(), `chipos-server-stale-outside-${Date.now()}`);
  mkdirSync(safeProject, { recursive: true });
  writeFileSync(path.join(safeProject, "index.txt"), "v1");
  mkdirSync(outsideProject, { recursive: true });
  writeFileSync(path.join(outsideProject, "index.txt"), "outside");

  let projectId = "";
  const initialServer = await startServer({
    CHIPOS_DATA_DIR: dataDir,
    CHIPOS_PROJECT_DISCOVERY_ROOTS: discoveryRoot,
  });
  try {
    const project = await jsonRequest(initialServer.baseUrl, "/companies/c9/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w9",
        label: "Safe app",
        rootPath: safeProject,
        source: "server_existing",
        gitInitialized: true,
      },
    });
    assert.equal(project.status, 201);
    projectId = String((project.body as { projectId: string }).projectId);
  } finally {
    await initialServer.stop();
  }

  process.env.CHIPOS_STATE_SECRET = "test-server-state-secret";
  const store = new KernelStateStore(dataDir);
  const snapshot = store.load();
  if (!snapshot) {
    throw new Error("Expected persisted state snapshot");
  }
  snapshot.instanceState.projects[projectId] = {
    ...snapshot.instanceState.projects[projectId],
    rootPath: outsideProject,
  };
  store.save(snapshot);

  const restartedServer = await startServer({
    CHIPOS_DATA_DIR: dataDir,
    CHIPOS_PROJECT_DISCOVERY_ROOTS: discoveryRoot,
  });
  try {
    const revision = await jsonRequest(restartedServer.baseUrl, "/companies/c9/revisions", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w9",
        projectId,
        scope: "application",
        summary: "Update copy",
        rootPath: outsideProject,
        status: "staged",
      },
    });
    assert.equal(revision.status, 201);
    const revisionId = String((revision.body as { revisionId: string }).revisionId);

    const prepared = await jsonRequest(restartedServer.baseUrl, `/companies/c9/revisions/${revisionId}/prepare`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
    });
    assert.equal(prepared.status, 400);
  } finally {
    await restartedServer.stop();
    rmSync(dataDir, { recursive: true, force: true });
    rmSync(outsideProject, { recursive: true, force: true });
  }
});

test("server runs the staged revision lifecycle against a project root", async () => {
  const dataDir = path.join(
    os.tmpdir(),
    `chipos-server-revision-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  const projectRoot = path.join(dataDir, "app");
  mkdirSync(projectRoot, { recursive: true });
  writeFileSync(path.join(projectRoot, "index.txt"), "v1");

  const server = await startServer({
    CHIPOS_DATA_DIR: dataDir,
  });
  try {
    const project = await jsonRequest(server.baseUrl, "/companies/c7/projects", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w7",
        label: "ChipOS app",
        rootPath: projectRoot,
        source: "server_existing",
        gitInitialized: true,
      },
    });
    assert.equal(project.status, 201);
    const projectId = String((project.body as { projectId: string }).projectId);

    const revision = await jsonRequest(server.baseUrl, "/companies/c7/revisions", {
      method: "POST",
      apiKey: "test-bootstrap-key",
      body: {
        workspaceId: "w7",
        projectId,
        scope: "application",
        summary: "Update onboarding copy",
        rootPath: projectRoot,
        status: "staged",
      },
    });
    assert.equal(revision.status, 201);
    const revisionId = String((revision.body as { revisionId: string }).revisionId);

    const prepared = await jsonRequest(server.baseUrl, `/companies/c7/revisions/${revisionId}/prepare`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
    });
    assert.equal(prepared.status, 200);
    const stagingRootPath = String((prepared.body as { stagingRootPath: string }).stagingRootPath);
    writeFileSync(path.join(stagingRootPath, "index.txt"), "v2");

    const validated = await jsonRequest(server.baseUrl, `/companies/c7/revisions/${revisionId}/validate`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
    });
    assert.equal(validated.status, 200);

    const promoted = await jsonRequest(server.baseUrl, `/companies/c7/revisions/${revisionId}/promote`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
    });
    assert.equal(promoted.status, 200);
    assert.equal(readFileSync(path.join(projectRoot, "index.txt"), "utf8"), "v2");

    const rolledBack = await jsonRequest(server.baseUrl, `/companies/c7/revisions/${revisionId}/rollback`, {
      method: "POST",
      apiKey: "test-bootstrap-key",
    });
    assert.equal(rolledBack.status, 200);
    assert.equal(readFileSync(path.join(projectRoot, "index.txt"), "utf8"), "v1");
  } finally {
    await server.stop();
    rmSync(dataDir, { recursive: true, force: true });
  }
});
