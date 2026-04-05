import fs from "node:fs";
import path from "node:path";
import type { AuditEvent } from "./contracts.js";

function resolveDataDir(rootDir = path.join(process.cwd(), "runtime-state")): string {
  return process.env.CHIPOS_DATA_DIR?.trim() || rootDir;
}

export class AuditJournalStore {
  private readonly filePath: string;

  constructor(rootDir = path.join(process.cwd(), "runtime-state")) {
    const effectiveRootDir = resolveDataDir(rootDir);
    this.filePath = path.join(effectiveRootDir, "chipos-audit.jsonl");
    fs.mkdirSync(effectiveRootDir, { recursive: true });
  }

  load(): AuditEvent[] {
    if (!fs.existsSync(this.filePath)) return [];
    try {
      const raw = fs.readFileSync(this.filePath, "utf8");
      return raw
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => JSON.parse(line) as AuditEvent);
    } catch {
      return [];
    }
  }

  append(event: AuditEvent): void {
    fs.appendFileSync(this.filePath, `${JSON.stringify(event)}\n`);
  }

  replace(events: AuditEvent[]): void {
    const payload = events.map((event) => JSON.stringify(event)).join("\n");
    fs.writeFileSync(this.filePath, payload ? `${payload}\n` : "");
  }
}
