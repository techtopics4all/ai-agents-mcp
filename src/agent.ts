// An AI agent: Gemini decides which MCP tools to call, our code calls them.
import { GoogleGenAI } from "@google/genai";
import type { Content, FunctionDeclaration, Part } from "@google/genai";
import type { Client } from "@modelcontextprotocol/client";
import { createInterface } from "node:readline/promises";
import { connectToTasks, textOf } from "./client.ts";

const MODEL = process.env.GEMINI_MODEL ?? "gemini-3.8-flash";
const MAX_STEPS = 8;
type Approve = (tool: string, args: unknown) => Promise<boolean>;

export async function runAgent(
  client: Client,
  question: string,
  approve: Approve,
): Promise<string> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  // 1. Turn the server's MCP tools into function declarations for Gemini.
  const { tools } = await client.listTools();
  const declarations: FunctionDeclaration[] = tools.map((tool) => {
    const { $schema, ...parameters } = tool.inputSchema; // Gemini skips $schema
    return {
      name: tool.name,
      description: tool.description,
      parametersJsonSchema: parameters,
    };
  });
  const readOnly = new Set(
    tools.filter((tool) => tool.annotations?.readOnlyHint).map((t) => t.name),
  );

  // 2. Give the model its job, today's date and the database schema.
  const schema = await client.readResource({ uri: "tasks://schema" });
  const systemInstruction = [
    "You help a small team manage its tasks.",
    "Use the tools to look things up; never guess.",
    `Today is ${new Date().toISOString().slice(0, 10)}. Keep answers short.`,
    `The database schema:\n${textOf({ content: schema.contents })}`,
  ].join("\n");

  // 3. The agent loop: ask the model, run the tools it asks for, repeat.
  const history: Content[] = [{ role: "user", parts: [{ text: question }] }];
  for (let step = 1; step <= MAX_STEPS; step++) {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: history,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations: declarations }],
      },
    });
    const calls = response.functionCalls ?? [];
    if (calls.length === 0) return response.text ?? "(no answer)";

    history.push(response.candidates![0].content!);
    const results: Part[] = [];
    for (const call of calls) {
      const name = call.name!;
      const args = call.args ?? {};
      console.log(`  [step ${step}] ${name} ${JSON.stringify(args)}`);
      let output: string;
      if (!readOnly.has(name) && !(await approve(name, args))) {
        output = "The user said no. Do not try this action again.";
      } else {
        output = textOf(await client.callTool({ name, arguments: args }));
      }
      results.push({
        functionResponse: { id: call.id, name, response: { output } },
      });
    }
    history.push({ role: "user", parts: results });
  }
  return "I stopped after too many steps.";
}

// Ask a person in the terminal before any tool that changes data.
export async function askInTerminal(tool: string, args: unknown): Promise<boolean> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const ask = `  Allow ${tool} ${JSON.stringify(args)}? (y/n) `;
  const answer = await rl.question(ask);
  rl.close();
  return answer.trim().toLowerCase() === "y";
}

if (import.meta.main) {
  const question = process.argv.slice(2).join(" ") || "What is overdue?";
  const client = await connectToTasks();
  try {
    console.log(`You: ${question}`);
    console.log(`Agent: ${await runAgent(client, question, askInTerminal)}`);
  } finally {
    await client.close();
  }
}
