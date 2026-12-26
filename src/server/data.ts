import { readFileSync } from 'node:fs'
import type { Article, Category, Priority } from '../shared/types.ts'

export interface Expected {
  category: Category
  priority: Priority
  /** The article that answers the ticket, or null when it should be escalated. */
  article: string | null
}
export interface LabelledTicket {
  id: number
  subject: string
  body: string
  expected: Expected
}
export interface SeedTicket extends LabelledTicket {
  name: string
  email: string
  hoursAgo: number
}

function load<T>(file: string): T {
  return JSON.parse(readFileSync(new URL(`../../data/${file}`, import.meta.url), 'utf8')) as T
}

export const loadArticles = () => load<Article[]>('articles.json')
export const loadSeedTickets = () => load<SeedTicket[]>('tickets.json')
export const loadHoldout = () => load<LabelledTicket[]>('holdout.json')
