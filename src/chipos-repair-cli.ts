import process from "node:process";
import { runBootstrapInstallerCli } from "./bootstrap-installer-cli.js";

function renderRepairUsage(): string {
  return [
    "Usage:",
    "  npm run repair -- --config ./installer.json --state-file ./runtime-state/chipos-bootstrap-installer.json",
    "  npm run repair -- --config ./installer.json --state-file ./runtime-state/chipos-bootstrap-installer.json --transport ssh",
    "  npm run repair -- --config ./installer.json --state-file ./runtime-state/chipos-bootstrap-installer.json --report-json",
    "",
    "ChipOS repair resumes an existing deterministic bootstrap checkpoint.",
    "It adds --run and --resume automatically.",
  ].join("\n");
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  if (argv.includes("--help") || argv.includes("-h")) {
    process.stdout.write(renderRepairUsage() + "\n");
    return;
  }
  const merged = [...argv];
  if (!merged.includes("--run")) merged.push("--run");
  if (!merged.includes("--resume")) merged.push("--resume");
  await runBootstrapInstallerCli(merged);
}

void main().catch((error) => {
  const message =
    error instanceof Error && error.message
      ? error.message
      : "Unexpected ChipOS repair CLI error.";
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
