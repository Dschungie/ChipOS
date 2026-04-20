import test from "node:test";
import assert from "node:assert/strict";
import {
  createBootstrapInstallSnapshot,
  type BootstrapInstallerInput,
} from "./bootstrap-installer.js";
import { createSshBootstrapInstallerTransport } from "./bootstrap-installer-ssh.js";
import {
  bootstrapInstallerServicePort,
  deriveBootstrapInstallerApiKey,
  deriveBootstrapInstallerCompanyId,
  deriveBootstrapInstallerCompanyName,
  deriveBootstrapInstallerStateSecret,
  deriveBootstrapInstallerWorkspaceId,
} from "./bootstrap-installer-commands.js";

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

function snapshotForInstaller() {
  return createBootstrapInstallSnapshot(validInstallerInput(), {
    createdAt: "2026-04-02T00:00:00.000Z",
  });
}

test("ssh transport executes owner bootstrap hooks through the authenticated ChipOS HTTP bridge", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find((entry) => entry.kind === "create_owner_account");
  assert.ok(step);
  const installer = validInstallerInput();
  const requests: Array<{
    url: string;
    method: string;
    auth: string | null;
    body: string;
  }> = [];
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async () => {
      throw new Error("hook step should not invoke the shell runner");
    },
    fetchImpl: async (url, init) => {
      requests.push({
        url: String(url),
        method: String(init?.method || "GET"),
        auth:
          init && "headers" in init && init.headers instanceof Headers
            ? init.headers.get("Authorization")
            : (init?.headers as Record<string, string> | undefined)?.Authorization || null,
        body: String(init?.body || ""),
      });
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    },
  });

  const result = await transport.executeStep({
    installer,
    snapshot,
    step,
  });

  assert.equal(result.status, "completed");
  assert.equal(requests.length, 1);
  assert.equal(
    requests[0]?.url,
    `http://${installer.serverHost}:${bootstrapInstallerServicePort()}/companies/${deriveBootstrapInstallerCompanyId(installer)}/owner`
  );
  assert.equal(requests[0]?.method, "PUT");
  assert.equal(
    requests[0]?.auth,
    `Bearer ${deriveBootstrapInstallerApiKey(installer)}`
  );
  assert.deepEqual(JSON.parse(requests[0]?.body || "{}"), {
    email: installer.ownerEmail,
    preferredLanguage: installer.preferredLanguage,
    password: installer.ownerPassword,
  });
});

test("ssh transport reports missing sshpass as founder-blocking before password-based ssh execution", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find(
    (entry) => entry.kind === "validate_server_reachability"
  );
  assert.ok(step);
  const commands: string[] = [];
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async (input) => {
      commands.push(input.command);
      return { code: 1, stdout: "", stderr: "" };
    },
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureCategory, "founder_blocking");
  assert.match(result.summary, /sshpass/i);
  assert.deepEqual(commands, ["command -v sshpass >/dev/null 2>&1"]);
});

test("ssh transport explains missing local ssh client as a founder-blocking bootstrap prerequisite", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find(
    (entry) => entry.kind === "validate_server_reachability"
  );
  assert.ok(step);
  let callCount = 0;
  const commands: string[] = [];
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async (input) => {
      commands.push(input.command);
      callCount += 1;
      if (callCount === 1) {
        return { code: 0, stdout: "/usr/bin/sshpass\n", stderr: "" };
      }
      if (callCount === 2) {
        return { code: 1, stdout: "", stderr: "" };
      }
      throw new Error("validate_server_reachability execution should stop before SSH");
    },
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureCategory, "founder_blocking");
  assert.match(result.summary, /openssh client/i);
  assert.deepEqual(commands, [
    "command -v sshpass >/dev/null 2>&1",
    "command -v ssh >/dev/null 2>&1",
  ]);
});

test("ssh transport reports missing rsync as founder-blocking before core file sync", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find((entry) => entry.kind === "install_core_app");
  assert.ok(step);
  const commands: string[] = [];
  let callCount = 0;
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async (input) => {
      commands.push(input.command);
      callCount += 1;
      if (callCount === 1) {
        return { code: 0, stdout: "/usr/bin/sshpass\n", stderr: "" };
      }
      if (callCount === 2) {
        return { code: 0, stdout: "/usr/bin/ssh\n", stderr: "" };
      }
      if (callCount === 3) {
        return { code: 1, stdout: "", stderr: "" };
      }
      throw new Error("install_core_app execution should stop before shell commands");
    },
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureCategory, "founder_blocking");
  assert.match(result.summary, /needs rsync on the installer machine/i);
  assert.deepEqual(commands, [
    "command -v sshpass >/dev/null 2>&1",
    "command -v ssh >/dev/null 2>&1",
    "command -v rsync >/dev/null 2>&1",
  ]);
});

