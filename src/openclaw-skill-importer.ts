import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { ExternalSkillMetadata } from "./contracts.js";

export interface OpenClawSkillImportRequest {
  reference: string;
  packageId?: string;
  title?: string;
  summary?: string;
}

export interface OpenClawImportedSkill {
  packageId: string;
  title: string;
  summary: string;
  externalMetadata: ExternalSkillMetadata;
}

interface OpenClawLoadedSource {
  reference: string;
  documentation?: {
    path: string;
    content: string;
  };
  manifest?: {
    path: string;
    content: string;
  };
}

function nowIso(): string {
  return new Date().toISOString();
}

function isHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function allowedOpenClawImportHostsFromEnv(): string[] {
  const raw = process.env.CHIPOS_OPENCLAW_IMPORT_ALLOWED_HOSTS;
  if (!raw) return [];
  return raw
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

function hostMatchesAllowedPattern(hostname: string, pattern: string): boolean {
  if (!pattern) return false;
  if (pattern.startsWith("*.")) {
    const suffix = pattern.slice(1);
    return hostname.endsWith(suffix) && hostname.length > suffix.length;
  }
  return hostname === pattern;
}

function assertAllowedRemoteImportHost(reference: string): void {
  const allowedHosts = allowedOpenClawImportHostsFromEnv();
  if (!allowedHosts.length) {
    throw new Error(
      "Set CHIPOS_OPENCLAW_IMPORT_ALLOWED_HOSTS before importing remote OpenClaw skills over HTTP."
    );
  }
  const hostname = new URL(reference).hostname.toLowerCase();
  if (!allowedHosts.some((pattern) => hostMatchesAllowedPattern(hostname, pattern))) {
    throw new Error(`OpenClaw import host is not allowed: ${hostname}`);
  }
}

function splitLines(value: string): string[] {
  return value.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
}

function parseSimpleKeyValueBlock(content: string): Record<string, string | string[]> {
  const result: Record<string, string | string[]> = {};
  let activeListKey: string | null = null;
  for (const rawLine of splitLines(content)) {
    const line = rawLine.trimEnd();
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const listMatch = line.match(/^\s*-\s+(.*)$/);
    if (listMatch && activeListKey) {
      const existing = result[activeListKey];
      const nextValue = listMatch[1].trim().replace(/^['"]|['"]$/g, "");
      if (Array.isArray(existing)) {
        existing.push(nextValue);
      } else {
        result[activeListKey] = [nextValue];
      }
      continue;
    }
    const match = line.match(/^\s*([A-Za-z0-9_.-]+)\s*:\s*(.*)$/);
    if (!match) {
      activeListKey = null;
      continue;
    }
    const key = match[1].trim().toLowerCase();
    const rawValue = match[2].trim();
    if (!rawValue) {
      result[key] = [];
      activeListKey = key;
      continue;
    }
    activeListKey = null;
    const normalized = rawValue.replace(/^['"]|['"]$/g, "");
    if (normalized.includes(",")) {
      result[key] = normalized
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean);
      continue;
    }
    result[key] = normalized;
  }
  return result;
}

function parseFrontmatter(markdown: string): Record<string, string | string[]> {
  if (!markdown.startsWith("---\n")) return {};
  const end = markdown.indexOf("\n---\n", 4);
  if (end === -1) return {};
  return parseSimpleKeyValueBlock(markdown.slice(4, end));
}

function markdownBody(markdown: string): string {
  if (!markdown.startsWith("---\n")) return markdown;
  const end = markdown.indexOf("\n---\n", 4);
  if (end === -1) return markdown;
  return markdown.slice(end + 5);
}

function extractHeading(markdown: string): string | undefined {
  for (const line of splitLines(markdownBody(markdown))) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = trimmed.match(/^#\s+(.+)$/);
    if (match) return match[1].trim();
  }
  return undefined;
}

function extractFirstParagraph(markdown: string): string | undefined {
  const lines = splitLines(markdownBody(markdown));
  const paragraph: string[] = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (paragraph.length) break;
      continue;
    }
    if (/^#/.test(line) || /^\|/.test(line) || /^```/.test(line)) {
      if (paragraph.length) break;
      continue;
    }
    paragraph.push(line);
  }
  return paragraph.length ? paragraph.join(" ") : undefined;
}

function firstString(
  records: Array<Record<string, string | string[]>>,
  keys: string[]
): string | undefined {
  for (const record of records) {
    for (const key of keys) {
      const value = record[key];
      if (typeof value === "string" && value.trim()) return value.trim();
      if (Array.isArray(value) && value[0]?.trim()) return value[0].trim();
    }
  }
  return undefined;
}

function stringArray(
  records: Array<Record<string, string | string[]>>,
  keys: string[]
): string[] {
  for (const record of records) {
    for (const key of keys) {
      const value = record[key];
      if (typeof value === "string" && value.trim()) {
        return value
          .split(",")
          .map((entry) => entry.trim())
          .filter(Boolean);
      }
      if (Array.isArray(value)) {
        return value.map((entry) => entry.trim()).filter(Boolean);
      }
    }
  }
  return [];
}

function slugify(value: string): string {
  const normalized = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return normalized || "openclaw_skill";
}

function sourceDigest(input: OpenClawLoadedSource): string {
  return crypto
    .createHash("sha256")
    .update(input.reference)
    .update(input.documentation?.content || "")
    .update(input.manifest?.content || "")
    .digest("hex");
}

function detectManifestFormat(input: OpenClawLoadedSource): ExternalSkillMetadata["manifestFormat"] {
  if (input.documentation && input.manifest) return "hybrid";
  if (input.manifest) return "manifest_yaml";
  return "skill_markdown";
}

function parseOpenClawLoadedSource(input: OpenClawLoadedSource, request: OpenClawSkillImportRequest): OpenClawImportedSkill {
  const frontmatter = input.documentation ? parseFrontmatter(input.documentation.content) : {};
  const manifest = input.manifest ? parseSimpleKeyValueBlock(input.manifest.content) : {};
  const records = [frontmatter, manifest];
  const title =
    request.title ||
    firstString(records, ["name", "title", "skill", "skill_name"]) ||
    (input.documentation ? extractHeading(input.documentation.content) : undefined) ||
    "Imported OpenClaw skill";
  const summary =
    request.summary ||
    firstString(records, ["description", "summary", "purpose"]) ||
    (input.documentation ? extractFirstParagraph(input.documentation.content) : undefined) ||
    "Imported OpenClaw-compatible skill metadata for later founder review.";
  const packageId = request.packageId || `openclaw_${slugify(title)}`;
  const version = firstString(records, ["version"]);
  const entrypoint = firstString(records, ["entrypoint", "main", "run", "command"]);
  const requiredPermissions = stringArray(records, [
    "required_permissions",
    "required-permissions",
    "permissions",
    "allowed_tools",
    "allowed-tools",
  ]);
  return {
    packageId,
    title,
    summary,
    externalMetadata: {
      ecosystem: "openclaw",
      sourceReference: input.reference,
      manifestFormat: detectManifestFormat(input),
      runtimeStatus: "adapter_required",
      adapterReviewStatus: "pending",
      sourceDigest: sourceDigest(input),
      importedAt: nowIso(),
      version,
      entrypoint,
      manifestPath: input.manifest?.path,
      documentationPath: input.documentation?.path,
      requiredPermissions: requiredPermissions.length ? requiredPermissions : undefined,
    },
  };
}

async function loadLocalSource(reference: string): Promise<OpenClawLoadedSource> {
  const resolved = path.resolve(reference);
  const stat = fs.statSync(resolved);
  if (stat.isDirectory()) {
    const skillDocs = ["SKILL.md", "skill.md", "README.md"]
      .map((entry) => path.join(resolved, entry))
      .find((entry) => fs.existsSync(entry));
    const manifest = ["manifest.yaml", "manifest.yml", "skill.yaml", "skill.yml"]
      .map((entry) => path.join(resolved, entry))
      .find((entry) => fs.existsSync(entry));
    if (!skillDocs && !manifest) {
      throw new Error("OpenClaw import requires SKILL.md or manifest.yaml in the referenced directory.");
    }
    return {
      reference: resolved,
      documentation: skillDocs
        ? {
            path: skillDocs,
            content: fs.readFileSync(skillDocs, "utf8"),
          }
        : undefined,
      manifest: manifest
        ? {
            path: manifest,
            content: fs.readFileSync(manifest, "utf8"),
          }
        : undefined,
    };
  }

  const basename = path.basename(resolved).toLowerCase();
  const content = fs.readFileSync(resolved, "utf8");
  return {
    reference: resolved,
    documentation: basename.endsWith(".md")
      ? {
          path: resolved,
          content,
        }
      : undefined,
    manifest: basename.endsWith(".yaml") || basename.endsWith(".yml")
      ? {
          path: resolved,
          content,
        }
      : undefined,
  };
}

async function loadRemoteSource(reference: string, fetchImpl: typeof fetch): Promise<OpenClawLoadedSource> {
  assertAllowedRemoteImportHost(reference);
  const response = await fetchImpl(reference, {
    headers: {
      accept: "text/plain, text/markdown, text/yaml, application/x-yaml, text/x-yaml",
    },
  });
  if (!response.ok) {
    throw new Error(`OpenClaw import failed to download source: HTTP ${response.status}.`);
  }
  const content = await response.text();
  const url = new URL(reference);
  const pathname = url.pathname.toLowerCase();
  return {
    reference,
    documentation: pathname.endsWith(".md")
      ? {
          path: reference,
          content,
        }
      : undefined,
    manifest: pathname.endsWith(".yaml") || pathname.endsWith(".yml")
      ? {
          path: reference,
          content,
        }
      : undefined,
  };
}

export async function importOpenClawSkill(
  request: OpenClawSkillImportRequest,
  fetchImpl: typeof fetch = fetch
): Promise<OpenClawImportedSkill> {
  const reference = request.reference.trim();
  if (!reference) {
    throw new Error("OpenClaw import requires a reference.");
  }

  const loaded = isHttpsUrl(reference)
    ? await loadRemoteSource(reference, fetchImpl)
    : await loadLocalSource(reference);

  if (!loaded.documentation && !loaded.manifest) {
    throw new Error("OpenClaw import did not find supported skill metadata.");
  }

  return parseOpenClawLoadedSource(loaded, request);
}
