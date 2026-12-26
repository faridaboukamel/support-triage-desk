import type { Article, Category, Priority } from '../shared/types.ts'
import { articleText, tokenize, type Hit } from './search.ts'

// Demo mode. Everything here is deterministic, so it runs without an account and
// it is also the fallback when the Claude API is unavailable.

/** An article must match this well before the rules use it as an answer. Chosen on data/tickets.json. */
export const MIN_SCORE = 7
export const MIN_COVERAGE = 0.15
/** The best article must beat the second by this factor. A near tie means the question is not clearly covered. */
export const MIN_LEAD = 1.2

const CATEGORY_WORDS: Record<Exclude<Category, 'other'>, RegExp> = {
  account: /\b(accounts?|password|sign(ed|ing)?[- ]?(in|on)|log(ged|ging)? ?in|two-factor|authenticator|invit\w+|roles?|permissions?|owner|manager access|hacked|email address)\b/gi,
  billing: /\b(bill\w*|invoices?|receipts?|cards?|payments?|paid|pay|refund|charged?|price|pricing|plan|subscription|discount|quote|contract|cancel\w*)\b/gi,
  scheduling: /\b(schedul\w+|shifts?|rota|roster|swap\w*|time off|holiday|leave|calendar week|time zones?)\b/gi,
  timesheets: /\b(timesheets?|clock\w*|overtime|hours|payroll|breaks?)\b/gi,
  integrations: /\b(integrat\w+|webhooks?|api|calendar|feed|endpoint|sync\w*|connector|slack)\b/gi,
}

export function classifyCategory(text: string, supporting: Article | null): Category {
  const points = new Map<Category, number>()
  for (const [category, words] of Object.entries(CATEGORY_WORDS)) {
    points.set(category as Category, text.match(words)?.length ?? 0)
  }
  // A well-matched article is stronger evidence than any single word.
  if (supporting) {
    points.set(supporting.category, (points.get(supporting.category) ?? 0) + 3)
  }
  const [category, score] = [...points].sort((a, b) => b[1] - a[1])[0]!
  return score > 0 ? category : 'other'
}

const EVERYONE = /\b(everyone|everybody|nobody|whole (team|account|company|schedule)|all (our |my |the )?(\d+ )?(staff|employees|locations)|\d{2,} (people|staff|employees))\b/i
const BROKEN = /\b(blank|down|can't|cannot|disappeared|vanished|missing|wrong|zero|locked|lost|error|broken|stopped)\b/i
const SECURITY = /\b(hacked|unauthori[sz]ed|right now|as i type)\b/i
const NO_RUSH = /\b(no rush|not urgent|whenever|just curious|when i have a moment|suggestion|would be (nice|great)|any chance|do you have plans|love to|wish|jobs?|hiring)\b/i
const BLOCKED = /\b(locked out|get back in|can't (sign|log|get) ?in\w*|(won't|can't) let me|can't enter|doesn't work|fails?|failed|declined|blocked|out of range|too far)\b/i
const SOON = /\b(today|tonight|tomorrow|in (an|one) hour|this week unless)\b/i
const MONEY_OR_LEGAL = /\b(refund|charged twice|money back|lawyer)\b/i

export function classifyPriority(input: string): Priority {
  const text = input.replaceAll('’', "'")
  if (SECURITY.test(text)) return 'urgent'
  if (EVERYONE.test(text) && BROKEN.test(text)) return 'urgent'
  if (/\bpayroll\b/i.test(text) && /\btoday\b/i.test(text)) return 'urgent'
  if (NO_RUSH.test(text)) return 'low'
  if (BLOCKED.test(text) || SOON.test(text) || MONEY_OR_LEGAL.test(text)) return 'high'
  return 'normal'
}

// Something that worked and then stopped is probably a fault, and a how-to article does not fix a fault.
const LOOKS_LIKE_FAULT = /\bsince (yesterday|this morning|the last update)\b/i

/** Returns the article that answers the question, or null when none clearly does. */
export function findSupportingArticle(text: string, hits: Hit[]): Article | null {
  const [best, second] = hits
  if (!best || LOOKS_LIKE_FAULT.test(text)) return null
  const strong = best.score >= MIN_SCORE && best.coverage >= MIN_COVERAGE
  const clear = !second || best.score >= second.score * MIN_LEAD
  return strong && clear ? best.article : null
}

/** The sentence in the article that shares the most words with the question. Shown to the agent as evidence. */
export function pickQuote(question: string, article: Article): string {
  const words = new Set(tokenize(question))
  const lines = articleText(article).split('\n').slice(1) // skip the title
  const overlap = (line: string) => new Set(tokenize(line).filter((word) => words.has(word))).size
  return lines.reduce((best, line) => (overlap(line) > overlap(best) ? line : best))
}

export function templateReply(name: string, article: Article): string {
  const firstName = name.trim().split(/\s+/)[0]
  const steps = article.steps.map((step, index) => `${index + 1}. ${step}`).join('\n')
  return `Hi ${firstName},\n\nThanks for getting in touch. ${article.summary}\n\n${steps}\n\n${article.note}\n\nIf this does not solve it, reply to this message and a person will take a look.\n\nShiftwren Support`
}
