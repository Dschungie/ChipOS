import process from "node:process";
import { runBootstrapInstallerCli } from "./bootstrap-installer-cli.js";

function renderBootstrapUsage(): string {
  return [
    "Usage:",
    "  npm run bootstrap -- --example",
    "  npm run bootstrap -- --config ./installer.json",
    "  npm run bootstrap -- --config ./installer.json --run",
    "  npm run bootstrap -- --config ./installer.json --run --transport ssh",
    "  npm run bootstrap -- --config ./installer.json --resume",
    "  npm run bootstrap -- --config ./installer.json --report-json",
    "",
    "This is the AI-first deployment alias for the deterministic ChipOS foundation bootstrap.",
    "It reuses the existing bootstrap implementation under the current installer tooling.",
  ].join("\n");
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  if (argv.includes("--help") || argv.includes("-h")) {
    process.stdout.write(renderBootstrapUsage() + "\n");
    return;
  }
  await runBootstrapInstallerCli(argv);
}

void main().catch((error) => {
  const message =
    error instanceof Error && error.message
      ? error.message
      : "Unexpected ChipOS bootstrap CLI error.";
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
