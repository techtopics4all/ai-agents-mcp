// Connects to the broken server and calls its tool, printing any client errors.
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { join } from "node:path";

const client = new Client({ name: "check", version: "1.0.0" });
client.onerror = (error) => console.error("Client error:", error.message);
const server = join(import.meta.dirname, "server.ts");
await client.connect(new StdioClientTransport({ command: process.execPath, args: [server] }));
const result = await client.callTool({ name: "list_tasks", arguments: { status: "in_progress" } });
console.log("Got", JSON.parse((result.content as { text: string }[])[0].text).length, "tasks");
await client.close();
