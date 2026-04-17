import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  PRIVATE_DIRECTORY_MODE,
  PRIVATE_FILE_MODE,
  appendPrivateFile,
  ensurePrivateDirectory,
  writePrivateFile,
} from "./file-permissions.js";

function tempPath(name: string): string {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), "chipos-permissions-")), name);
}

test("ensurePrivateDirectory creates a private runtime directory", () => {
  const dirPath = tempPath("runtime-state");

  ensurePrivateDirectory(dirPath);

  assert.equal(fs.existsSync(dirPath), true);
  assert.equal(fs.statSync(dirPath).mode & 0o777, PRIVATE_DIRECTORY_MODE);
});

test("writePrivateFile and appendPrivateFile keep runtime files private", () => {
  const dirPath = tempPath("runtime-state");
  const filePath = path.join(dirPath, "chipos-state.json");
  ensurePrivateDirectory(dirPath);

  writePrivateFile(filePath, "{\"ok\":true}\n");
  appendPrivateFile(filePath, "{\"next\":true}\n");

  assert.equal(fs.readFileSync(filePath, "utf8"), "{\"ok\":true}\n{\"next\":true}\n");
  assert.equal(fs.statSync(filePath).mode & 0o777, PRIVATE_FILE_MODE);
});
