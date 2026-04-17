import { spawn } from "node:child_process";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { startBootstrapInstallerHttpServer } from "./bootstrap-installer-http.js";

interface InstallerAutoOptions {
  host?: string;
  port?: number;
  open: boolean;
}

function parseCliArgs(argv: string[]): InstallerAutoOptions {
  let host: string | undefined;
  let port: number | undefined;
  let open = true;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--host") {
      host = argv[index + 1] || undefined;
      index += 1;
      continue;
    }
    if (arg === "--port") {
      const parsed = Number(argv[index + 1] || "");
      port = Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : undefined;
      index += 1;
      continue;
    }
    if (arg === "--no-open") {
      open = false;
      continue;
    }
    if (arg === "--open") {
      open = true;
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      process.stdout.write(
        [
          "Usage:",
          "  npm run installer:auto",
          "  npm run installer:auto -- --host 127.0.0.1 --port 4330",
          "  npm run installer:auto -- --no-open",
        ].join("\n") + "\n"
      );
      process.exit(0);
    }
  }

  return { host, port, open };
}

function buildInstallerUrl(address: string | null, host?: string, port?: number): string {
  if (address) return address;
  const resolvedHost = host || "127.0.0.1";
  const resolvedPort = port || 4330;
  return `http://${resolvedHost}:${resolvedPort}`;
}

function openBrowser(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const platform = process.platform;
    let command: string;
    let args: string[];
    if (platform === "darwin") {
      command = "open";
      args = [url];
    } else if (platform === "win32") {
      command = "cmd";
      args = ["/c", "start", "", url];
    } else {
      command = "xdg-open";
      args = [url];
    }
    const child = spawn(command, args, { stdio: "ignore", detached: true });
    child.on("error", () => resolve(false));
    child.unref();
    resolve(true);
  });
}

function isMainModule(): boolean {
  if (!process.argv[1]) return false;
  return import.meta.url === pathToFileURL(process.argv[1]).href;
}

async function main(): Promise<void> {
  const options = parseCliArgs(process.argv.slice(2));
  const server = await startBootstrapInstallerHttpServer({
    host: options.host,
    port: options.port,
  });
  const address = server.address();
  const url =
    address && typeof address !== "string"
      ? `http://${address.address}:${address.port}`
      : buildInstallerUrl(null, options.host, options.port);

  process.stdout.write(`ChipOS installer running at ${url}\n`);
  process.stdout.write("Press Ctrl+C to stop.\n");

  if (options.open) {
    const opened = await openBrowser(url);
    if (!opened) {
      process.stdout.write("Open the URL above in your browser.\n");
    }
  }

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

if (isMainModule()) {
  void main();
}
