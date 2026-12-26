import './env.ts'
import { createApp } from './app.ts'
import { createClaudeModel } from './claude.ts'
import { openDb } from './db.ts'
import { seedIfEmpty } from './seed.ts'

const { ANTHROPIC_API_KEY, ANTHROPIC_MODEL, DATABASE_PATH, PORT } = process.env
const model = ANTHROPIC_API_KEY ? createClaudeModel(ANTHROPIC_API_KEY, ANTHROPIC_MODEL || 'claude-haiku-5-5') : null
const db = openDb(DATABASE_PATH || 'triage.db')
await seedIfEmpty(db)

// There is no sign-in, so the server only listens on this machine.
const port = Number(PORT || 3000)
createApp(db, model).listen(port, '127.0.0.1', () => {
  console.log(`Support desk on http://localhost:${port} (${model ? `Claude mode, ${model.name}` : 'demo mode, rules only'})`)
})
