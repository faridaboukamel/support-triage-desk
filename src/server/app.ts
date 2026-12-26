import express, { type NextFunction, type Request, type Response } from 'express'
import { z } from 'zod'
import { CATEGORIES, PRIORITIES, STATUSES, type Meta } from '../shared/types.ts'
import type { Model } from './claude.ts'
import type { Db } from './db.ts'
import { createSearch } from './search.ts'
import { ConflictError, createTicketStore } from './tickets.ts'
import { triage } from './triage.ts'

const Id = z.object({ id: z.coerce.number().int().positive() })
const NewTicket = z.object({
  name: z.string().trim().min(1, 'Enter your name.').max(100),
  email: z.email('Enter a valid email address.').max(200),
  subject: z.string().trim().min(3, 'Enter a subject.').max(200),
  body: z.string().trim().min(5, 'Describe the problem.').max(5000),
})
const Filter = z.object({
  status: z.enum(STATUSES).optional(),
  category: z.enum(CATEGORIES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  q: z.string().max(200).optional(),
})
const Relabel = z.object({ category: z.enum(CATEGORIES).optional(), priority: z.enum(PRIORITIES).optional() })
const Reply = z.object({ body: z.string().trim().min(1, 'Write a reply first.').max(10_000) })

export function createApp(db: Db, model: Model | null) {
  const tickets = createTicketStore(db)
  const search = createSearch(tickets.articles())
  const app = express()
  app.disable('x-powered-by')
  app.use(express.json({ limit: '50kb' }))

  app.get('/api/meta', (_req, res) => {
    const meta: Meta = { mode: model ? 'claude' : 'demo', engine: model?.name ?? 'rules' }
    res.json(meta)
  })
  app.get('/api/stats', (_req, res) => void res.json(tickets.stats()))
  app.get('/api/articles', (_req, res) => void res.json(tickets.articles()))
  app.get('/api/tickets', (req, res) => void res.json(tickets.list(Filter.parse(req.query))))

  app.post('/api/tickets', async (req, res) => {
    const input = NewTicket.parse(req.body)
    const id = tickets.create(input, await triage(input, search, model))
    res.status(201).json(tickets.detail(id))
  })

  // Every route below needs an existing ticket and answers with its new state.
  const ticket = express.Router({ mergeParams: true })
  app.use('/api/tickets/:id', (req, res, next) => {
    const { id } = Id.parse(req.params)
    if (!tickets.find(id)) return void res.status(404).json({ error: 'Ticket not found.' })
    res.locals.id = id
    next()
  }, ticket)
  const sendTicket = (res: Response) => void res.json(tickets.detail(res.locals.id))

  ticket.get('/', (_req, res) => sendTicket(res))
  ticket.patch('/', (req, res) => {
    tickets.relabel(res.locals.id, Relabel.parse(req.body))
    sendTicket(res)
  })
  ticket.post('/triage', async (_req, res) => {
    tickets.saveTriage(res.locals.id, await triage(tickets.find(res.locals.id)!, search, model))
    sendTicket(res)
  })
  ticket.post('/reply', (req, res) => {
    tickets.reply(res.locals.id, Reply.parse(req.body).body)
    sendTicket(res)
  })
  ticket.post('/escalate', (_req, res) => {
    tickets.escalate(res.locals.id)
    sendTicket(res)
  })
  ticket.post('/reopen', (_req, res) => {
    tickets.reopen(res.locals.id)
    sendTicket(res)
  })

  app.use('/api', (_req, res) => void res.status(404).json({ error: 'Not found.' }))
  app.use(express.static('dist'))

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof z.ZodError) {
      return void res.status(400).json({ error: error.issues[0]?.message ?? 'Invalid request.' })
    }
    if (error instanceof ConflictError) return void res.status(409).json({ error: error.message })
    const status = (error as { status?: number }).status
    if (status && status >= 400 && status < 500) return void res.status(status).json({ error: 'Invalid request.' })
    console.error(error)
    res.status(500).json({ error: 'Something went wrong on the server.' })
  })
  return app
}
