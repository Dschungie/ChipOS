import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { importOpenClawSkill } from "./openclaw-skill-importer.js";

test("importOpenClawSkill imports local SKILL.md and manifest metadata", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "chipos-openclaw-"));
  fs.writeFileSync(
    path.join(tempDir, "SKILL.md"),
    [
      "---",
      "name: Customer Intake",
      "description: Intake skill for founder-led onboarding.",
      "allowed-tools:",
      "  - browser:use",
      "  - mail:use",
      "---",
      "",
      "# Customer Intake",
      "",
      "Guide intake and onboarding conversations.",
      "",
    ].join("\n"),
    "utf8"
  );
  fs.writeFileSync(
    path.join(tempDir, "manifest.yaml"),
    [
      "version: 1.2.3",
      "entrypoint: dist/index.js",
      "",
    ].join("\n"),
    "utf8"
  );

  const imported = await importOpenClawSkill({
    reference: tempDir,
  });

  assert.equal(imported.packageId, "openclaw_customer_intake");
  assert.equal(imported.title, "Customer Intake");
  assert.match(imported.summary, /Intake skill/i);
  assert.equal(imported.externalMetadata.ecosystem, "openclaw");
  assert.equal(imported.externalMetadata.manifestFormat, "hybrid");
  assert.equal(imported.externalMetadata.adapterReviewStatus, "pending");
  assert.equal(imported.externalMetadata.version, "1.2.3");
  assert.equal(imported.externalMetadata.entrypoint, "dist/index.js");
  assert.deepEqual(imported.externalMetadata.requiredPermissions, ["browser:use", "mail:use"]);
});

test("importOpenClawSkill imports remote markdown sources over https", async () => {
  const previousAllowlist = process.env.CHIPOS_OPENCLAW_IMPORT_ALLOWED_HOSTS;
  process.env.CHIPOS_OPENCLAW_IMPORT_ALLOWED_HOSTS = "example.com";
  try {
    const imported = await importOpenClawSkill(
      {
        reference: "https://example.com/SKILL.md",
      },
      (async () =>
        new Response(
          [
            "# Browser Capture",
            "",
            "Capture screenshots and structured browser notes.",
            "",
          ].join("\n"),
          { status: 200, headers: { "content-type": "text/markdown" } }
        )) as typeof fetch
    );

    assert.equal(imported.packageId, "openclaw_browser_capture");
    assert.equal(imported.title, "Browser Capture");
    assert.match(imported.summary, /structured browser notes/i);
    assert.equal(imported.externalMetadata.documentationPath, "https://example.com/SKILL.md");
  } finally {
    if (previousAllowlist === undefined) delete process.env.CHIPOS_OPENCLAW_IMPORT_ALLOWED_HOSTS;
    else process.env.CHIPOS_OPENCLAW_IMPORT_ALLOWED_HOSTS = previousAllowlist;
  }
});

test("importOpenClawSkill rejects remote hosts outside the explicit allowlist", async () => {
  const previousAllowlist = process.env.CHIPOS_OPENCLAW_IMPORT_ALLOWED_HOSTS;
  process.env.CHIPOS_OPENCLAW_IMPORT_ALLOWED_HOSTS = "allowed.example";
  try {
    await assert.rejects(
      () =>
        importOpenClawSkill(
          {
            reference: "https://example.com/SKILL.md",
          },
          (async () => new Response("# Browser Capture\n", { status: 200 })) as typeof fetch
        ),
      /not allowed/i
    );
  } finally {
    if (previousAllowlist === undefined) delete process.env.CHIPOS_OPENCLAW_IMPORT_ALLOWED_HOSTS;
    else process.env.CHIPOS_OPENCLAW_IMPORT_ALLOWED_HOSTS = previousAllowlist;
  }
});
