// A tiny MCP client: start the server, list its tools, call two of them.
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { join } from "node:path";

export async function connectToTasks(): Promise<Client> {
  const client = new Client({ name: "tasks-client", version: "1.0.0" });
  const server = join(import.meta.dirname, "server.ts");
  const transport = new StdioClientTransport({
    command: process.execPath, // the same node that runs this file
    args: [server],
  });
  await client.connect(transport);
  return client;
}

// The text inside a tool result.
export function textOf(result: { content?: unknown }): string {
  const blocks = (result.content ?? []) as { type: string; text?: string }[];
  return blocks.map((block) => block.text ?? `[${block.type}]`).join("\n");
}

if (import.meta.main) {
  const client = await connectToTasks();
  const { tools } = await client.listTools();
  console.log("Tools:", tools.map((tool) => tool.name).join(", "));

  const result = await client.callTool({ name: "overdue_tasks", arguments: {} });
  type Late = { title: string; assignee: string; days_late: number };
  const overdue = JSON.parse(textOf(result)) as Late[];
  for (const task of overdue) {
    const days = task.days_late === 1 ? "1 day" : `${task.days_late} days`;
    console.log(`  ${days} late: ${task.title} (${task.assignee})`);
  }

  const missing = await client.callTool({
    name: "get_task",
    arguments: { id: 99 },
  });
  console.log("isError:", missing.isError, "-", textOf(missing));
  await client.close();
}
