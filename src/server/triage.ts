import type { Article, Triage } from '../shared/types.ts'
import { ModelAnswer, type Model, type TicketText } from './claude.ts'
import { checkGuards } from './guards.ts'
import { classifyCategory, classifyPriority, findSupportingArticle, pickQuote, templateReply } from './rules.ts'
import { articleText, type Search } from './search.ts'

const NO_ANSWER = { articleId: null, quote: null, draft: null }

/** Decides category, priority and either a drafted reply or an escalation. It never changes or sends anything. */
export async function triage(ticket: TicketText, search: Search, model: Model | null): Promise<Triage> {
  const text = `${ticket.subject}\n${ticket.body}`
  const hits = search(text)

  const guard = checkGuards(text)
  if (guard === 'suspicious_text') {
    // Do not trust urgency claims in a message that is trying to manipulate the system.
    const category = classifyCategory(text, null)
    return { ...NO_ANSWER, category, priority: 'normal', escalationReason: guard, engine: 'rules', warning: null }
  }

  if (!model) return triageWithRules(ticket, text, hits, guard)

  try {
    // Parse again here so that every model, including a fake one in tests, is held to the same schema.
    const answer = ModelAnswer.parse(await model.answer(ticket, hits.map((hit) => hit.article)))
    const base = { category: answer.category, priority: answer.priority, engine: model.name }
    if (guard) return { ...base, ...NO_ANSWER, escalationReason: guard, warning: null }
    if (answer.article_id === null || !answer.reply) {
      return { ...base, ...NO_ANSWER, escalationReason: 'no_article', warning: null }
    }
    const problem = findProblem(answer, hits.map((hit) => hit.article))
    if (problem) {
      return { ...base, ...NO_ANSWER, escalationReason: 'unverified_answer', warning: problem }
    }
    return {
      ...base,
      articleId: answer.article_id,
      quote: answer.quote,
      draft: answer.reply,
      escalationReason: null,
      warning: null,
    }
  } catch (error) {
    console.error('Model triage failed, using rules instead:', error instanceof Error ? error.message : error)
    return { ...triageWithRules(ticket, text, hits, guard), warning: 'The AI model was unavailable, so rules were used.' }
  }
}

function triageWithRules(ticket: TicketText, text: string, hits: ReturnType<Search>, guard: Triage['escalationReason']): Triage {
  const article = findSupportingArticle(text, hits)
  const base = { category: classifyCategory(text, article), priority: classifyPriority(text), engine: 'rules', warning: null }
  if (guard) return { ...base, ...NO_ANSWER, escalationReason: guard }
  if (!article) return { ...base, ...NO_ANSWER, escalationReason: 'no_article' }
  return {
    ...base,
    articleId: article.id,
    quote: pickQuote(text, article),
    draft: templateReply(ticket.name, article),
    escalationReason: null,
  }
}

const normalise = (text: string) => text.toLowerCase().replaceAll('’', "'").replace(/\s+/g, ' ').trim()

/** Checks that a model's answer is really backed by an article it was given. Returns the problem, or null if it holds up. */
export function findProblem(answer: ModelAnswer, candidates: Article[]): string | null {
  const article = candidates.find((candidate) => candidate.id === answer.article_id)
  if (!article) return 'The model cited an article it was not given.'
  const quote = normalise(answer.quote ?? '')
  if (quote.length < 15 || !normalise(articleText(article)).includes(quote)) {
    return 'The quoted sentence is not in the cited article.'
  }
  // None of the articles contain links or addresses, so any in the reply were made up or came from the ticket.
  if (/https?:\/\/|www\.|\S+@\S+\.\S+/i.test(answer.reply ?? '')) return 'The reply contains a link or email address.'
  return null
}
