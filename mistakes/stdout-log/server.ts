// MISTAKE: console.log writes to stdout, the channel for MCP messages.
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import * as z from "zod/v4";
import { openDb } from "../../src/db.ts";

const db = openDb();

serveStdio(() => {
  const server = new McpServer({ name: "tasks", version: "0.1.0" });

  server.registerTool("list_tasks", {
    description: "List tasks, optionally only those with one status.",
    inputSchema: z.object({
      status: z.enum(["todo", "in_progress", "done"]).optional(),
    }),
  }, async ({ status }) => {
    console.log("list_tasks called with status:", status);   // <- the bug
    const sql = "SELECT id, title, assignee, status, due FROM tasks";
    const rows = status
      ? db.prepare(sql + " WHERE status = ?").all(status)
      : db.prepare(sql).all();
    return { content: [{ type: "text", text: JSON.stringify(rows, null, 2) }] };
  });

  return server;
});
console.log("tasks server is running");   // <- the same bug
