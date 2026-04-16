import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";
import {
  createBootstrapInstallerHttpServer,
  type BootstrapInstallerRunRequest,
} from "./bootstrap-installer-http.js";
import { deriveBootstrapInstallerCompanyId } from "./bootstrap-installer-commands.js";

const DEFAULT_MOCK_HANDOFF_EXPIRES_AT = "2099-01-01T00:00:00.000Z";
const ORIGINAL_EXPOSE_STATEFILE_PATHS =
  process.env.CHIPOS_INSTALLER_EXPOSE_STATEFILE_PATHS;

interface StartedInstallerServer {
  server: ReturnType<typeof createBootstrapInstallerHttpServer>;
  origin: string;
}

test.beforeEach(() => {
  delete process.env.CHIPOS_INSTALLER_EXPOSE_STATEFILE_PATHS;
});

test.after(() => {
  if (typeof ORIGINAL_EXPOSE_STATEFILE_PATHS === "string") {
    process.env.CHIPOS_INSTALLER_EXPOSE_STATEFILE_PATHS =
      ORIGINAL_EXPOSE_STATEFILE_PATHS;
    return;
  }
  delete process.env.CHIPOS_INSTALLER_EXPOSE_STATEFILE_PATHS;
});

function validRunRequest(overrides?: Partial<BootstrapInstallerRunRequest>): BootstrapInstallerRunRequest {
  return {
    installer: {
      serverHost: "203.0.113.10",
      rootPassword: "super-secret-root",
      ownerEmail: "founder@example.com",
      ownerPassword: "long-owner-password",
      preferredLanguage: "en",
      installerFlavor: "codex",
      engineAuthMode: "account_login",
      engineAccountLabel: "founder@example.com",
    },
    ...overrides,
  };
}

async function startInstallerServer(): Promise<StartedInstallerServer> {
  const server = createBootstrapInstallerHttpServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address() as AddressInfo;
  return {
    server,
    origin: `http://127.0.0.1:${address.port}`,
  };
}

async function startInstallerServerWithRuntime(
  runtimeOptions: Parameters<typeof createBootstrapInstallerHttpServer>[0]
): Promise<StartedInstallerServer> {
  const server = createBootstrapInstallerHttpServer(runtimeOptions);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address() as AddressInfo;
  return {
    server,
    origin: `http://127.0.0.1:${address.port}`,
  };
}

async function stopInstallerServer(server: StartedInstallerServer["server"]): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
}

