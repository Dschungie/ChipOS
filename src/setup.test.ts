import test from "node:test";
import assert from "node:assert/strict";
import { detectSetupEnvironment } from "./setup.js";

test("detectSetupEnvironment recognizes configured local runtime, models, and starter skill catalog", () => {
  const snapshot = detectSetupEnvironment({
    env: {
      CHIPOS_LOCAL_VENDOR: "ollama",
      CHIPOS_LOCAL_SMALL_MODEL: "qwen3:8b",
      CHIPOS_LOCAL_STRONG_MODEL: "qwen3:32b",
    },
    officialSkillPackages: [
      {
        packageId: "official_customer_intake",
        source: "official",
        trustLevel: "official",
        slug: "official_customer_intake",
        title: "Customer intake workflow",
        summary: "Structured intake workflow.",
        supportedHumanLanguages: ["en", "de", "vi"],
        supportedProgrammingLanguages: ["typescript", "python"],
        requiresElevatedApproval: true,
        createdAt: "2026-04-01T00:00:00.000Z",
        updatedAt: "2026-04-01T00:00:00.000Z",
      },
    ],
  });

  assert.equal(snapshot.localRuntimeAvailable, true);
  assert.equal(snapshot.localSmallModelReady, true);
  assert.equal(snapshot.localStrongModelReady, true);
  assert.equal(snapshot.starterSkillsReady, true);
  assert.equal(snapshot.environmentChecksRan, true);
});
