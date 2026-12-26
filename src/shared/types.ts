// Types used by both the server and the browser.

export const CATEGORIES = ['account', 'billing', 'scheduling', 'timesheets', 'integrations', 'other'] as const
export const PRIORITIES = ['urgent', 'high', 'normal', 'low'] as const
export const STATUSES = ['open', 'escalated', 'resolved'] as const

export type Category = (typeof CATEGORIES)[number]
export type Priority = (typeof PRIORITIES)[number]
export type Status = (typeof STATUSES)[number]

export const ESCALATION_REASONS = {
  no_article: 'No help article answers this',
  needs_human: 'Needs a person (security, legal or a payment dispute)',
  suspicious_text: 'The message tries to give the system instructions',
  unverified_answer: 'The drafted answer could not be checked against an article',
  manual: 'Escalated by an agent',
} as const
export type EscalationReason = keyof typeof ESCALATION_REASONS

export interface Article {
  id: string
  category: Category
  title: string
  summary: string
  steps: string[]
  note: string
}

/** What triage decides about one ticket. Either there is a draft with an article, or there is an escalation. */
export interface Triage {
  category: Category
  priority: Priority
  articleId: string | null
  quote: string | null
  draft: string | null
  escalationReason: EscalationReason | null
  /** "rules" or the model name that produced this result. */
  engine: string
  /** Set when something went wrong on the way, for example the API was unreachable. */
  warning: string | null
}

export interface Ticket extends Triage {
  id: number
  name: string
  email: string
  subject: string
  body: string
  createdAt: string
  status: Status
}

export interface TicketEvent {
  id: number
  at: string
  actor: 'system' | 'agent' | 'customer'
  type: 'created' | 'triaged' | 'changed' | 'escalated' | 'replied' | 'reopened'
  detail: string
}

export interface TicketDetail {
  ticket: Ticket
  article: Article | null
  events: TicketEvent[]
}

export interface Stats {
  total: number
  status: Record<Status, number>
  escalatedTotal: number
  /** Share of all tickets that were escalated, from 0 to 1. */
  escalationRate: number
  matrix: { category: Category; priority: Priority; count: number }[]
  escalations: { reason: EscalationReason; count: number }[]
  gaps: { id: number; subject: string; category: Category }[]
}

export interface Meta {
  mode: 'demo' | 'claude'
  engine: string
}
