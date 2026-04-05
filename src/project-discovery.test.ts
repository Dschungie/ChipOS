import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { discoverProjects } from "./project-discovery.js";

test("discoverProjects finds likely projects in safe roots and infers language/framework", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "chipos-discovery-"));
  const nextApp = path.join(root, "site");
  const pythonApp = path.join(root, "worker");

  fs.mkdirSync(nextApp, { recursive: true });
  fs.mkdirSync(path.join(nextApp, ".git"), { recursive: true });
  fs.writeFileSync(
    path.join(nextApp, "package.json"),
    JSON.stringify({
      name: "site",
      dependencies: {
        next: "15.0.0",
        react: "19.0.0",
      },
    })
  );

  fs.mkdirSync(pythonApp, { recursive: true });
  fs.writeFileSync(path.join(pythonApp, "pyproject.toml"), "[project]\nname='worker'\n");

  const results = discoverProjects({
    roots: [root],
    maxDepth: 2,
    limit: 10,
  });

  assert.equal(results.length >= 2, true);
  const site = results.find((entry) => entry.rootPath === nextApp);
  const worker = results.find((entry) => entry.rootPath === pythonApp);
  assert.equal(site?.programmingLanguage, "typescript");
  assert.equal(site?.framework, "nextjs");
  assert.equal(site?.gitInitialized, true);
  assert.equal(worker?.programmingLanguage, "python");
});

test("discoverProjects skips noisy build directories", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "chipos-discovery-skip-"));
  const nodeModulesProject = path.join(root, "node_modules", "pkg");
  fs.mkdirSync(nodeModulesProject, { recursive: true });
  fs.writeFileSync(path.join(nodeModulesProject, "package.json"), JSON.stringify({ name: "pkg" }));

  const results = discoverProjects({
    roots: [root],
    maxDepth: 3,
    limit: 10,
  });

  assert.equal(results.length, 0);
});
