import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

function projectRoot(): string {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
}

function tsxCliPath(): string {
  return path.join(projectRoot(), "node_modules", "tsx", "dist", "cli.mjs");
}

function installerCliPath(): string {
  return path.join(projectRoot(), "src", "bootstrap-installer-cli.ts");
}

function writeInstallerConfig(root: string): string {
  const configPath = path.join(root, "installer.json");
  fs.writeFileSync(
    configPath,
    JSON.stringify(
      {
        serverHost: "203.0.113.10",
        rootPassword: "super-secret-root",
        ownerEmail: "founder@example.com",
        ownerPassword: "long-owner-password",
        preferredLanguage: "en",
        installerFlavor: "codex",
        engineAuthMode: "account_login",
        engineAccountLabel: "founder@example.com",
      },
      null,
      2
    )
  );
  return configPath;
}

function writeInvalidInstallerConfig(root: string): string {
  const configPath = path.join(root, "invalid-installer.json");
  fs.writeFileSync(configPath, "{invalid-json");
  return configPath;
}

function runInstallerCli(args: string[]): ReturnType<typeof spawnSync> {
  return spawnSync(process.execPath, [tsxCliPath(), installerCliPath(), ...args], {
    cwd: projectRoot(),
    encoding: "utf8",
  });
}

test("bootstrap installer CLI emits a structured plan report envelope", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "chipos-installer-cli-"));
  const configPath = writeInstallerConfig(tempRoot);

  const result = runInstallerCli(["--config", configPath, "--report-json"]);
  const stderr = String(result.stderr);
  const stdout = String(result.stdout);

  assert.equal(result.status, 0, stderr);
  const payload = JSON.parse(stdout);
  assert.equal(payload.mode, "plan");
  assert.equal(payload.report.resumeMode, "continue");
  assert.match(payload.report.guidanceSummary, /ready to run/i);
  assert.equal(payload.report.currentStep.title, payload.snapshot.steps[0].title);
});

test("bootstrap installer CLI emits a structured checkpoint report envelope", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "chipos-installer-cli-"));
  const configPath = writeInstallerConfig(tempRoot);
  const stateFile = path.join(tempRoot, "checkpoint.json");

  const result = runInstallerCli([
    "--config",
    configPath,
    "--run",
    "--max-steps",
    "1",
    "--state-file",
    stateFile,
    "--report-json",
  ]);
  const stderr = String(result.stderr);
  const stdout = String(result.stdout);

  assert.equal(result.status, 0, stderr);
  const payload = JSON.parse(stdout);
  assert.equal(payload.mode, "checkpoint");
  assert.equal(payload.report.transportName, "dry_run");
  assert.equal(payload.report.resumeMode, "continue");
  assert.equal(payload.checkpoint.snapshot.steps[0].status, "completed");
  assert.ok(fs.existsSync(stateFile));
});

test("bootstrap installer CLI text report surfaces founder handoff details", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "chipos-installer-cli-"));
  const configPath = writeInstallerConfig(tempRoot);
  const stateFile = path.join(tempRoot, "checkpoint.json");

  const result = runInstallerCli([
    "--config",
    configPath,
    "--run",
    "--state-file",
    stateFile,
  ]);
  const stderr = String(result.stderr);
  const stdout = String(result.stdout);

  assert.equal(result.status, 0, stderr);
  assert.match(stdout, /ChipOS bootstrap installer report/i);
  assert.match(stdout, /Founder handoff:/i);
  assert.match(stdout, /Preview URL: http:\/\/203\.0\.113\.10:4321/i);
  assert.match(stdout, /Founder account: founder@example\.com/i);
  assert.match(stdout, /Access mode: browser preview then live sign in/i);
  assert.match(stdout, /Open the founder preview, complete live sign-in/i);
  assert.ok(fs.existsSync(stateFile));
});

test("bootstrap installer CLI rejects max-steps values above the supported limit", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "chipos-installer-cli-"));
  const configPath = writeInstallerConfig(tempRoot);

  const result = runInstallerCli([
    "--config",
    configPath,
    "--run",
    "--max-steps",
    "101",
    "--report-json",
  ]);

  assert.equal(result.status, 1);
  assert.match(String(result.stderr), /max-steps must be <= 100/i);
});

test("bootstrap installer CLI rejects non-positive max-steps values", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "chipos-installer-cli-"));
  const configPath = writeInstallerConfig(tempRoot);

  const result = runInstallerCli([
    "--config",
    configPath,
    "--run",
    "--max-steps",
    "0",
    "--report-json",
  ]);

  assert.equal(result.status, 1);
  assert.match(String(result.stderr), /max-steps must be a positive integer/i);
});

test("bootstrap installer CLI rejects unknown transport values", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "chipos-installer-cli-"));
  const configPath = writeInstallerConfig(tempRoot);

  const result = runInstallerCli([
    "--config",
    configPath,
    "--run",
    "--transport",
    "unknown",
    "--report-json",
  ]);

  assert.equal(result.status, 1);
  assert.match(String(result.stderr), /transport must be "dry-run" or "ssh"/i);
});

test("bootstrap installer CLI reports invalid config JSON without a stack trace", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "chipos-installer-cli-"));
  const configPath = writeInvalidInstallerConfig(tempRoot);

  const result = runInstallerCli(["--config", configPath, "--report-json"]);

  assert.equal(result.status, 1);
  assert.match(String(result.stderr), /invalid installer config json/i);
  assert.doesNotMatch(String(result.stderr), /SyntaxError:/i);
});

test("bootstrap installer CLI rejects resume when the checkpoint is missing", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "chipos-installer-cli-"));
  const configPath = writeInstallerConfig(tempRoot);
  const missingStateFile = path.join(tempRoot, "missing-checkpoint.json");

  const result = runInstallerCli([
    "--config",
    configPath,
    "--resume",
    "--state-file",
    missingStateFile,
    "--report-json",
  ]);

  assert.equal(result.status, 1);
  assert.match(String(result.stderr), /no bootstrap checkpoint found to resume/i);
});