async function startMockHandoffServer(
  companyId: string,
  options?: { handoffExpiresAt?: string }
): Promise<{ server: http.Server; origin: string }> {
  const handoffExpiresAt =
    options?.handoffExpiresAt || DEFAULT_MOCK_HANDOFF_EXPIRES_AT;
  const server = http.createServer((req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    if (req.method === "GET" && url.pathname === "/health") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    if (req.method === "GET" && url.pathname === "/auth/whoami") {
      res.writeHead(401, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "Not authenticated" }));
      return;
    }
    if (
      req.method === "POST" &&
      url.pathname === `/companies/${encodeURIComponent(companyId)}/owner/handoff/check`
    ) {
      res.writeHead(200, {
        "content-type": "application/json",
      });
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    if (
      req.method === "POST" &&
      url.pathname === `/companies/${encodeURIComponent(companyId)}/owner/handoff`
    ) {
      res.writeHead(200, {
        "content-type": "application/json",
      });
      res.end(JSON.stringify({ handoffToken: "handoff_test_token", expiresAt: handoffExpiresAt }));
      return;
    }
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address() as AddressInfo;
  return {
    server,
    origin: `http://127.0.0.1:${address.port}`,
  };
}

async function stopMockHandoffServer(server: http.Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
}

function makeInstallerStateFilePath(fileName = "checkpoint.json"): string {
  const runtimeRoot = path.join(process.cwd(), "runtime-state");
  fs.mkdirSync(runtimeRoot, { recursive: true });
  const tempRoot = fs.mkdtempSync(
    path.join(runtimeRoot, "chipos-installer-http-")
  );
  return path.join(tempRoot, fileName);
}

function expectedApiStateFilePath(stateFilePath: string): string {
  const runtimeRoot = path.resolve(path.join(process.cwd(), "runtime-state"));
  const relative = path.relative(runtimeRoot, path.resolve(stateFilePath));
  if (relative && !relative.startsWith("..") && !path.isAbsolute(relative)) {
    return `runtime-state/${relative.split(path.sep).join("/")}`;
  }
  return "runtime-state/chipos-bootstrap-installer.json";
}

test("bootstrap installer HTTP server exposes a structured plan report", async () => {
  const started = await startInstallerServer();
  try {
    const response = await fetch(`${started.origin}/installer/plan`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validRunRequest()),
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.mode, "plan");
    assert.equal(Array.isArray(payload.issues), true);
    assert.equal(payload.report.resumeMode, "continue");
    assert.equal(payload.report.currentStep.title, payload.snapshot.steps[0].title);
  } finally {
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server serves the local installer shell and assets", async () => {
  const started = await startInstallerServer();
  try {
    const healthResponse = await fetch(`${started.origin}/health`);
    assert.equal(healthResponse.status, 200);
    assert.equal(healthResponse.headers.get("access-control-allow-origin"), null);
    assert.equal(healthResponse.headers.get("cache-control"), "no-store");
    assert.equal(healthResponse.headers.get("x-content-type-options"), "nosniff");
    assert.equal(healthResponse.headers.get("x-frame-options"), "DENY");
    assert.equal(healthResponse.headers.get("referrer-policy"), "no-referrer");

    const htmlResponse = await fetch(`${started.origin}/`);
    assert.equal(htmlResponse.status, 200);
    assert.equal(htmlResponse.headers.get("cache-control"), "no-store");
    assert.equal(htmlResponse.headers.get("x-content-type-options"), "nosniff");
    assert.equal(htmlResponse.headers.get("x-frame-options"), "DENY");
    assert.equal(htmlResponse.headers.get("referrer-policy"), "no-referrer");
    assert.match(String(htmlResponse.headers.get("content-security-policy") || ""), /default-src 'self'/i);
    const html = await htmlResponse.text();
    assert.match(html, /ChipOS Server Bootstrap/i);
    assert.match(html, /\/app\.js/);
    assert.match(html, /\/app\.css/);

    const scriptResponse = await fetch(`${started.origin}/app.js`);
    assert.equal(scriptResponse.status, 200);
    assert.equal(scriptResponse.headers.get("x-content-type-options"), "nosniff");
    assert.equal(scriptResponse.headers.get("x-frame-options"), "DENY");
    const script = await scriptResponse.text();
    assert.match(script, /\/installer\/plan/);
    assert.match(script, /loadExample\(\)\.then\(previewPlan\)/);

    const styleResponse = await fetch(`${started.origin}/app.css`);
    assert.equal(styleResponse.status, 200);
    assert.equal(styleResponse.headers.get("x-content-type-options"), "nosniff");
    assert.equal(styleResponse.headers.get("x-frame-options"), "DENY");
    const css = await styleResponse.text();
    assert.match(css, /\.installer-shell/);
    assert.match(css, /--accent: #ef5b98/i);
  } finally {
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server rejects cross-site browser POSTs", async () => {
  const started = await startInstallerServer();
  try {
    const response = await fetch(`${started.origin}/installer/plan`, {
      method: "POST",
      headers: {
        origin: "https://evil.example",
        "content-type": "application/json",
      },
      body: JSON.stringify(validRunRequest()),
    });

    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), {
      error: "Cross-site browser request blocked",
    });
  } finally {
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server rejects invalid installer input with structured issues", async () => {
  const started = await startInstallerServer();
  try {
    const response = await fetch(`${started.origin}/installer/plan`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        installer: {
          serverHost: "",
          rootPassword: "",
          ownerEmail: "bad",
          ownerPassword: "short",
          preferredLanguage: "en",
          installerFlavor: "codex",
          engineAuthMode: "account_login",
        },
      }),
    });

    assert.equal(response.status, 400);
    const payload = await response.json();
    assert.match(payload.error, /invalid bootstrap installer input/i);
    assert.equal(Array.isArray(payload.issues), true);
    assert.ok(payload.issues.length > 0);
  } finally {
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server rejects invalid JSON request bodies", async () => {
  const started = await startInstallerServer();
  try {
    const response = await fetch(`${started.origin}/installer/plan`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{",
    });

    assert.equal(response.status, 400);
    const payload = await response.json();
    assert.match(payload.error || "", /invalid json request body/i);
  } finally {
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server rejects oversized JSON request bodies", async () => {
  const started = await startInstallerServer();
  const largePassword = "x".repeat(1024 * 1024 + 32);
  try {
    const response = await fetch(`${started.origin}/installer/plan`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        installer: {
          ...validRunRequest().installer,
          rootPassword: largePassword,
        },
      }),
    });

    assert.equal(response.status, 413);
    const payload = await response.json();
    assert.match(payload.error || "", /request body too large/i);
  } finally {
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server rejects unknown transport values", async () => {
  const started = await startInstallerServer();
  try {
    const response = await fetch(`${started.origin}/installer/run`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        validRunRequest({
          transport: "bad-transport" as never,
          maxSteps: 1,
        })
      ),
    });

    assert.equal(response.status, 400);
    const payload = await response.json();
    assert.match(payload.error || "", /invalid transport/i);
  } finally {
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server rejects excessive maxSteps values", async () => {
  const started = await startInstallerServer();
  try {
    const response = await fetch(`${started.origin}/installer/run`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        validRunRequest({
          maxSteps: 9999,
        })
      ),
    });

    assert.equal(response.status, 400);
    const payload = await response.json();
    assert.match(payload.error || "", /expected maxsteps to be <= 100/i);
  } finally {
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server runs deterministic bootstrap and exposes checkpoints", async () => {
  const started = await startInstallerServer();
  const stateFile = makeInstallerStateFilePath("checkpoint.json");
  try {
    const response = await fetch(`${started.origin}/installer/run`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        validRunRequest({
          stateFile,
          maxSteps: 1,
        })
      ),
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.mode, "checkpoint");
    assert.equal(payload.stateFilePath, expectedApiStateFilePath(stateFile));
    assert.equal(payload.report.transportName, "dry_run");
    assert.equal(payload.checkpoint.snapshot.steps[0].status, "completed");

    const checkpointResponse = await fetch(
      `${started.origin}/installer/checkpoint?stateFile=${encodeURIComponent(stateFile)}`
    );
    assert.equal(checkpointResponse.status, 200);
    const checkpointPayload = await checkpointResponse.json();
    assert.equal(checkpointPayload.mode, "checkpoint");
    assert.equal(checkpointPayload.checkpoint.snapshot.steps[0].status, "completed");
  } finally {
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server resumes from a saved checkpoint", async () => {
  const started = await startInstallerServer();
  const stateFile = makeInstallerStateFilePath("checkpoint.json");
  try {
    await fetch(`${started.origin}/installer/run`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        validRunRequest({
          stateFile,
          maxSteps: 1,
        })
      ),
    });

    const response = await fetch(`${started.origin}/installer/resume`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        validRunRequest({
          stateFile,
          maxSteps: 1,
        })
      ),
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.mode, "checkpoint");
    assert.equal(payload.report.completedStepCount, 2);
    assert.equal(payload.checkpoint.snapshot.steps[1].status, "completed");
    assert.equal(payload.report.currentStep.title, payload.checkpoint.snapshot.steps[2].title);
  } finally {
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server rejects resume when installer identity mismatches the checkpoint", async () => {
  const started = await startInstallerServer();
  const stateFile = makeInstallerStateFilePath("checkpoint.json");
  try {
    await fetch(`${started.origin}/installer/run`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        validRunRequest({
          stateFile,
          maxSteps: 1,
        })
      ),
    });

    const response = await fetch(`${started.origin}/installer/resume`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        validRunRequest({
          stateFile,
          maxSteps: 1,
          installer: {
            ...validRunRequest().installer,
            serverHost: "203.0.113.11",
          },
        })
      ),
    });

    assert.equal(response.status, 409);
    const payload = await response.json();
    assert.match(payload.error || "", /resume installer configuration mismatch/i);
    assert.equal(payload.stateFilePath, expectedApiStateFilePath(stateFile));
    assert.equal(Array.isArray(payload.mismatchFields), true);
    assert.ok(payload.mismatchFields.includes("serverHost"));
  } finally {
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server returns 404 when resume is requested without a checkpoint", async () => {
  const started = await startInstallerServer();
  const stateFile = makeInstallerStateFilePath("missing-checkpoint.json");
  try {
    const response = await fetch(`${started.origin}/installer/resume`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        validRunRequest({
          stateFile,
          maxSteps: 1,
        })
      ),
    });

    assert.equal(response.status, 404);
    const payload = await response.json();
    assert.match(payload.error || "", /no bootstrap checkpoint found to resume/i);
    assert.equal(payload.stateFilePath, expectedApiStateFilePath(stateFile));
  } finally {
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server can expose full stateFilePath values when explicitly enabled", async () => {
  const previous = process.env.CHIPOS_INSTALLER_EXPOSE_STATEFILE_PATHS;
  process.env.CHIPOS_INSTALLER_EXPOSE_STATEFILE_PATHS = "1";
  const started = await startInstallerServer();
  const stateFile = makeInstallerStateFilePath("checkpoint.json");
  try {
    const runResponse = await fetch(`${started.origin}/installer/run`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        validRunRequest({
          stateFile,
          maxSteps: 1,
        })
      ),
    });
    assert.equal(runResponse.status, 200);
    const runPayload = await runResponse.json();
    assert.equal(runPayload.stateFilePath, path.resolve(stateFile));

    const mismatchResponse = await fetch(`${started.origin}/installer/resume`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        validRunRequest({
          stateFile,
          maxSteps: 1,
          installer: {
            ...validRunRequest().installer,
            serverHost: "203.0.113.11",
          },
        })
      ),
    });
    assert.equal(mismatchResponse.status, 409);
    const mismatchPayload = await mismatchResponse.json();
    assert.equal(mismatchPayload.stateFilePath, path.resolve(stateFile));
  } finally {
    await stopInstallerServer(started.server);
    if (typeof previous === "string") {
      process.env.CHIPOS_INSTALLER_EXPOSE_STATEFILE_PATHS = previous;
      return;
    }
    delete process.env.CHIPOS_INSTALLER_EXPOSE_STATEFILE_PATHS;
  }
});