test("ssh transport reports missing curl as founder-blocking before browser reachability checks", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find(
    (entry) => entry.kind === "verify_browser_reachability"
  );
  assert.ok(step);
  const commands: string[] = [];
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async (input) => {
      commands.push(input.command);
      return { code: 1, stdout: "", stderr: "" };
    },
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureCategory, "founder_blocking");
  assert.match(
    result.summary,
    /needs curl on the installer machine to verify live chipos browser reachability/i
  );
  assert.deepEqual(commands, ["command -v curl >/dev/null 2>&1"]);
});

test("ssh transport treats browser reachability command failures as founder-blocking", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find(
    (entry) => entry.kind === "verify_browser_reachability"
  );
  assert.ok(step);
  let callCount = 0;
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async () => {
      callCount += 1;
      if (callCount === 1) {
        return { code: 0, stdout: "/usr/bin/curl\n", stderr: "" };
      }
      return {
        code: 22,
        stdout: "",
        stderr: "curl: (22) The requested URL returned error: 503",
      };
    },
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureCategory, "founder_blocking");
  assert.match(result.summary, /could not verify live chipos browser reachability/i);
});

test("ssh transport classifies bootstrap HTTP authorization failures as founder-blocking", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find((entry) => entry.kind === "initialize_owner_login");
  assert.ok(step);
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async () => {
      throw new Error("owner login hook should not invoke the shell runner");
    },
    fetchImpl: async () =>
      new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { "content-type": "application/json" },
      }),
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureCategory, "founder_blocking");
  assert.equal(result.exitCode, 403);
});

test("ssh transport classifies bootstrap HTTP conflict failures as founder-blocking", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find((entry) => entry.kind === "verify_primary_engine");
  assert.ok(step);
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async () => {
      throw new Error("engine verify hook should not invoke the shell runner");
    },
    fetchImpl: async () =>
      new Response(JSON.stringify({ error: "Engine account mismatch" }), {
        status: 409,
        headers: { "content-type": "application/json" },
      }),
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureCategory, "founder_blocking");
  assert.equal(result.exitCode, 409);
});

test("ssh transport classifies transient remote failures separately from founder-blocking ones", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find(
    (entry) => entry.kind === "validate_server_reachability"
  );
  assert.ok(step);
  let callCount = 0;
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async (input) => {
      callCount += 1;
      if (callCount === 1) {
        return { code: 0, stdout: "/usr/bin/sshpass\n", stderr: "" };
      }
      if (callCount === 2) {
        return { code: 0, stdout: "/usr/bin/ssh\n", stderr: "" };
      }
      assert.match(input.command, /sshpass -p/);
      return {
        code: 255,
        stdout: "",
        stderr: "ssh: connect to host 203.0.113.10 port 22: Connection timed out",
      };
    },
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureCategory, "transient");
  assert.match(result.summary, /transient/i);
});

test("ssh transport treats unknown reachability failures as founder-blocking with SSH guidance", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find(
    (entry) => entry.kind === "validate_server_reachability"
  );
  assert.ok(step);
  let callCount = 0;
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async () => {
      callCount += 1;
      if (callCount === 1) {
        return { code: 0, stdout: "/usr/bin/sshpass\n", stderr: "" };
      }
      if (callCount === 2) {
        return { code: 0, stdout: "/usr/bin/ssh\n", stderr: "" };
      }
      return {
        code: 255,
        stdout: "",
        stderr: "ssh: handshake failed due to key exchange mismatch",
      };
    },
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureCategory, "founder_blocking");
  assert.match(result.summary, /could not reach the target server over ssh/i);
});

test("ssh transport explains missing node or npm as a founder-blocking bootstrap prerequisite", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find(
    (entry) => entry.kind === "validate_service_hosting"
  );
  assert.ok(step);
  let callCount = 0;
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async () => {
      callCount += 1;
      if (callCount === 1) {
        return { code: 0, stdout: "/usr/bin/sshpass\n", stderr: "" };
      }
      if (callCount === 2) {
        return { code: 0, stdout: "/usr/bin/ssh\n", stderr: "" };
      }
      return {
        code: 127,
        stdout: "",
        stderr: "npm: command not found",
      };
    },
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureCategory, "founder_blocking");
  assert.match(result.summary, /Node\.js and npm/i);
});

