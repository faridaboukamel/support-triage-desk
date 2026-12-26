import { useState, type FormEvent } from 'react'
import type { TicketDetail } from '../shared/types.ts'
import { api } from './api.ts'
import { Problem } from './ui.tsx'

export function NewTicket() {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setProblem('')
    try {
      const { ticket } = await api<TicketDetail>('/tickets', 'POST', Object.fromEntries(new FormData(event.currentTarget)))
      location.hash = `#/queue/${ticket.id}`
    } catch (cause) {
      setProblem((cause as Error).message)
      setBusy(false)
    }
  }

  return (
    <form className="new-ticket" onSubmit={submit}>
      <h1>Send a ticket as a customer</h1>
      <p>Try a question the help centre covers, such as swapping a shift, and one it does not, such as gift vouchers.</p>
      <div className="pair">
        <label>Name<input name="name" required maxLength={100} defaultValue="Dana Example" /></label>
        <label>Email<input name="email" type="email" required maxLength={200} defaultValue="dana@example.com" /></label>
      </div>
      <label>Subject<input name="subject" required minLength={3} maxLength={200} dir="auto" /></label>
      <label>Message<textarea name="body" required minLength={5} maxLength={5000} rows={7} dir="auto" /></label>
      {problem && <Problem message={problem} />}
      <button className="primary" disabled={busy}>{busy ? 'Sorting ticket…' : 'Send ticket'}</button>
    </form>
  )
}
