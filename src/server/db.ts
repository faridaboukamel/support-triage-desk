import { DatabaseSync } from 'node:sqlite'
import { loadArticles } from './data.ts'

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS articles (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    steps TEXT NOT NULL,            -- JSON array of strings
    note TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('open', 'escalated', 'resolved')),
    category TEXT NOT NULL,
    priority TEXT NOT NULL CHECK (priority IN ('urgent', 'high', 'normal', 'low')),
    article_id TEXT REFERENCES articles(id),
    quote TEXT,
    draft TEXT,
    escalation_reason TEXT,         -- stays set after the ticket is resolved, so the rate is honest
    engine TEXT NOT NULL,
    warning TEXT
  );

  -- Ticket history. Rows are only ever added.
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY,
    ticket_id INTEGER NOT NULL REFERENCES tickets(id),
    at TEXT NOT NULL,
    actor TEXT NOT NULL,
    type TEXT NOT NULL,
    detail TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS events_by_ticket ON events(ticket_id);
`

export type Db = DatabaseSync

/** Opens the database, creates missing tables and loads the help articles. Pass ':memory:' in tests. */
export function openDb(path: string): Db {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA journal_mode = WAL')
  db.exec(SCHEMA)
  const insert = db.prepare(
    `INSERT INTO articles (id, category, title, summary, steps, note) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET category = excluded.category, title = excluded.title,
       summary = excluded.summary, steps = excluded.steps, note = excluded.note`,
  )
  for (const a of loadArticles()) insert.run(a.id, a.category, a.title, a.summary, JSON.stringify(a.steps), a.note)
  return db
}

/** Runs a function in a transaction, so a ticket and its history can never disagree. */
export function transaction<T>(db: Db, work: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