test("ssh transport explains missing systemctl as a founder-blocking bootstrap prerequisite", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find(
    (entry) => entry.kind === "validate_service_hosting"
  );
  assert.ok(step);
  let callCount = 0;
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async () => {
      callCount += 1;
      if (callCount === 1) {
        return { code: 0, stdout: "/usr/bin/sshpass\n", stderr: "" };
      }
      if (callCount === 2) {
        return { code: 0, stdout: "/usr/bin/ssh\n", stderr: "" };
      }
      return {
        code: 127,
        stdout: "",
        stderr: "systemctl: command not found",
      };
    },
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureCategory, "founder_blocking");
  assert.match(result.summary, /systemd\/systemctl/i);
});

test("ssh transport rejects non-Ubuntu targets as founder-blocking bootstrap prerequisites", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find(
    (entry) => entry.kind === "validate_ubuntu_compatibility"
  );
  assert.ok(step);
  let callCount = 0;
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async () => {
      callCount += 1;
      if (callCount === 1) {
        return { code: 0, stdout: "/usr/bin/sshpass\n", stderr: "" };
      }
      if (callCount === 2) {
        return { code: 0, stdout: "/usr/bin/ssh\n", stderr: "" };
      }
      return {
        code: 0,
        stdout: "debian 12\n",
        stderr: "",
      };
    },
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureCategory, "founder_blocking");
  assert.match(result.summary, /ubuntu 22\.04 or newer/i);
  assert.match(result.summary, /detected debian 12/i);
});

test("ssh transport fails closed when Ubuntu compatibility output is unparseable", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find(
    (entry) => entry.kind === "validate_ubuntu_compatibility"
  );
  assert.ok(step);
  let callCount = 0;
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async () => {
      callCount += 1;
      if (callCount === 1) {
        return { code: 0, stdout: "/usr/bin/sshpass\n", stderr: "" };
      }
      if (callCount === 2) {
        return { code: 0, stdout: "/usr/bin/ssh\n", stderr: "" };
      }
      return {
        code: 0,
        stdout: "ubuntu\n",
        stderr: "",
      };
    },
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureCategory, "founder_blocking");
  assert.match(result.summary, /could not parse distro\/version output/i);
});

test("ssh transport tolerates banner noise before Ubuntu compatibility output", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find(
    (entry) => entry.kind === "validate_ubuntu_compatibility"
  );
  assert.ok(step);
  let callCount = 0;
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async () => {
      callCount += 1;
      if (callCount === 1) {
        return { code: 0, stdout: "/usr/bin/sshpass\n", stderr: "" };
      }
      if (callCount === 2) {
        return { code: 0, stdout: "/usr/bin/ssh\n", stderr: "" };
      }
      return {
        code: 0,
        stdout:
          "Pseudo-terminal will not be allocated because stdin is not a terminal.\n" +
          "ubuntu 22.04\n",
        stderr: "",
      };
    },
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "completed");
});

test("ssh transport rejects low disk capacity as a founder-blocking bootstrap prerequisite", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find(
    (entry) => entry.kind === "validate_core_disk_capacity"
  );
  assert.ok(step);
  let callCount = 0;
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async () => {
      callCount += 1;
      if (callCount === 1) {
        return { code: 0, stdout: "/usr/bin/sshpass\n", stderr: "" };
      }
      if (callCount === 2) {
        return { code: 0, stdout: "/usr/bin/ssh\n", stderr: "" };
      }
      return {
        code: 0,
        stdout:
          "Filesystem     1024-blocks    Used Available Capacity Mounted on\n" +
          "/dev/sda1         2097152 1048576   524288      50% /\n" +
          "/dev/sda1         2097152 1048576   524288      50% /var\n" +
          "/dev/sda1         2097152 1048576   524288      50% /opt\n",
        stderr: "",
      };
    },
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureCategory, "founder_blocking");
  assert.match(result.summary, /at least 4\.0 gib free disk/i);
});

test("ssh transport fails closed when disk prerequisite output is unparseable", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find(
    (entry) => entry.kind === "validate_core_disk_capacity"
  );
  assert.ok(step);
  let callCount = 0;
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async () => {
      callCount += 1;
      if (callCount === 1) {
        return { code: 0, stdout: "/usr/bin/sshpass\n", stderr: "" };
      }
      if (callCount === 2) {
        return { code: 0, stdout: "/usr/bin/ssh\n", stderr: "" };
      }
      return {
        code: 0,
        stdout: "unexpected-df-output\n",
        stderr: "",
      };
    },
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureCategory, "founder_blocking");
  assert.match(result.summary, /could not parse free disk availability/i);
});

