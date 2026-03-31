import http from "node:http";
import { ChipKernel } from "./kernel.js";
import type { TaskRequest } from "./contracts.js";

const kernel = new ChipKernel();

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body, null, 2));
}

function readJson(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://127.0.0.1");

  if (req.method === "GET" && url.pathname === "/health") {
    return sendJson(res, 200, { ok: true, service: "ChipOS", version: "0.1.0" });
  }

  if (req.method === "GET" && url.pathname === "/registry") {
    return sendJson(res, 200, kernel.getRegistry());
  }

  if (req.method === "GET" && url.pathname.startsWith("/memory/")) {
    const companyId = url.pathname.split("/")[2];
    return sendJson(res, 200, kernel.getMemory(companyId));
  }

  if (req.method === "POST" && url.pathname.startsWith("/memory/")) {
    const companyId = url.pathname.split("/")[2];
    const payload = (await readJson(req)) as Record<string, unknown>;
    const created = kernel.addMemory(companyId, {
      domain: String(payload.domain || "workspace") as never,
      companyId,
      workspaceId: payload.workspaceId ? String(payload.workspaceId) : undefined,
      actorId: payload.actorId ? String(payload.actorId) : undefined,
      relationshipId: payload.relationshipId ? String(payload.relationshipId) : undefined,
      workflowId: payload.workflowId ? String(payload.workflowId) : undefined,
      title: String(payload.title || "Untitled memory"),
      body: String(payload.body || ""),
      tags: Array.isArray(payload.tags) ? payload.tags.map(String) : [],
      glyphs: Array.isArray(payload.glyphs) ? (payload.glyphs as never[]) : [],
      confidence: Number(payload.confidence || 0.8),
    });
    return sendJson(res, 201, created);
  }

  if (req.method === "POST" && url.pathname === "/tasks") {
    try {
      const payload = (await readJson(req)) as TaskRequest;
      const task = await kernel.handleTask(payload);
      return sendJson(res, 201, task);
    } catch (error) {
      return sendJson(res, 400, { error: error instanceof Error ? error.message : "Invalid task payload" });
    }
  }

  if (req.method === "GET" && url.pathname.startsWith("/tasks/")) {
    const taskId = url.pathname.split("/")[2];
    const task = kernel.getTask(taskId);
    return task ? sendJson(res, 200, task) : sendJson(res, 404, { error: "Task not found" });
  }

  return sendJson(res, 404, { error: "Not found" });
});

const port = Number(process.env.PORT || 4321);
server.listen(port, () => {
  console.log(`ChipOS listening on http://127.0.0.1:${port}`);
});
