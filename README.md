# AI Agents & MCP: a live project in TypeScript

Code for the Coder World video **"AI Agents & MCP Explained in 60 Minutes | Live Project"**.

You build:

- **`src/db.ts`**: a task database (SQLite, built into Node) with 14 sample tasks.
- **`src/server.ts`**: an MCP server with 6 tools (`list_tasks`, `overdue_tasks`, `get_task`, `run_sql`, `add_task`, `complete_task`) and 1 resource (`tasks://schema`).
- **`src/client.ts`**: a small MCP client that starts the server and calls tools.
- **`src/agent.ts`**: an AI agent. Gemini decides which tools to call, our code calls them, and a person approves every change.
- **`src/demo.ts`**: runs the agent on three questions.
- **`test/server.test.ts`**: 6 automated tests that talk to the server over MCP, in memory.

Also: `steps/01-first-tool/` (the first one-tool server) and `mistakes/stdout-log/` (why a stdio server must never use `console.log`).

## Requirements

- Node.js 26 (runs `.ts` files directly and includes `node:sqlite`)
- A Gemini API key for the agent part (free from Google AI Studio)

Tested with Node 26.15.1, TypeScript 7.1.2, `@modelcontextprotocol/server` and `@modelcontextprotocol/client` 2.6.0 (MCP TypeScript SDK v2), `@google/genai` 3.12.0.

## Run it

```bash
npm install
npm run check          # type check (tsc)
npm run client         # start the server, list tools, call two of them
npm test               # 6 tests
npm run inspect        # open the MCP Inspector in your browser
```

The Inspector also has a command line mode:

```bash
npx @modelcontextprotocol/inspector --cli node src/server.ts --method tools/list
npx @modelcontextprotocol/inspector --cli node src/server.ts --method tools/call --tool-name overdue_tasks
```

The agent needs your Gemini key in an environment variable. Never put the key in code or commit it.

```bash
export GEMINI_API_KEY=your-key            # Windows PowerShell: $env:GEMINI_API_KEY="your-key"
npm run agent -- "What is overdue right now?"
npm run demo
```

The model defaults to `gemini-3.8-flash`. Set `GEMINI_MODEL` to use another one.

The database file is created in `data/tasks.db` on the first run, with due dates around today. Delete the `data` folder to start again.

## Use the server in an AI app

Every MCP host starts the same command: `node /full/path/to/ai-agents-mcp/src/server.ts`. Use the full path.

- Claude Desktop: see `examples/claude_desktop_config.json`.
- VS Code (agent mode): see `examples/vscode-mcp.json` (goes in `.vscode/mcp.json`).

Each app's docs have the exact steps.

## Safety, built in

- `run_sql` uses a **read-only** database connection, so the AI can't change data with SQL.
- Every tool input is checked with a Zod schema before the handler runs.
- Tools that change data are marked `readOnlyHint: false`, and the agent asks a person first.
- The agent stops after 8 steps.
- Logs go to stderr (`console.error`), because stdout carries the MCP messages.
