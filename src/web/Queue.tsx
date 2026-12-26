import { useState } from 'react'
import { CATEGORIES, PRIORITIES, STATUSES, type Stats, type Ticket } from '../shared/types.ts'
import { useApi } from './api.ts'
import { TicketView } from './TicketView.tsx'
import { ago, PriorityMark, Problem, STATUS_LABELS, titleCase } from './ui.tsx'

export function Queue({ id }: { id: string | undefined }) {
  const [status, setStatus] = useState('open')
  const [category, setCategory] = useState('')
  const [priority, setPriority] = useState('')
  const [q, setQ] = useState('')

  const filters = Object.entries({ status, category, priority, q }).filter(([, value]) => value)
  const list = useApi<Ticket[]>(`/tickets?${new URLSearchParams(filters)}`)
  const stats = useApi<Stats>('/stats')
  const refresh = () => {
    list.reload()
    stats.reload()
  }

  return (
    <div className={id ? 'queue has-ticket' : 'queue'}>
      <section className="list" aria-label="Tickets">
        <div className="filters">
          <div className="tabs" role="group" aria-label="Status">
            {STATUSES.map((value) => (
              <button key={value} aria-pressed={status === value} onClick={() => setStatus(value)}>
                {STATUS_LABELS[value]} <b>{stats.data?.status[value] ?? ''}</b>
              </button>
            ))}
          </div>
          <input type="search" placeholder="Search tickets" aria-label="Search tickets" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="selects">
            <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All categories</option>
              {CATEGORIES.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
            </select>
            <select aria-label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option value="">All priorities</option>
              {PRIORITIES.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
            </select>
          </div>
        </div>

        {list.error && <Problem message={list.error} />}
        {list.data?.length === 0 && <p className="empty">No tickets match these filters.</p>}
        <ul>
          {list.data?.map((ticket) => (
            <li key={ticket.id}>
              <a href={`#/queue/${ticket.id}`} aria-current={String(ticket.id) === id ? 'true' : undefined}>
                <strong dir="auto">{ticket.subject}</strong>
                <span className="row">
                  <PriorityMark priority={ticket.priority} />
                  <span>{titleCase(ticket.category)}</span>
                  <span className="push">{ago(ticket.createdAt)}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className="detail" aria-label="Selected ticket">
        {id ? (
          <TicketView key={id} id={id} onChange={refresh} />
        ) : (
          <div className="placeholder">
            <h1>Pick a ticket to review</h1>
            <p>Tickets under Reply ready have a draft based on a help article. Tickets under Needs a person have no draft, because nothing in the help centre supports an answer or the request is sensitive.</p>
          </div>
        )}
      </section>
    </div>
  )
}
