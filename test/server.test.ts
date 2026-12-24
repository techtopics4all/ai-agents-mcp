// Tests: a real MCP client talks to the server, in memory, with a fresh database.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createServer } from "../src/server.ts";
import { textOf } from "../src/client.ts";

const client = new Client({ name: "test-client", version: "1.0.0" });

before(async () => {
  const dbPath = join(mkdtempSync(join(tmpdir(), "tasks-")), "test.db");
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createServer(dbPath).connect(serverSide);
  await client.connect(clientSide);
});
after(() => client.close());

async function call(name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  return { isError: result.isError === true, text: textOf(result) };
}

test("lists all six tools", async () => {
  const { tools } = await client.listTools();
  assert.equal(tools.length, 6);
});

test("filters tasks by assignee", async () => {
  const tasks = JSON.parse((await call("list_tasks", { assignee: "ben" })).text);
  assert.ok(tasks.length > 0);
  assert.ok(tasks.every((task: { assignee: string }) => task.assignee === "Ben"));
});

test("overdue tasks are late and not done", async () => {
  const tasks = JSON.parse((await call("overdue_tasks")).text);
  assert.equal(tasks.length, 4);
  for (const task of tasks) {
    assert.notEqual(task.status, "done");
    assert.ok(task.days_late > 0);
  }
});

test("run_sql cannot change data", async () => {
  const result = await call("run_sql", { sql: "DELETE FROM tasks" });
  assert.equal(result.isError, true);
  assert.match(result.text, /readonly/);
});

test("add_task rejects a bad date", async () => {
  const result = await call("add_task", {
    title: "Test it",
    project: "Website",
    assignee: "Asha",
    due: "next Friday",
  });
  assert.equal(result.isError, true);
});

test("complete_task marks a task as done", async () => {
  const task = JSON.parse((await call("complete_task", { id: 6 })).text);
  assert.equal(task.status, "done");
});
