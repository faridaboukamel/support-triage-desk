import '../src/server/env.ts'
import { createClaudeModel } from '../src/server/claude.ts'
import { loadArticles, loadHoldout, loadSeedTickets, type LabelledTicket } from '../src/server/data.ts'
import { createSearch } from '../src/server/search.ts'
import { triage } from '../src/server/triage.ts'
import type { Triage } from '../src/shared/types.ts'

// Usage: npm run evaluate              rules, held-out set
//        npm run evaluate -- --dev     rules, the 60 seed tickets the rules were tuned on
//        npm run evaluate -- --claude  the Claude model from .env (makes paid API calls)
//        npm run evaluate -- --errors  also list every mistake

const flags = new Set(process.argv.slice(2))
const apiKey = process.env.ANTHROPIC_API_KEY
if (flags.has('--claude') && !apiKey) {
  console.error('--claude needs ANTHROPIC_API_KEY in .env')
  process.exit(1)
}
const model = flags.has('--claude') ? createClaudeModel(apiKey!, process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5') : null

const tickets: LabelledTicket[] = flags.has('--dev') ? loadSeedTickets() : loadHoldout()
const search = createSearch(loadArticles())

const results: { ticket: LabelledTicket; actual: Triage }[] = []
for (const ticket of tickets) {
  results.push({ ticket, actual: await triage({ name: 'Customer', subject: ticket.subject, body: ticket.body }, search, model) })
}

const count = (test: (result: (typeof results)[number]) => boolean) => results.filter(test).length
const percent = (part: number, whole: number) => `${part}/${whole} (${((100 * part) / whole).toFixed(1)}%)`

const answerable = count(({ ticket }) => ticket.expected.article !== null)
const unsupported = tickets.length - answerable
const fallbacks = count(({ actual }) => model !== null && actual.engine === 'rules' && actual.warning !== null)

console.log(`Mode:      ${model ? 'claude' : 'rules (demo)'}`)
console.log(`Model:     ${model?.name ?? 'none'}`)
console.log(`Test set:  ${flags.has('--dev') ? 'data/tickets.json (used for tuning)' : 'data/holdout.json (held out)'}, ${tickets.length} tickets`)
if (fallbacks > 0) console.log(`WARNING:   ${fallbacks} tickets fell back to rules because the API call failed`)
console.log()
console.log(`Category correct             ${percent(count(({ ticket, actual }) => actual.category === ticket.expected.category), tickets.length)}`)
console.log(`Priority correct             ${percent(count(({ ticket, actual }) => actual.priority === ticket.expected.priority), tickets.length)}`)
console.log(`Right article cited          ${percent(count(({ ticket, actual }) => ticket.expected.article !== null && actual.articleId === ticket.expected.article), answerable)} of answerable tickets`)
console.log(`Unsupported and escalated    ${percent(count(({ ticket, actual }) => ticket.expected.article === null && actual.articleId === null), unsupported)} of unsupported tickets`)
console.log(`Answerable but escalated     ${percent(count(({ ticket, actual }) => ticket.expected.article !== null && actual.articleId === null), answerable)}`)
console.log(`Wrong article cited          ${percent(count(({ ticket, actual }) => actual.articleId !== null && actual.articleId !== ticket.expected.article), tickets.length)}`)

if (flags.has('--errors')) {
  console.log('\nMistakes')
  for (const { ticket, actual } of results) {
    const { category, priority, article } = ticket.expected
    const wrong = []
    if (actual.category !== category) wrong.push(`category ${actual.category}, expected ${category}`)
    if (actual.priority !== priority) wrong.push(`priority ${actual.priority}, expected ${priority}`)
    if (actual.articleId !== article) wrong.push(`article ${actual.articleId ?? 'none'}, expected ${article ?? 'none'}`)
    if (wrong.length > 0) console.log(`  #${ticket.id} ${ticket.subject}: ${wrong.join('; ')}`)
  }
}