test("ssh transport fails closed when disk prerequisite output misses required mount points", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find(
    (entry) => entry.kind === "validate_core_disk_capacity"
  );
  assert.ok(step);
  let callCount = 0;
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async () => {
      callCount += 1;
      if (callCount === 1) {
        return { code: 0, stdout: "/usr/bin/sshpass\n", stderr: "" };
      }
      if (callCount === 2) {
        return { code: 0, stdout: "/usr/bin/ssh\n", stderr: "" };
      }
      return {
        code: 0,
        stdout:
          "Filesystem     1024-blocks    Used Available Capacity Mounted on\n" +
          "/dev/sda1         2097152 1048576  5242880      50% /\n",
        stderr: "",
      };
    },
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureCategory, "founder_blocking");
  assert.match(result.summary, /required mount points/i);
  assert.match(result.summary, /\/var/i);
  assert.match(result.summary, /\/opt/i);
});

test("ssh transport rejects low memory capacity as a founder-blocking bootstrap prerequisite", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find(
    (entry) => entry.kind === "validate_core_memory_capacity"
  );
  assert.ok(step);
  let callCount = 0;
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async () => {
      callCount += 1;
      if (callCount === 1) {
        return { code: 0, stdout: "/usr/bin/sshpass\n", stderr: "" };
      }
      if (callCount === 2) {
        return { code: 0, stdout: "/usr/bin/ssh\n", stderr: "" };
      }
      return {
        code: 0,
        stdout:
          "              total        used        free      shared  buff/cache   available\n" +
          "Mem:            1024         320         128          24         576         664\n" +
          "Swap:              0           0           0\n",
        stderr: "",
      };
    },
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureCategory, "founder_blocking");
  assert.match(result.summary, /at least 2048 mb memory/i);
});

test("ssh transport fails closed when memory prerequisite output is unparseable", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find(
    (entry) => entry.kind === "validate_core_memory_capacity"
  );
  assert.ok(step);
  let callCount = 0;
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async () => {
      callCount += 1;
      if (callCount === 1) {
        return { code: 0, stdout: "/usr/bin/sshpass\n", stderr: "" };
      }
      if (callCount === 2) {
        return { code: 0, stdout: "/usr/bin/ssh\n", stderr: "" };
      }
      return {
        code: 0,
        stdout:
          "              total        used        free      shared  buff/cache   available\n" +
          "Swap:              0           0           0\n",
        stderr: "",
      };
    },
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureCategory, "founder_blocking");
  assert.match(result.summary, /could not parse memory capacity/i);
});

test("ssh transport rejects old Node.js versions during service-hosting validation", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find(
    (entry) => entry.kind === "validate_service_hosting"
  );
  assert.ok(step);
  let callCount = 0;
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async () => {
      callCount += 1;
      if (callCount === 1) {
        return { code: 0, stdout: "/usr/bin/sshpass\n", stderr: "" };
      }
      if (callCount === 2) {
        return { code: 0, stdout: "/usr/bin/ssh\n", stderr: "" };
      }
      return {
        code: 0,
        stdout: "systemd 255 (255.4-1ubuntu8.4)\nv20.11.1\n10.2.0\n",
        stderr: "",
      };
    },
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureCategory, "founder_blocking");
  assert.match(result.summary, /node\.js 22\+/i);
});

test("ssh transport fails closed when service-hosting output does not contain a parseable Node.js version", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find(
    (entry) => entry.kind === "validate_service_hosting"
  );
  assert.ok(step);
  let callCount = 0;
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async () => {
      callCount += 1;
      if (callCount === 1) {
        return { code: 0, stdout: "/usr/bin/sshpass\n", stderr: "" };
      }
      if (callCount === 2) {
        return { code: 0, stdout: "/usr/bin/ssh\n", stderr: "" };
      }
      return {
        code: 0,
        stdout: "systemd 255 (255.4-1ubuntu8.4)\nnode 22.11.0\nnpm 10.2.0\n",
        stderr: "",
      };
    },
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureCategory, "founder_blocking");
  assert.match(result.summary, /could not determine the installed node\.js version/i);
});

test("ssh transport explains service startup failures as founder-blocking bootstrap issues", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find((entry) => entry.kind === "start_service");
  assert.ok(step);
  let callCount = 0;
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async () => {
      callCount += 1;
      if (callCount === 1) {
        return { code: 0, stdout: "/usr/bin/sshpass\n", stderr: "" };
      }
      if (callCount === 2) {
        return { code: 0, stdout: "/usr/bin/ssh\n", stderr: "" };
      }
      return {
        code: 1,
        stdout: "",
        stderr:
          "Job for chipos.service failed because the control process exited with error code.",
      };
    },
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "failed");
  assert.equal(result.failureCategory, "founder_blocking");
  assert.match(result.summary, /could not start the ChipOS service cleanly/i);
});

