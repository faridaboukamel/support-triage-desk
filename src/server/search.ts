import type { Article } from '../shared/types.ts'

// A small BM25 search over the help centre. BM25 ranks an article higher when it
// contains the ticket's words, and rare words count for more than common ones.

const STOP_WORDS = new Set(
  `a about after all also am an and any are as at be because been before but by can can't cannot could did do does
  doesn't don't for from get give had has have hello help hi how i i'd i'm i've if in into is it it's its just like
  me my need no not now of on one or our out please she should since so some someone somewhere still that the their
  them then there there's they thing this to us use want was we we're we've what when where which who why will with
  won't would yes you your shiftwren thanks thank`.split(/\s+/),
)

// Everyday words customers use for things the help centre calls something else.
const SYNONYMS: Record<string, string> = {
  rota: 'schedule', roster: 'schedule', timetable: 'schedule', log: 'sign', login: 'sign',
  leave: 'time-off', holiday: 'time-off', vacation: 'time-off', colleague: 'employee', staff: 'employee',
  teammate: 'employee', starter: 'employee', starters: 'employee', receipt: 'invoice', alert: 'notification',
  permission: 'role', authenticator: 'two-factor', payroll: 'payroll',
}

function stem(word: string): string {
  if (word.length > 5 && word.endsWith('ing')) return word.slice(0, -3)
  if (word.length > 4 && word.endsWith('ied')) return word.slice(0, -3) + 'y'
  if (word.length > 4 && word.endsWith('ies')) return word.slice(0, -3) + 'y'
  if (word.length > 4 && word.endsWith('ed')) return word.slice(0, -2)
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1)
  return word
}

export function tokenize(text: string): string[] {
  const words = text.toLowerCase().replaceAll('’', "'").match(/[\p{L}\p{N}][\p{L}\p{N}'-]*/gu) ?? []
  return words
    .filter((word) => !STOP_WORDS.has(word))
    .map((word) => stem(SYNONYMS[word] ?? SYNONYMS[stem(word)] ?? word))
    .map((word) => (word.length > 4 && word.endsWith('e') ? word.slice(0, -1) : word))
}

export interface Hit {
  article: Article
  score: number
  /** Share of the question's meaningful words that the article contains, weighted by rarity (0 to 1). */
  coverage: number
}

export function articleText(article: Article): string {
  return [article.title, article.summary, ...article.steps, article.note].join('\n')
}

export function createSearch(articles: Article[]) {
  const documents = articles.map((article) => {
    // The title says what the article is about, so its words count three times.
    const tokens = tokenize(`${article.title} ${article.title} ${articleText(article)}`)
    const counts = new Map<string, number>()
    for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1)
    return { article, counts, length: tokens.length }
  })
  const averageLength = documents.reduce((sum, doc) => sum + doc.length, 0) / documents.length

  function rarity(token: string): number {
    const containing = documents.filter((doc) => doc.counts.has(token)).length
    return Math.log(1 + (documents.length - containing + 0.5) / (containing + 0.5))
  }

  return function search(question: string, limit = 4): Hit[] {
    const tokens = [...new Set(tokenize(question))]
    const weights = new Map(tokens.map((token) => [token, rarity(token)]))
    const totalWeight = [...weights.values()].reduce((sum, weight) => sum + weight, 0)

    return documents
      .map(({ article, counts, length }) => {
        let score = 0
        let covered = 0
        for (const [token, weight] of weights) {
          const count = counts.get(token) ?? 0
          if (count === 0) continue
          const lengthPenalty = 1.2 * (0.25 + (0.75 * length) / averageLength)
          score += (weight * count * 2.2) / (count + lengthPenalty)
          covered += weight
        }
        return { article, score, coverage: totalWeight === 0 ? 0 : covered / totalWeight }
      })
      .filter((hit) => hit.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
  }
}

export type Search = ReturnType<typeof createSearch>
