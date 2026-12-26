import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createClaudeModel } from '../src/server/claude.ts'
import { loadArticles } from '../src/server/data.ts'

// Runs the real Anthropic SDK against a local stand-in for the API, so no key is needed.

const ticket = { name: 'Dana', subject: 'Password', body: 'I forgot it' }
let server: Server
let request: any
let message: object

beforeEach(async () => {
  server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    request = JSON.parse(body)
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: 'test', usage: { input_tokens: 1, output_tokens: 1 }, ...message }))
  }).listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  vi.stubEnv('ANTHROPIC_BASE_URL', `http://127.0.0.1:${(server.address() as AddressInfo).port}`)
})
afterEach(() => {
  vi.unstubAllEnvs()
  server.close()
})

it('sends the ticket as data and reads the structured answer', async () => {
  const answer = { category: 'account', priority: 'high', article_id: null, quote: null, reply: null }
  message = {
    stop_reason: 'end_turn',
    content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text: JSON.stringify(answer) }],
  }
  const result = await createClaudeModel('test-key', 'claude-haiku-5-5').answer(ticket, loadArticles().slice(0, 2))

  expect(result).toEqual(answer)
  expect(request.model).toBe('claude-haiku-5-5')
  expect(request.output_config.format.type).toBe('json_schema')
  expect(request.system).not.toContain('I forgot it') // customer text never enters the instructions
  expect(JSON.parse(request.messages[0].content).ticket).toEqual(ticket)
})

it.each([
  ['a refusal', { stop_reason: 'refusal', content: [] }],
  ['a cut-off answer', { stop_reason: 'max_tokens', content: [{ type: 'text', text: '{"category": "acc' }] }],
])('throws on %s, so triage can fall back to rules', async (_name, reply) => {
  message = reply
  await expect(createClaudeModel('test-key', 'claude-haiku-5-5').answer(ticket, [])).rejects.toThrow()
})
