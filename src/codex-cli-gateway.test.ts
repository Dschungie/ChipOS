import test from "node:test";
import assert from "node:assert/strict";
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ProviderRequest } from "./contracts.js";
import { runCodexCliGateway, sanitizeCodexGatewayText } from "./codex-cli-gateway.js";
import type { EngineGatewayRunInput } from "./engine-gateway.js";

function baseRequest(overrides: Partial<ProviderRequest> = {}): ProviderRequest {
  return {
    taskId: "task_codex_cli_gateway",
    prompt: "Summarize the installation state.",
    company: { companyId: "company_1", name: "ChipOS Labs" },
    workspace: { workspaceId: "workspace_1", companyId: "company_1", name: "Founder" },
    actor: { actorId: "actor_1", workspaceId: "workspace_1", name: "Founder", role: "owner", isOwner: true },
    lane: "codex",
    dataClassification: "internal",
    policyDecision: {
      providerClass: "cloud",
      providerRegion: "global",
      enforcedBy: "test",
      requiresHumanReview: false,
      reasonCode: "test",
    },
    approvedCloudVendors: ["openai"],
    ...overrides,
  };
}

async function withFakeCodex(
  scriptBody: string,
  callback: (fakeCodexPath: string) => Promise<void>
): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "chipos-fake-codex-"));
  const fakeCodexPath = join(dir, "codex");
  await writeFile(fakeCodexPath, scriptBody);
  await chmod(fakeCodexPath, 0o755);
  try {
    await callback(fakeCodexPath);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function gatewayInput(action: "verify" | "execute"): EngineGatewayRunInput {
  return {
    installerFlavor: "codex",
    action,
    command: "unused-test-command",
    companyId: "company_1",
    accountLabel: "owner@example.com",
    backendSessionId: "backend_1",
    request: action === "execute" ? baseRequest() : undefined,
  };
}

const successfulFakeCodex = `#!/usr/bin/env node
import { writeFileSync } from "node:fs";

let stdin = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => { stdin += chunk; });
process.stdin.on("end", () => {
  const outputFlag = process.argv.indexOf("--output-last-message");
  const outputFile = process.argv[outputFlag + 1];
  if (stdin.includes("ENGINE_OK")) {
    writeFileSync(outputFile, "ENGINE_OK\\n");
  } else {
    writeFileSync(outputFile, "Fake Codex completed the ChipOS request.\\n");
  }
});
`;

test("runCodexCliGateway verifies an authenticated Codex CLI account through the gateway marker", async () => {
  await withFakeCodex(successfulFakeCodex, async (fakeCodexPath) => {
    const result = await runCodexCliGateway(gatewayInput("verify"), {
      codexCommand: fakeCodexPath,
      timeoutMs: 5000,
    });

    assert.equal(result.ok, true);
    assert.equal(result.connected, true);
    assert.equal(result.model, "codex_cli_account_gateway");
    assert.equal(result.output, "ENGINE_OK");
  });
});

test("runCodexCliGateway executes provider requests without treating CLI presence alone as readiness", async () => {
  await withFakeCodex(successfulFakeCodex, async (fakeCodexPath) => {
    const result = await runCodexCliGateway(gatewayInput("execute"), {
      codexCommand: fakeCodexPath,
      timeoutMs: 5000,
    });

    assert.equal(result.ok, true);
    assert.equal(result.connected, undefined);
    assert.equal(result.summary, "Executed through the authenticated Codex CLI account gateway.");
    assert.equal(result.output, "Fake Codex completed the ChipOS request.");
    assert.equal(result.backendSessionId, "backend_1");
  });
});

test("runCodexCliGateway reports safe failure text without leaking key-shaped values", async () => {
  const failingFakeCodex = `#!/usr/bin/env node
const fakeToken = ["sk", "testsecret1234567890"].join("-");
console.error("token=" + fakeToken);
process.exit(42);
`;

  await withFakeCodex(failingFakeCodex, async (fakeCodexPath) => {
    const result = await runCodexCliGateway(gatewayInput("verify"), {
      codexCommand: fakeCodexPath,
      timeoutMs: 5000,
    });

    assert.equal(result.ok, false);
    assert.equal(result.connected, false);
    assert.equal(result.reason, "token=[redacted]");
  });
});

test("sanitizeCodexGatewayText redacts common secret-shaped values", () => {
  const fakeOpenAiKey = ["sk", "testsecret1234567890"].join("-");
  const fakeAwsKey = ["AKIA", "ABCDEFGHIJKLMNOP"].join("");
  assert.equal(
    sanitizeCodexGatewayText(`api_key=${fakeOpenAiKey} and ${fakeAwsKey}`),
    "api_key=[redacted] and [redacted-access-key]"
  );
});
