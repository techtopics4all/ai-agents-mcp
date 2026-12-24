// Runs the agent on three questions, one after another, and prints everything.
import { connectToTasks } from "./client.ts";
import { runAgent } from "./agent.ts";

const questions = [
  "What is overdue right now, and who should I talk to first?",
  "How many open tasks does each person have? Who has the most high priority work?",
  "Chen will fix the login timeout bug today. Mark it as done, then add " +
    "a high priority task for Chen to write a test for it, due in 2 days.",
];

const client = await connectToTasks();
try {
  for (const question of questions) {
    console.log(`\nYou: ${question}`);
    const answer = await runAgent(client, question, async (tool, args) => {
      console.log(`  Allow ${tool} ${JSON.stringify(args)}? yes (demo)`);
      return true;
    });
    console.log(`Agent: ${answer}`);
  }
} finally {
  await client.close();
}
