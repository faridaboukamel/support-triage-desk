import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/server/app.ts'
import { openDb, type Db } from '../src/server/db.ts'
import { seedIfEmpty } from '../src/server/seed.ts'
import type { Stats, Ticket, TicketDetail } from '../src/shared/types.ts'

let db: Db
let server: Server
let base: string

beforeEach(async () => {
  db = openDb(':memory:')
  await seedIfEmpty(db)
  server = createApp(db, null).listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`
})
afterEach(() => {
  server.close()
  db.close()
})

async function call<T = TicketDetail>(method: string, path: string, body?: unknown) {
  const response = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return { status: response.status, body: (await response.json()) as T }
}
const newTicket = { name: 'Dana', email: 'dana@example.com', subject: 'Forgot my password', body: 'How do I reset my password?' }

describe('tickets', () => {
  it('lists 60 sample tickets, most urgent first', async () => {
    const { body } = await call<Ticket[]>('GET', '/tickets')
    expect(body.length).toBe(60)
    const order = ['urgent', 'high', 'normal', 'low']
    const ranks = body.map((ticket) => order.indexOf(ticket.priority))
    expect(ranks).toEqual([...ranks].sort())
  })

  it('filters by status, category and text', async () => {
    const { body } = await call<Ticket[]>('GET', '/tickets?status=open&category=billing&q=INVOICE')
    expect(body.length).toBeGreaterThan(0)
    for (const ticket of body) expect(ticket).toMatchObject({ status: 'open', category: 'billing' })
  })

  it('goes from new ticket to approved reply, and records each step', async () => {
    const created = await call('POST', '/tickets', newTicket)
    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({ ticket: { status: 'open' }, article: { id: 'reset-password' } })
    const path = `/tickets/${created.body.ticket.id}`

    await call('PATCH', path, { priority: 'low' })
    const replied = await call('POST', `${path}/reply`, { body: 'Edited by the agent' })
    expect(replied.body.ticket.status).toBe('resolved')
    expect(replied.body.events.map((event) => event.type)).toEqual(['created', 'triaged', 'changed', 'replied'])
    expect(replied.body.events.at(-1)?.detail).toBe('Edited by the agent')

    expect((await call('POST', `${path}/reply`, { body: 'Again' })).status).toBe(409)
    expect((await call('POST', `${path}/reopen`)).body.ticket.status).toBe('open')
  })

  it('escalates an unsupported question', async () => {
    const { body } = await call('POST', '/tickets', { ...newTicket, subject: 'Gift vouchers', body: 'Do you sell gift vouchers?' })
    expect(body).toMatchObject({ article: null, ticket: { status: 'escalated', escalationReason: 'no_article', draft: null } })
  })

  it('rejects bad input', async () => {
    expect((await call('POST', '/tickets', { ...newTicket, email: 'nope' })).status).toBe(400)
    expect((await call('PATCH', '/tickets/1', { priority: 'mega' })).status).toBe(400)
    expect((await call('GET', '/tickets?status=lost')).status).toBe(400)
    expect((await call('GET', '/tickets/9999')).status).toBe(404)
    expect((await call('GET', '/tickets/abc')).status).toBe(400)
  })
})

describe('stats', () => {
  it('matches the tickets in the database', async () => {
    const before = (await call<Stats>('GET', '/stats')).body
    expect(before.total).toBe(60)
    expect(before.matrix.reduce((sum, cell) => sum + cell.count, 0)).toBe(60)
    expect(before.escalationRate).toBeCloseTo(before.escalatedTotal / 60)

    const open = (await call<Ticket[]>('GET', '/tickets?status=open')).body[0]!
    await call('POST', `/tickets/${open.id}/escalate`)
    await call('POST', `/tickets/${open.id}/reply`, { body: 'Done' })
    const after = (await call<Stats>('GET', '/stats')).body
    expect(after.escalatedTotal).toBe(before.escalatedTotal + 1) // still counted once resolved
    expect(after.status.resolved).toBe(1)
  })

  it('does not divide by zero', async () => {
    db.exec('DELETE FROM events; DELETE FROM tickets')
    expect((await call<Stats>('GET', '/stats')).body).toMatchObject({ total: 0, escalationRate: 0 })
  })
})
