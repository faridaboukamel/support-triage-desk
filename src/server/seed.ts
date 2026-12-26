import { loadSeedTickets } from './data.ts'
import { openDb, type Db } from './db.ts'
import { createSearch } from './search.ts'
import { createTicketStore } from './tickets.ts'
import { triage } from './triage.ts'

/** Adds the 60 sample tickets. Always uses the rules, so seeding is free and gives the same result every time. */
export async function seedIfEmpty(db: Db, now = new Date()): Promise<number> {
  const tickets = createTicketStore(db)
  if (tickets.stats().total > 0) return 0
  const search = createSearch(tickets.articles())
  const samples = loadSeedTickets().sort((a, b) => b.hoursAgo - a.hoursAgo)
  for (const sample of samples) {
    const createdAt = new Date(now.getTime() - sample.hoursAgo * 3_600_000)
    tickets.create(sample, await triage(sample, search, null), createdAt)
  }
  return samples.length
}

// npm run seed: clear all tickets and start again
if (process.argv[1]?.endsWith('seed.ts')) {
  await import('./env.ts')
  const db = openDb(process.env.DATABASE_PATH || 'triage.db')
  db.exec('DELETE FROM events; DELETE FROM tickets;')
  console.log(`Added ${await seedIfEmpty(db)} sample tickets.`)
}
