import test from "node:test";
import assert from "node:assert/strict";
import {
  bootstrapInstallerEnvFilePath,
  bootstrapInstallerServicePort,
  bootstrapInstallerServiceUnitPath,
  buildBootstrapInstallerCommandPlans,
  deriveBootstrapInstallerApiKey,
  deriveBootstrapInstallerCompanyId,
  deriveBootstrapInstallerStateSecret,
  type BootstrapInstallerCommandPlan,
} from "./bootstrap-installer-commands.js";
import {
  createBootstrapInstallSnapshot,
  type BootstrapInstallerInput,
} from "./bootstrap-installer.js";

function validInstallerInput(
  overrides?: Partial<BootstrapInstallerInput>
): BootstrapInstallerInput {
  return {
    serverHost: "203.0.113.10",
    rootPassword: "super-secret-root",
    ownerEmail: "founder@example.com",
    ownerPassword: "long-owner-password",
    preferredLanguage: "en",
    installerFlavor: "codex",
    engineAuthMode: "account_login",
    engineAccountLabel: "founder@example.com",
    ...overrides,
  };
}

function stepByKind(kind: string) {
  const snapshot = createBootstrapInstallSnapshot(validInstallerInput(), {
    createdAt: "2026-04-02T00:00:00.000Z",
  });
  const step = snapshot.steps.find((entry) => entry.kind === kind);
  assert.ok(step);
  return step;
}

test("configure_service keeps secret env values out of command previews", () => {
  const installer = validInstallerInput();
  const plans = buildBootstrapInstallerCommandPlans(
    stepByKind("configure_service"),
    installer
  );

  assert.equal(plans.length, 3);
  assert.equal(plans[1]?.kind, "ssh");
  assert.match(plans[1]?.preview || "", new RegExp(bootstrapInstallerEnvFilePath().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(plans[1]?.preview || "", new RegExp(`PORT=${bootstrapInstallerServicePort()}`));
  assert.match(plans[1]?.preview || "", /CHIPOS_BOOTSTRAP_API_KEY=\[redacted\]/);
  assert.match(plans[1]?.preview || "", new RegExp(`CHIPOS_BOOTSTRAP_COMPANY_ID=${deriveBootstrapInstallerCompanyId(installer)}`));
  assert.match(plans[1]?.preview || "", /CHIPOS_STATE_SECRET=\[redacted\]/);
  assert.doesNotMatch(plans[1]?.preview || "", new RegExp(deriveBootstrapInstallerApiKey(installer)));
  assert.doesNotMatch(plans[1]?.preview || "", new RegExp(deriveBootstrapInstallerStateSecret(installer)));
  assert.match(plans[1]?.execute || "", new RegExp(`CHIPOS_BOOTSTRAP_API_KEY=${deriveBootstrapInstallerApiKey(installer)}`));
  assert.match(plans[1]?.execute || "", new RegExp(`CHIPOS_STATE_SECRET=${deriveBootstrapInstallerStateSecret(installer)}`));
  assert.match(plans[2]?.preview || "", new RegExp(bootstrapInstallerServiceUnitPath().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(plans[2]?.preview || "", /ExecStart=\/usr\/bin\/env node \/opt\/chipos\/dist\/server\.js/);
});

test("verify_browser_reachability targets the explicit ChipOS service port", () => {
  const installer = validInstallerInput();
  const plans = buildBootstrapInstallerCommandPlans(
    stepByKind("verify_browser_reachability"),
    installer
  );
  assert.deepEqual(plans, [
    {
      kind: "local_shell",
      preview: `curl -fsS http://${installer.serverHost}:${bootstrapInstallerServicePort()}/health`,
    } satisfies BootstrapInstallerCommandPlan,
  ]);
});

test("validate_ubuntu_compatibility uses a POSIX os-release probe command", () => {
  const installer = validInstallerInput();
  const plans = buildBootstrapInstallerCommandPlans(
    stepByKind("validate_ubuntu_compatibility"),
    installer
  );
  assert.equal(plans.length, 1);
  assert.equal(plans[0]?.kind, "ssh");
  assert.match(plans[0]?.preview || "", /\. \/etc\/os-release/);
  assert.doesNotMatch(plans[0]?.preview || "", /\bsource \/etc\/os-release\b/);
});
