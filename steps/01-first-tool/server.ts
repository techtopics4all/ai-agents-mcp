// Step 1: an MCP server with just one tool.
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
    const sql = "SELECT id, title, assignee, status, due FROM tasks";
    const rows = status
      ? db.prepare(sql + " WHERE status = ?").all(status)
      : db.prepare(sql).all();
    return { content: [{ type: "text", text: JSON.stringify(rows, null, 2) }] };
  });

  return server;
});
console.error("tasks server (step 1) is running on stdio");
