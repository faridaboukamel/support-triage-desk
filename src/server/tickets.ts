import type { Article, Category, Priority, Stats, Status, Ticket, TicketDetail, TicketEvent, Triage } from '../shared/types.ts'
import { ESCALATION_REASONS } from '../shared/types.ts'
import { transaction, type Db } from './db.ts'

// All SQL for tickets lives here. Every change also writes a line of ticket history.

export interface NewTicket {
  name: string
  email: string
  subject: string
  body: string
}

/** Thrown when an action does not fit the ticket's current state. The API turns it into a 409. */
export class ConflictError extends Error {}

const TICKET_COLUMNS = `id, name, email, subject, body, created_at AS createdAt, status, category, priority,
  article_id AS articleId, quote, draft, escalation_reason AS escalationReason, engine, warning`

const statusFor = (result: Triage): Status => (result.escalationReason ? 'escalated' : 'open')

function describe(result: Triage): string {
  const outcome = result.escalationReason
    ? `Escalated: ${ESCALATION_REASONS[result.escalationReason]}`
    : `Drafted a reply from "${result.articleId}"`
  return `${result.category}, ${result.priority}. ${outcome}. Decided by ${result.engine}.`
}

export function createTicketStore(db: Db) {
  function addEvent(ticketId: number, actor: TicketEvent['actor'], type: TicketEvent['type'], detail: string, at = new Date()) {
    db.prepare('INSERT INTO events (ticket_id, at, actor, type, detail) VALUES (?, ?, ?, ?, ?)').run(
      ticketId, at.toISOString(), actor, type, detail,
    )
  }

  function find(id: number): Ticket | null {
    return (db.prepare(`SELECT ${TICKET_COLUMNS} FROM tickets WHERE id = ?`).get(id) as Ticket | undefined) ?? null
  }

  function requireUnresolved(id: number): Ticket {
    const ticket = find(id)
    if (!ticket) throw new ConflictError('This ticket does not exist.')
    if (ticket.status === 'resolved') throw new ConflictError('This ticket is already resolved. Reopen it first.')
    return ticket
  }

  return {
    find,

    create(input: NewTicket, result: Triage, createdAt = new Date()): number {
      return transaction(db, () => {
        const { lastInsertRowid } = db
          .prepare(
            `INSERT INTO tickets (name, email, subject, body, created_at, status, category, priority,
               article_id, quote, draft, escalation_reason, engine, warning)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            input.name, input.email, input.subject, input.body, createdAt.toISOString(), statusFor(result),
            result.category, result.priority, result.articleId, result.quote, result.draft,
            result.escalationReason, result.engine, result.warning,
          )
        const id = Number(lastInsertRowid)
        addEvent(id, 'customer', 'created', 'Ticket received', createdAt)
        addEvent(id, 'system', 'triaged', describe(result), createdAt)
        return id
      })
    },

    /** Most urgent first, then the longest waiting. */
    list(filter: { status?: Status; category?: Category; priority?: Priority; q?: string }): Ticket[] {
      const where: string[] = []
      const values: string[] = []
      for (const column of ['status', 'category', 'priority'] as const) {
        const value = filter[column]
        if (value) {
          where.push(`${column} = ?`)
          values.push(value)
        }
      }
      if (filter.q) {
        where.push(`instr(lower(subject || ' ' || body || ' ' || name), lower(?)) > 0`)
        values.push(filter.q)
      }
      return db
        .prepare(
          `SELECT ${TICKET_COLUMNS} FROM tickets ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
           ORDER BY CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END, created_at`,
        )
        .all(...values) as unknown as Ticket[]
    },

    detail(id: number): TicketDetail | null {
      const ticket = find(id)
      if (!ticket) return null
      const events = db.prepare('SELECT id, at, actor, type, detail FROM events WHERE ticket_id = ? ORDER BY id').all(id)
      return {
        ticket,
        article: ticket.articleId ? (this.articles().find((article) => article.id === ticket.articleId) ?? null) : null,
        events: events as unknown as TicketEvent[],
      }
    },

    saveTriage(id: number, result: Triage) {
      transaction(db, () => {
        requireUnresolved(id)
        db.prepare(
          `UPDATE tickets SET status = ?, category = ?, priority = ?, article_id = ?, quote = ?, draft = ?,
             escalation_reason = ?, engine = ?, warning = ? WHERE id = ?`,
        ).run(
          statusFor(result), result.category, result.priority, result.articleId, result.quote, result.draft,
          result.escalationReason, result.engine, result.warning, id,
        )
        addEvent(id, 'system', 'triaged', describe(result))
      })
    },

    /** An agent corrects the category or priority. */
    relabel(id: number, change: { category?: Category; priority?: Priority }) {
      transaction(db, () => {
        const ticket = requireUnresolved(id)
        const category = change.category ?? ticket.category
        const priority = change.priority ?? ticket.priority
        const parts = []
        if (category !== ticket.category) parts.push(`category from ${ticket.category} to ${category}`)
        if (priority !== ticket.priority) parts.push(`priority from ${ticket.priority} to ${priority}`)
        if (parts.length === 0) return
        db.prepare('UPDATE tickets SET category = ?, priority = ? WHERE id = ?').run(category, priority, id)
        addEvent(id, 'agent', 'changed', `Changed ${parts.join(' and ')}`)
      })
    },

    escalate(id: number) {
      transaction(db, () => {
        const ticket = requireUnresolved(id)
        if (ticket.status === 'escalated') throw new ConflictError('This ticket is already escalated.')
        db.prepare(`UPDATE tickets SET status = 'escalated', escalation_reason = 'manual' WHERE id = ?`).run(id)
        addEvent(id, 'agent', 'escalated', ESCALATION_REASONS.manual)
      })
    },

    /** Records the reply an agent approved and resolves the ticket. No email leaves this demo. */
    reply(id: number, body: string) {
      transaction(db, () => {
        requireUnresolved(id)
        db.prepare(`UPDATE tickets SET status = 'resolved' WHERE id = ?`).run(id)
        addEvent(id, 'agent', 'replied', body)
      })
    },

    reopen(id: number) {
      transaction(db, () => {
        const ticket = find(id)
        if (ticket?.status !== 'resolved') throw new ConflictError('Only a resolved ticket can be reopened.')
        db.prepare(`UPDATE tickets SET status = CASE WHEN escalation_reason IS NULL THEN 'open' ELSE 'escalated' END WHERE id = ?`).run(id)
        addEvent(id, 'agent', 'reopened', 'Ticket reopened')
      })
    },

    articles(): Article[] {
      const rows = db.prepare('SELECT * FROM articles ORDER BY category, title').all() as { steps: string }[]
      return rows.map((row) => ({ ...row, steps: JSON.parse(row.steps) })) as unknown as Article[]
    },

    stats(): Stats {
      const totals = db
        .prepare(
          `SELECT COUNT(*) AS total,
             COUNT(*) FILTER (WHERE status = 'open') AS open,
             COUNT(*) FILTER (WHERE status = 'escalated') AS escalated,
             COUNT(*) FILTER (WHERE status = 'resolved') AS resolved,
             COUNT(escalation_reason) AS escalatedTotal
           FROM tickets`,
        )
        .get() as { total: number; open: number; escalated: number; resolved: number; escalatedTotal: number }
      return {
        total: totals.total,
        status: { open: totals.open, escalated: totals.escalated, resolved: totals.resolved },
        escalatedTotal: totals.escalatedTotal,
        escalationRate: totals.total === 0 ? 0 : totals.escalatedTotal / totals.total,
        matrix: db
          .prepare('SELECT category, priority, COUNT(*) AS count FROM tickets GROUP BY category, priority')
          .all() as unknown as Stats['matrix'],
        escalations: db
          .prepare(
            `SELECT escalation_reason AS reason, COUNT(*) AS count FROM tickets
             WHERE escalation_reason IS NOT NULL GROUP BY escalation_reason ORDER BY count DESC`,
          )
          .all() as unknown as Stats['escalations'],
        gaps: db
          .prepare(
            `SELECT id, subject, category FROM tickets
             WHERE escalation_reason = 'no_article' ORDER BY category, created_at DESC`,
          )
          .all() as unknown as Stats['gaps'],
      }
    },
  }
}

export type TicketStore = ReturnType<typeof createTicketStore>