test("ssh transport executes multi-command bootstrap steps through rewritten password-based ssh commands", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find((entry) => entry.kind === "install_core_app");
  assert.ok(step);
  const commands: string[] = [];
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async (input) => {
      commands.push(input.command);
      return { code: 0, stdout: "", stderr: "" };
    },
  });

  const result = await transport.executeStep({
    installer: validInstallerInput(),
    snapshot,
    step,
  });

  assert.equal(result.status, "completed");
  assert.equal(commands.length, 6);
  assert.equal(commands[0], "command -v sshpass >/dev/null 2>&1");
  assert.equal(commands[1], "command -v ssh >/dev/null 2>&1");
  assert.equal(commands[2], "command -v rsync >/dev/null 2>&1");
  assert.match(commands[3] || "", /^sshpass -p '.+' ssh -o BatchMode=no -o StrictHostKeyChecking=accept-new root@203\.0\.113\.10 /);
  assert.match(commands[4] || "", /^rsync -e '/);
  assert.match(commands[4] || "", /sshpass -p/);
  assert.match(
    commands[4] || "",
    /-az --delete --exclude node_modules --exclude runtime-state --exclude \.git/
  );
  assert.match(commands[5] || "", /^sshpass -p '.+' ssh -o BatchMode=no -o StrictHostKeyChecking=accept-new root@203\.0\.113\.10 /);
});

test("ssh transport executes secret env writes while returning redacted previews", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find((entry) => entry.kind === "configure_service");
  assert.ok(step);
  const installer = validInstallerInput();
  const commands: string[] = [];
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async (input) => {
      commands.push(input.command);
      return { code: 0, stdout: "", stderr: "" };
    },
  });

  const result = await transport.executeStep({
    installer,
    snapshot,
    step,
  });
  const renderedPreview = result.commandPreview.join("\n");
  const renderedCommands = commands.join("\n");

  assert.equal(result.status, "completed");
  assert.match(renderedPreview, /CHIPOS_STATE_SECRET=\[redacted\]/);
  assert.match(renderedPreview, /CHIPOS_BOOTSTRAP_API_KEY=\[redacted\]/);
  assert.doesNotMatch(renderedPreview, new RegExp(deriveBootstrapInstallerApiKey(installer)));
  assert.doesNotMatch(renderedPreview, new RegExp(deriveBootstrapInstallerStateSecret(installer)));
  assert.match(renderedCommands, new RegExp(`CHIPOS_BOOTSTRAP_API_KEY=${deriveBootstrapInstallerApiKey(installer)}`));
  assert.match(renderedCommands, new RegExp(`CHIPOS_STATE_SECRET=${deriveBootstrapInstallerStateSecret(installer)}`));
});

test("ssh transport verifies basic task execution through the ChipOS HTTP bridge", async () => {
  const snapshot = snapshotForInstaller();
  const step = snapshot.steps.find(
    (entry) => entry.kind === "verify_basic_task_execution"
  );
  assert.ok(step);
  const installer = validInstallerInput();
  let capturedBody = "";
  const transport = createSshBootstrapInstallerTransport({
    shellRunner: async () => {
      throw new Error("basic task hook should not invoke the shell runner");
    },
    fetchImpl: async (_url, init) => {
      capturedBody = String(init?.body || "");
      return new Response(JSON.stringify({ taskId: "task_bootstrap" }), {
        status: 201,
        headers: { "content-type": "application/json" },
      });
    },
  });

  const result = await transport.executeStep({
    installer,
    snapshot,
    step,
  });

  assert.equal(result.status, "completed");
  assert.deepEqual(JSON.parse(capturedBody), {
    company: {
      companyId: deriveBootstrapInstallerCompanyId(installer),
      name: deriveBootstrapInstallerCompanyName(installer),
    },
    workspace: {
      workspaceId: deriveBootstrapInstallerWorkspaceId(),
      companyId: deriveBootstrapInstallerCompanyId(installer),
      name: "Founder Workspace",
    },
    actor: {
      actorId: "actor_owner_bootstrap",
      workspaceId: deriveBootstrapInstallerWorkspaceId(),
      name: installer.ownerEmail,
      role: "founder",
      isOwner: true,
    },
    input: {
      text: "Reply with a short bootstrap confirmation that ChipOS can execute basic work.",
      dataClassification: "internal",
    },
  });
});
