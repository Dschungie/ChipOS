import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { ProjectDiscoveryCandidate } from "./contracts.js";

const DEFAULT_DISCOVERY_ROOTS = ["/srv", "/opt", "/var/www", "/home"];
const DEFAULT_MAX_DEPTH = 3;
const DEFAULT_MAX_CANDIDATES = 20;
const SKIP_DIRS = new Set([
  ".git",
  "node_modules",
  "vendor",
  "dist",
  "build",
  ".next",
  ".nuxt",
  ".cache",
  "__pycache__",
  "tmp",
  "temp",
]);

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(16).toString("hex")}`;
}

function cleanRoots(value: string[] | undefined): string[] {
  const roots = (value && value.length ? value : DEFAULT_DISCOVERY_ROOTS)
    .map((entry) => path.resolve(String(entry || "").trim()))
    .filter(Boolean);
  return Array.from(new Set(roots));
}

function detectLanguage(entries: Set<string>): string | undefined {
  if (entries.has("package.json")) return "typescript";
  if (entries.has("pyproject.toml") || entries.has("requirements.txt")) return "python";
  if (entries.has("composer.json")) return "php";
  if (entries.has("go.mod")) return "go";
  if (entries.has("Cargo.toml")) return "rust";
  return undefined;
}

function detectFramework(rootPath: string, entries: Set<string>): string | undefined {
  if (!entries.has("package.json")) return undefined;
  try {
    const raw = fs.readFileSync(path.join(rootPath, "package.json"), "utf8");
    const parsed = JSON.parse(raw) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const deps = {
      ...(parsed.dependencies || {}),
      ...(parsed.devDependencies || {}),
    };
    if (deps.next) return "nextjs";
    if (deps.react) return "react";
    if (deps.vue) return "vue";
    if (deps.svelte) return "svelte";
    if (deps.express) return "express";
    if (deps.nestjs || deps["@nestjs/core"]) return "nestjs";
  } catch {
    return undefined;
  }
  return undefined;
}

function buildCandidate(rootPath: string, entries: Set<string>): ProjectDiscoveryCandidate | null {
  const evidence: string[] = [];
  const gitInitialized = entries.has(".git");
  if (gitInitialized) evidence.push(".git");
  for (const file of ["package.json", "pyproject.toml", "requirements.txt", "composer.json", "go.mod", "Cargo.toml"]) {
    if (entries.has(file)) evidence.push(file);
  }
  if (!evidence.length) return null;

  let confidence = 0.45;
  if (gitInitialized) confidence += 0.2;
  if (entries.has("package.json")) confidence += 0.2;
  if (entries.has("pyproject.toml") || entries.has("requirements.txt")) confidence += 0.15;
  if (entries.has("composer.json") || entries.has("go.mod") || entries.has("Cargo.toml")) confidence += 0.15;
  confidence = Math.min(confidence, 0.98);

  return {
    candidateId: makeId("project_candidate"),
    rootPath,
    label: path.basename(rootPath),
    source: "server_existing",
    programmingLanguage: detectLanguage(entries),
    framework: detectFramework(rootPath, entries),
    gitInitialized,
    confidence,
    evidence,
  };
}

export interface ProjectDiscoveryOptions {
  roots?: string[];
  maxDepth?: number;
  limit?: number;
}

export function discoverProjects(options: ProjectDiscoveryOptions = {}): ProjectDiscoveryCandidate[] {
  const roots = cleanRoots(options.roots);
  const maxDepth = Number.isFinite(options.maxDepth) ? Math.max(1, Number(options.maxDepth)) : DEFAULT_MAX_DEPTH;
  const limit = Number.isFinite(options.limit) ? Math.max(1, Number(options.limit)) : DEFAULT_MAX_CANDIDATES;
  const candidates: ProjectDiscoveryCandidate[] = [];
  const seen = new Set<string>();

  function visit(currentPath: string, depth: number): void {
    if (candidates.length >= limit) return;
    if (depth > maxDepth) return;
    if (seen.has(currentPath)) return;
    seen.add(currentPath);

    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(currentPath, { withFileTypes: true });
    } catch {
      return;
    }

    const names = new Set(entries.map((entry) => entry.name));
    const candidate = buildCandidate(currentPath, names);
    if (candidate) {
      candidates.push(candidate);
      if (candidates.length >= limit) return;
    }

    for (const entry of entries) {
      if (candidates.length >= limit) return;
      if (!entry.isDirectory()) continue;
      if (SKIP_DIRS.has(entry.name)) continue;
      if (entry.name.startsWith(".") && entry.name !== ".git") continue;
      visit(path.join(currentPath, entry.name), depth + 1);
    }
  }

  for (const root of roots) {
    if (candidates.length >= limit) break;
    if (!fs.existsSync(root)) continue;
    visit(root, 0);
  }

  return candidates
    .sort((left, right) => {
      if (right.confidence !== left.confidence) return right.confidence - left.confidence;
      return left.rootPath.localeCompare(right.rootPath);
    })
    .slice(0, limit);
}