test("bootstrap installer HTTP server rejects stateFile paths outside runtime-state", async () => {
  const started = await startInstallerServer();
  const outsidePath = path.join("/tmp", "chipos-outside-checkpoint.json");
  try {
    const runResponse = await fetch(`${started.origin}/installer/run`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        validRunRequest({
          stateFile: outsidePath,
          maxSteps: 1,
        })
      ),
    });
    assert.equal(runResponse.status, 400);
    const runPayload = await runResponse.json();
    assert.match(runPayload.error || "", /invalid statefile path/i);
    const runtimeRoot = path.resolve(path.join(process.cwd(), "runtime-state"));
    assert.doesNotMatch(String(runPayload.error || ""), new RegExp(runtimeRoot));

    const checkpointResponse = await fetch(
      `${started.origin}/installer/checkpoint?stateFile=${encodeURIComponent(outsidePath)}`
    );
    assert.equal(checkpointResponse.status, 400);
    const checkpointPayload = await checkpointResponse.json();
    assert.match(checkpointPayload.error || "", /invalid statefile path/i);
    assert.doesNotMatch(
      String(checkpointPayload.error || ""),
      new RegExp(runtimeRoot)
    );
  } finally {
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server resolves relative stateFile paths inside runtime-state", async () => {
  const started = await startInstallerServer();
  const stateFile = "relative-checkpoint.json";
  try {
    const runResponse = await fetch(`${started.origin}/installer/run`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        validRunRequest({
          stateFile,
          maxSteps: 1,
        })
      ),
    });
    assert.equal(runResponse.status, 200);
    const runPayload = await runResponse.json();
    assert.equal(runPayload.stateFilePath, "runtime-state/relative-checkpoint.json");

    const checkpointResponse = await fetch(
      `${started.origin}/installer/checkpoint?stateFile=${encodeURIComponent(stateFile)}`
    );
    assert.equal(checkpointResponse.status, 200);
    const checkpointPayload = await checkpointResponse.json();
    assert.equal(
      checkpointPayload.stateFilePath,
      "runtime-state/relative-checkpoint.json"
    );
    assert.equal(checkpointPayload.mode, "checkpoint");
  } finally {
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server rejects excessively long stateFile paths", async () => {
  const started = await startInstallerServer();
  const veryLongStateFile = `${"a".repeat(5000)}.json`;
  try {
    const runResponse = await fetch(`${started.origin}/installer/run`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        validRunRequest({
          stateFile: veryLongStateFile,
          maxSteps: 1,
        })
      ),
    });
    assert.equal(runResponse.status, 400);
    const runPayload = await runResponse.json();
    assert.match(String(runPayload.error || ""), /statefile path.*too long/i);

    const checkpointResponse = await fetch(
      `${started.origin}/installer/checkpoint?stateFile=${encodeURIComponent(veryLongStateFile)}`
    );
    assert.equal(checkpointResponse.status, 400);
    const checkpointPayload = await checkpointResponse.json();
    assert.match(String(checkpointPayload.error || ""), /statefile path.*too long/i);
  } finally {
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server checks live handoff readiness against the live ChipOS app", async () => {
  const started = await startInstallerServer();
  const request = validRunRequest();
  const companyId = deriveBootstrapInstallerCompanyId(request.installer);
  const handoff = await startMockHandoffServer(companyId);
  try {
    const response = await fetch(`${started.origin}/installer/handoff/check`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        installer: request.installer,
        browserHandoffUrl: handoff.origin,
      }),
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.browserHandoffUrl, handoff.origin);
    assert.equal(payload.appReachable, true);
    assert.equal(payload.ownerLoginReady, true);
    assert.equal(payload.founderNeedsFirstSignIn, true);
    assert.equal(payload.healthStatus, 200);
    assert.equal(payload.whoamiStatus, 401);
    assert.equal(payload.loginStatus, 200);
    assert.match(payload.summary, /ready for founder sign-in/i);
  } finally {
    await stopMockHandoffServer(handoff.server);
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server rejects non-http browser handoff URLs", async () => {
  const started = await startInstallerServer();
  const request = validRunRequest();
  try {
    const response = await fetch(`${started.origin}/installer/handoff/check`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        installer: request.installer,
        browserHandoffUrl: "file:///tmp/chipos",
      }),
    });

    assert.equal(response.status, 400);
    const payload = await response.json();
    assert.match(payload.error || "", /invalid browserhandoffurl protocol/i);
  } finally {
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server rejects credentialed browser handoff URLs", async () => {
  const started = await startInstallerServer();
  const request = validRunRequest();
  try {
    const response = await fetch(`${started.origin}/installer/handoff/session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        installer: request.installer,
        browserHandoffUrl: "http://user:pass@127.0.0.1:4321",
      }),
    });

    assert.equal(response.status, 400);
    const payload = await response.json();
    assert.match(payload.error || "", /embedded credentials are not allowed/i);
  } finally {
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server prepares a one-time session handoff URL", async () => {
  const started = await startInstallerServer();
  const request = validRunRequest();
  const companyId = deriveBootstrapInstallerCompanyId(request.installer);
  const handoff = await startMockHandoffServer(companyId);
  try {
    const response = await fetch(`${started.origin}/installer/handoff/session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        installer: request.installer,
        browserHandoffUrl: handoff.origin,
        installerOrigin: started.origin,
      }),
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.browserHandoffUrl, handoff.origin);
    const sessionHandoffUrl = new URL(String(payload.sessionHandoffUrl));
    const fragmentParams = new URLSearchParams(sessionHandoffUrl.hash.replace(/^#/, ""));
    assert.equal(sessionHandoffUrl.searchParams.has("handoffToken"), false);
    assert.equal(fragmentParams.get("handoffToken"), "handoff_test_token");
    assert.equal(fragmentParams.get("installerOrigin"), started.origin);
    assert.equal(fragmentParams.get("installerConfirmationToken"), String(payload.confirmationToken));
    assert.equal(fragmentParams.get("installerHandoff"), "1");
    assert.equal(fragmentParams.get("companyId"), companyId);
    assert.equal(payload.founderAccessKit.previewUrl, handoff.origin);
    assert.equal(payload.founderAccessKit.accessUrl, payload.sessionHandoffUrl);
    assert.equal(
      payload.founderAccessKit.accessMode,
      "one_time_founder_handoff"
    );
    assert.equal(
      payload.founderAccessKit.ownerEmail,
      request.installer.ownerEmail
    );
    assert.equal(
      payload.founderAccessKit.expiresAt,
      DEFAULT_MOCK_HANDOFF_EXPIRES_AT
    );
    assert.match(
      String(payload.founderAccessKit.nextStep),
      /continue inside the live Chip interface/i
    );
    assert.match(
      String(payload.confirmationToken),
      /^installer_confirm_[a-f0-9]{40}$/
    );
    assert.equal(payload.handoffTokenExpiresAt, DEFAULT_MOCK_HANDOFF_EXPIRES_AT);
    assert.equal(typeof payload.confirmationExpiresAt, "string");
    assert.ok(Number.isFinite(Date.parse(String(payload.confirmationExpiresAt))));
    assert.match(String(payload.summary), /one-time founder handoff/i);

    const pendingStatus = await fetch(
      `${started.origin}/installer/handoff/status?confirmationToken=${encodeURIComponent(String(payload.confirmationToken))}`
    );
    assert.equal(pendingStatus.status, 200);
    const pendingBody = await pendingStatus.json();
    assert.equal(pendingBody.status, "pending");
    assert.equal(typeof pendingBody.expiresAt, "string");
    assert.ok(Number.isFinite(Date.parse(String(pendingBody.expiresAt))));

    const confirmResponse = await fetch(`${started.origin}/installer/handoff/confirm`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        confirmationToken: payload.confirmationToken,
        companyId,
        workspaceId: "workspace_founder",
        setupProgress: {
          status: "running",
          percentComplete: 38,
          completedStepCount: 3,
          totalStepCount: 8,
          estimatedMinutesRemaining: 27,
          currentStepTitle: "Install local runtime",
          founderCanChat: true,
        },
      }),
    });
    assert.equal(confirmResponse.status, 200);
    const confirmedBody = await confirmResponse.json();
    assert.equal(confirmedBody.status, "confirmed");
    assert.equal(typeof confirmedBody.expiresAt, "string");
    assert.ok(Number.isFinite(Date.parse(String(confirmedBody.expiresAt))));
    assert.equal(confirmedBody.setupProgress.percentComplete, 38);
    assert.equal(confirmedBody.setupProgress.estimatedMinutesRemaining, 27);
    assert.equal(confirmedBody.setupProgress.currentStepTitle, "Install local runtime");
    assert.equal(confirmedBody.setupProgress.founderCanChat, true);
    assert.match(String(confirmedBody.summary), /first live founder session confirmed/i);
    const firstConfirmedAt = String(confirmedBody.confirmedAt || "");
    const firstExpiresAt = String(confirmedBody.expiresAt || "");
    assert.ok(firstConfirmedAt);
    assert.ok(firstExpiresAt);

    const duplicateConfirmResponse = await fetch(`${started.origin}/installer/handoff/confirm`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        confirmationToken: payload.confirmationToken,
        companyId,
        workspaceId: "workspace_founder",
        setupProgress: {
          status: "running",
          percentComplete: 99,
          completedStepCount: 8,
          totalStepCount: 8,
          estimatedMinutesRemaining: 1,
          currentStepTitle: "Should not overwrite first confirmation",
          founderCanChat: false,
        },
      }),
    });
    assert.equal(duplicateConfirmResponse.status, 200);
    const duplicateConfirmedBody = await duplicateConfirmResponse.json();
    assert.equal(duplicateConfirmedBody.status, "confirmed");
    assert.equal(String(duplicateConfirmedBody.confirmedAt || ""), firstConfirmedAt);
    assert.equal(String(duplicateConfirmedBody.expiresAt || ""), firstExpiresAt);
    assert.equal(duplicateConfirmedBody.setupProgress.percentComplete, 38);
    assert.equal(duplicateConfirmedBody.setupProgress.currentStepTitle, "Install local runtime");
    assert.equal(duplicateConfirmedBody.setupProgress.founderCanChat, true);

    const confirmedStatus = await fetch(
      `${started.origin}/installer/handoff/status?confirmationToken=${encodeURIComponent(String(payload.confirmationToken))}`
    );
    assert.equal(confirmedStatus.status, 200);
    const confirmedStatusBody = await confirmedStatus.json();
    assert.equal(confirmedStatusBody.status, "confirmed");
    assert.equal(typeof confirmedStatusBody.expiresAt, "string");
    assert.ok(Number.isFinite(Date.parse(String(confirmedStatusBody.expiresAt))));
    assert.equal(confirmedStatusBody.setupProgress.percentComplete, 38);
    assert.equal(confirmedStatusBody.setupProgress.estimatedMinutesRemaining, 27);
    assert.equal(confirmedStatusBody.setupProgress.founderCanChat, true);
  } finally {
    await stopMockHandoffServer(handoff.server);
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server ignores non-loopback installer origin values", async () => {
  const started = await startInstallerServer();
  const request = validRunRequest();
  const companyId = deriveBootstrapInstallerCompanyId(request.installer);
  const handoff = await startMockHandoffServer(companyId);
  try {
    const response = await fetch(`${started.origin}/installer/handoff/session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        installer: request.installer,
        browserHandoffUrl: handoff.origin,
        installerOrigin: "https://attacker.example.com",
      }),
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    const sessionHandoffUrl = String(payload.sessionHandoffUrl || "");
    const sessionUrl = new URL(sessionHandoffUrl);
    const fragmentParams = new URLSearchParams(sessionUrl.hash.replace(/^#/, ""));
    assert.equal(sessionUrl.searchParams.has("handoffToken"), false);
    assert.equal(fragmentParams.get("handoffToken"), "handoff_test_token");
    assert.equal(fragmentParams.has("installerOrigin"), false);
    assert.equal(payload.founderAccessKit.accessUrl, sessionHandoffUrl);
  } finally {
    await stopMockHandoffServer(handoff.server);
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server rejects near-expired live handoff tokens", async () => {
  const started = await startInstallerServer();
  const request = validRunRequest();
  const companyId = deriveBootstrapInstallerCompanyId(request.installer);
  const handoff = await startMockHandoffServer(companyId, {
    handoffExpiresAt: new Date(Date.now() + 1_000).toISOString(),
  });
  try {
    const response = await fetch(`${started.origin}/installer/handoff/session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        installer: request.installer,
        browserHandoffUrl: handoff.origin,
        installerOrigin: started.origin,
      }),
    });
    assert.equal(response.status, 409);
    const body = await response.json();
    assert.match(String(body.error || ""), /too close to expiry/i);
  } finally {
    await stopMockHandoffServer(handoff.server);
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server rejects company or workspace mismatches on handoff confirmation", async () => {
  const started = await startInstallerServer();
  const request = validRunRequest();
  const companyId = deriveBootstrapInstallerCompanyId(request.installer);
  const handoff = await startMockHandoffServer(companyId);
  try {
    const sessionResponse = await fetch(`${started.origin}/installer/handoff/session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        installer: request.installer,
        browserHandoffUrl: handoff.origin,
        installerOrigin: started.origin,
      }),
    });
    assert.equal(sessionResponse.status, 200);
    const sessionBody = await sessionResponse.json();
    const confirmationToken = String(sessionBody.confirmationToken || "");
    assert.match(confirmationToken, /^installer_confirm_[a-f0-9]{40}$/);

    const missingContextResponse = await fetch(`${started.origin}/installer/handoff/confirm`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        confirmationToken,
      }),
    });
    assert.equal(missingContextResponse.status, 400);
    const missingContextBody = await missingContextResponse.json();
    assert.match(String(missingContextBody.error || ""), /requires companyid and workspaceid/i);

    const companyMismatchResponse = await fetch(`${started.origin}/installer/handoff/confirm`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        confirmationToken,
        companyId: "company_wrong",
        workspaceId: "workspace_founder",
      }),
    });
    assert.equal(companyMismatchResponse.status, 409);
    const companyMismatchBody = await companyMismatchResponse.json();
    assert.match(String(companyMismatchBody.error || ""), /company mismatch/i);

    const workspaceMismatchResponse = await fetch(`${started.origin}/installer/handoff/confirm`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        confirmationToken,
        companyId,
        workspaceId: "workspace_wrong",
      }),
    });
    assert.equal(workspaceMismatchResponse.status, 409);
    const workspaceMismatchBody = await workspaceMismatchResponse.json();
    assert.match(String(workspaceMismatchBody.error || ""), /workspace mismatch/i);
  } finally {
    await stopMockHandoffServer(handoff.server);
    await stopInstallerServer(started.server);
  }
});

test("bootstrap installer HTTP server expires stale handoff confirmations", async () => {
  const started = await startInstallerServerWithRuntime({
    handoffConfirmationPendingTtlMs: 5,
  });
  const request = validRunRequest();
  const companyId = deriveBootstrapInstallerCompanyId(request.installer);
  const handoff = await startMockHandoffServer(companyId);
  try {
    const sessionResponse = await fetch(`${started.origin}/installer/handoff/session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        installer: request.installer,
        browserHandoffUrl: handoff.origin,
        installerOrigin: started.origin,
      }),
    });
    assert.equal(sessionResponse.status, 200);
    const sessionBody = await sessionResponse.json();
    const confirmationToken = String(sessionBody.confirmationToken || "");
    assert.match(confirmationToken, /^installer_confirm_[a-f0-9]{40}$/);

    await new Promise((resolve) => setTimeout(resolve, 30));

    const statusResponse = await fetch(
      `${started.origin}/installer/handoff/status?confirmationToken=${encodeURIComponent(confirmationToken)}`
    );
    assert.equal(statusResponse.status, 410);
    const statusBody = await statusResponse.json();
    assert.match(String(statusBody.error || ""), /expired/i);
  } finally {
    await stopMockHandoffServer(handoff.server);
    await stopInstallerServer(started.server);
  }
});
