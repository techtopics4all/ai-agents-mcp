// The task database: one SQLite file with one table, filled with sample tasks.
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

export const DB_PATH =
  process.env.TASKS_DB ?? join(import.meta.dirname, "..", "data", "tasks.db");

export const SCHEMA = `CREATE TABLE IF NOT EXISTS tasks (
  id       INTEGER PRIMARY KEY,
  title    TEXT NOT NULL,
  project  TEXT NOT NULL,
  assignee TEXT NOT NULL,
  status   TEXT NOT NULL DEFAULT 'todo'
           CHECK (status IN ('todo', 'in_progress', 'done')),
  priority TEXT NOT NULL DEFAULT 'medium'
           CHECK (priority IN ('low', 'medium', 'high')),
  due      TEXT NOT NULL  -- a date like 2026-12-24
)`;

// A date as text, a number of days from today: inDays(-2) is two days ago.
export function inDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

export function openDb(path = DB_PATH, readOnly = false): DatabaseSync {
  if (readOnly) return new DatabaseSync(path, { readOnly: true });
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(SCHEMA);
  const { count } = db.prepare("SELECT COUNT(*) AS count FROM tasks")
    .get() as { count: number };
  if (count === 0) seed(db);
  return db;
}

function seed(db: DatabaseSync): void {
  const insert = db.prepare(
    "INSERT INTO tasks (title, project, assignee, status, priority, due)" +
      " VALUES (?, ?, ?, ?, ?, ?)"
  );
  const tasks: [string, string, string, string, string, number][] = [
    ["Design the new home page", "Website", "Asha", "done", "medium", -6],
    ["Fix broken links in the footer", "Website", "Ben", "todo", "low", -3],
    ["Write the pricing page copy", "Website", "Asha", "in_progress", "high", -1],
    ["Add dark mode", "Website", "Chen", "todo", "medium", 9],
    ["Set up push notifications", "Mobile app", "Diego", "in_progress", "high", -2],
    ["Fix the login timeout bug", "Mobile app", "Chen", "todo", "high", 1],
    ["Add an offline mode", "Mobile app", "Diego", "todo", "medium", 12],
    ["Prepare the app store screenshots", "Mobile app", "Asha", "todo", "low", 5],
    ["Update the privacy policy", "Mobile app", "Ben", "done", "medium", -4],
    ["Send December invoices", "Billing", "Ben", "todo", "high", -5],
    ["Add annual plans", "Billing", "Chen", "in_progress", "medium", 3],
    ["Retry failed card payments", "Billing", "Diego", "todo", "high", 2],
    ["Export reports to CSV", "Billing", "Ben", "todo", "low", 14],
    ["Write the release notes", "Mobile app", "Asha", "todo", "medium", 7],
  ];
  for (const [title, project, assignee, status, priority, days] of tasks) {
    insert.run(title, project, assignee, status, priority, inDays(days));
  }
}
