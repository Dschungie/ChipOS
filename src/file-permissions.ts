import fs from "node:fs";

export const PRIVATE_DIRECTORY_MODE = 0o700;
export const PRIVATE_FILE_MODE = 0o600;

function applyMode(targetPath: string, mode: number): void {
  try {
    fs.chmodSync(targetPath, mode);
  } catch {
    // Best effort only. ChipOS still runs on filesystems that do not expose POSIX modes.
  }
}

export function ensurePrivateDirectory(dirPath: string): void {
  fs.mkdirSync(dirPath, { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
  applyMode(dirPath, PRIVATE_DIRECTORY_MODE);
}

export function writePrivateFile(filePath: string, payload: string): void {
  fs.writeFileSync(filePath, payload, { mode: PRIVATE_FILE_MODE });
  applyMode(filePath, PRIVATE_FILE_MODE);
}

export function appendPrivateFile(filePath: string, payload: string): void {
  fs.appendFileSync(filePath, payload, { mode: PRIVATE_FILE_MODE });
  applyMode(filePath, PRIVATE_FILE_MODE);
}
