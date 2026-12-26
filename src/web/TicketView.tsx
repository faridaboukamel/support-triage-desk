import { useState } from 'react'
import { CATEGORIES, ESCALATION_REASONS, PRIORITIES, type TicketDetail, type TicketEvent } from '../shared/types.ts'
import { api, useApi } from './api.ts'
import { ArticleBody } from './HelpCentre.tsx'
import { ago, PriorityMark, Problem, StatusMark, titleCase } from './ui.tsx'

const EVENT_LABELS: Record<TicketEvent['type'], string> = {
  created: 'Received', triaged: 'Triaged', changed: 'Corrected', escalated: 'Escalated', replied: 'Reply approved', reopened: 'Reopened',
}

export function TicketView({ id, onChange }: { id: string; onChange: () => void }) {
  const { data, error, reload } = useApi<TicketDetail>(`/tickets/${id}`)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [edited, setEdited] = useState<string | null>(null) // null means the draft is untouched

  if (error) return <Problem message={error} />
  if (!data) return <p className="empty">Loading ticket…</p>
  const { ticket, article, events } = data
  const reply = edited ?? ticket.draft ?? ''
  const resolved = ticket.status === 'resolved'

  async function act(path: string, method = 'POST', body?: unknown) {
    setBusy(true)
    setProblem('')
    try {
      await api(`/tickets/${id}${path}`, method, body)
      if (path !== '') setEdited(null) // keep unsaved text when only the labels change
      reload()
      onChange()
    } catch (cause) {
      setProblem((cause as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="ticket">
      <a className="back" href="#/queue">Back to queue</a>
      <header>
        <h1 dir="auto">{ticket.subject}</h1>
        <p className="row">
          <StatusMark status={ticket.status} />
          <PriorityMark priority={ticket.priority} />
          <span>Ticket {ticket.id}</span>
          <span>{ticket.name}, {ticket.email}</span>
          <span>{ago(ticket.createdAt)} ago</span>
        </p>
      </header>

      <blockquote dir="auto">{ticket.body}</blockquote>

      <div className="labels">
        <label>
          Category
          <select value={ticket.category} disabled={busy || resolved} onChange={(e) => act('', 'PATCH', { category: e.target.value })}>
            {CATEGORIES.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
          </select>
        </label>
        <label>
          Priority
          <select value={ticket.priority} disabled={busy || resolved} onChange={(e) => act('', 'PATCH', { priority: e.target.value })}>
            {PRIORITIES.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
          </select>
        </label>
        {!resolved && <button className="quiet" disabled={busy} onClick={() => act('/triage')}>Run triage again</button>}
      </div>

      {problem && <Problem message={problem} />}
      {ticket.warning && <p className="warning">{ticket.warning}</p>}

      {ticket.escalationReason && (
        <p className="escalation">
          <strong>{ESCALATION_REASONS[ticket.escalationReason]}.</strong>{' '}
          {ticket.draft === null && 'No reply was drafted, so a person needs to write this one.'}
        </p>
      )}

      {resolved ? (
        <button disabled={busy} onClick={() => act('/reopen')}>Reopen ticket</button>
      ) : (
        <div className={article ? 'answer with-source' : 'answer'}>
          <section>
            <h2><label htmlFor="reply">{ticket.draft ? 'Suggested reply' : 'Your reply'}</label></h2>
            <textarea id="reply" dir="auto" rows={article ? 17 : 8} value={reply} onChange={(e) => setEdited(e.target.value)} placeholder="Write a reply" />
            <div className="actions">
              <button className="primary" disabled={busy || !reply.trim()} onClick={() => act('/reply', 'POST', { body: reply })}>Approve reply and resolve</button>
              {ticket.status === 'open' && <button disabled={busy} onClick={() => act('/escalate')}>Escalate</button>}
            </div>
            <p className="hint">Demo: the approved reply is saved to the ticket history. No email is sent.</p>
          </section>
          {article && (
            <section className="source" aria-label="Source article">
              <h2>Based on <a href={`#/articles/${article.id}`}>{article.title}</a></h2>
              <ArticleBody article={article} highlight={ticket.quote} />
            </section>
          )}
        </div>
      )}

      <section className="history">
        <h2>History</h2>
        <ol>
          {events.map((event) => (
            <li key={event.id}>
              <time dateTime={event.at}>{new Date(event.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</time>
              <div>
                <strong>{EVENT_LABELS[event.type]}</strong> by {event.actor}
                <p dir="auto">{event.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </article>
  )
}
