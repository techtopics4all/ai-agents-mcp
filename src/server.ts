// An MCP server that lets AI agents read and update a task database.
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import * as z from "zod/v4";
import { DB_PATH, SCHEMA, inDays, openDb } from "./db.ts";

// Every tool answers with text: here, the data as pretty-printed JSON.
function reply(data: unknown) {
  const text = JSON.stringify(data, null, 2);
  return { content: [{ type: "text" as const, text }] };
}
function fail(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

export function createServer(path = DB_PATH): McpServer {
  const db = openDb(path);            // reads and writes
  const readDb = openDb(path, true);  // read only: for SQL the AI writes
  const getTask = db.prepare("SELECT * FROM tasks WHERE id = ?");

  const server = new McpServer(
    { name: "tasks", version: "1.0.0" },
    { instructions: "Team task tracker. Read tasks://schema before writing SQL." }
  );

  server.registerTool("list_tasks", {
    title: "List tasks",
    description:
      "List tasks, filtered by status, assignee or project. Sorted by due date.",
    inputSchema: z.object({
      status: z.enum(["todo", "in_progress", "done"]).optional(),
      assignee: z.string().optional().describe("First name, like Asha"),
      project: z.string().optional().describe("Website, Mobile app or Billing"),
      limit: z.number().int().min(1).max(50).default(20),
    }),
    annotations: { readOnlyHint: true },
  }, async ({ status, assignee, project, limit }) => {
    const rows = db.prepare(`SELECT * FROM tasks
      WHERE (:status IS NULL OR status = :status)
        AND (:assignee IS NULL OR assignee = :assignee COLLATE NOCASE)
        AND (:project IS NULL OR project = :project COLLATE NOCASE)
      ORDER BY due LIMIT :limit`)
      .all({
        status: status ?? null,
        assignee: assignee ?? null,
        project: project ?? null,
        limit,
      });
    return reply(rows);
  });

  server.registerTool("overdue_tasks", {
    title: "Overdue tasks",
    description: "Tasks not done whose due date has passed, most late first.",
    annotations: { readOnlyHint: true },
  }, async () => {
    const rows = db.prepare(`SELECT *,
        CAST(julianday(:today) - julianday(due) AS INTEGER) AS days_late
      FROM tasks WHERE status != 'done' AND due < :today
      ORDER BY due`).all({ today: inDays(0) });
    return reply(rows);
  });

  server.registerTool("get_task", {
    title: "Get one task",
    description: "Get one task by its id.",
    inputSchema: z.object({ id: z.number().int() }),
    annotations: { readOnlyHint: true },
  }, async ({ id }) => {
    const task = getTask.get(id);
    return task ? reply(task) : fail(`No task with id ${id}.`);
  });

  server.registerTool("run_sql", {
    title: "Run a read-only SQL query",
    description:
      "Run one SQLite SELECT query on the tasks table, for counts and reports.",
    inputSchema: z.object({ sql: z.string().describe("One SELECT statement") }),
    annotations: { readOnlyHint: true },
  }, async ({ sql }) => {
    try {
      const rows = readDb.prepare(sql).all();
      return reply(rows.slice(0, 100));
    } catch (error) {
      return fail(`SQL error: ${(error as Error).message}`);
    }
  });

  server.registerTool("add_task", {
    title: "Add a task",
    description: "Create a new task. Returns the saved task.",
    inputSchema: z.object({
      title: z.string().min(3),
      project: z.string(),
      assignee: z.string(),
      priority: z.enum(["low", "medium", "high"]).default("medium"),
      due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("Due date, YYYY-MM-DD"),
    }),
    annotations: { readOnlyHint: false },
  }, async ({ title, project, assignee, priority, due }) => {
    const { lastInsertRowid } = db
      .prepare(`INSERT INTO tasks (title, project, assignee, priority, due)
                VALUES (?, ?, ?, ?, ?)`)
      .run(title, project, assignee, priority, due);
    return reply(getTask.get(lastInsertRowid));
  });

  server.registerTool("complete_task", {
    title: "Complete a task",
    description: "Mark a task as done.",
    inputSchema: z.object({ id: z.number().int() }),
    annotations: { readOnlyHint: false, idempotentHint: true },
  }, async ({ id }) => {
    const { changes } = db
      .prepare("UPDATE tasks SET status = 'done' WHERE id = ?")
      .run(id);
    return changes ? reply(getTask.get(id)) : fail(`No task with id ${id}.`);
  });

  server.registerResource("schema", "tasks://schema", {
    title: "Database schema",
    description: "The CREATE TABLE statement for the tasks table",
    mimeType: "text/plain",
  }, async (uri) => ({ contents: [{ uri: uri.href, text: SCHEMA }] }));

  return server;
}

// Run as a stdio server when started directly: node src/server.ts
if (import.meta.main) {
  serveStdio(() => createServer());
  console.error("tasks MCP server is running on stdio");
}
