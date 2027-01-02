import test from 'node:test'
import assert from 'node:assert/strict'
import {
  planJonathanReply,
  groqReply,
  insertBotMessage,
  FALLBACKS,
  GROQ_MODEL,
} from '../lib/jonathan.js'

let seq = 0
const uid = () => 'id' + ++seq
const db = () => ({
  users: [
    { id: 'u1', username: 'kaizo', name: 'Kaizo', blocked: [] },
    { id: 'u2', username: 'jonathan', name: 'Jonathan', blocked: [] },
    { id: 'u3', username: 'temen', name: 'Temen', blocked: [] },
  ],
  rooms: [
    {
      id: 'r1',
      group: false,
      members: ['u1', 'u2'],
      read: {},
      messages: [
        { id: 'm1', by: 'u1', time: 1, text: 'halo jonathan', reactions: {} },
        { id: 'm2', by: 'u2', time: 2, text: 'halo nelzz', reactions: {} },
        { id: 'm3', by: 'u1', time: 3, text: 'lu hidup ga', reactions: {} },
      ],
    },
    { id: 'g1', group: true, members: ['u1', 'u2', 'u3'], read: {}, messages: [] },
  ],
})

test('plan only for private text to jonathan, with history', () => {
  const d = db()
  const plan = planJonathanReply(d, 'u1', 'r1', 'lu hidup ga')
  assert.equal(plan.botId, 'u2')
  assert.equal(plan.senderUsername, 'kaizo')
  assert.equal(plan.replyToId, 'm3')
  assert.deepEqual(
    plan.history.map((h) => h.role),
    ['user', 'assistant', 'user'],
  )
  assert.equal(planJonathanReply(d, 'u1', 'g1', 'halo'), null)
  assert.equal(planJonathanReply(d, 'u2', 'r1', 'halo'), null)
  assert.equal(planJonathanReply(d, 'u1', 'r1', '  '), null)
  assert.equal(planJonathanReply(d, 'u3', 'r1', 'halo'), null)
})

test('missing key falls back without calling groq', async () => {
  let called = false
  const out = await groqReply({
    apiKey: '',
    history: [{ role: 'user', content: 'halo' }],
    senderUsername: 'kaizo',
    fetchImpl: async () => {
      called = true
    },
  })
  assert.equal(called, false)
  assert.equal(out.text, FALLBACKS.noKey)
  assert.equal(out.fallback, true)
})

test('groq success uses fast model, bearer key and persona', async () => {
  let seen
  const out = await groqReply({
    apiKey: 'test-key',
    history: [{ role: 'user', content: 'halo' }],
    senderUsername: 'kaizo',
    fetchImpl: async (url, opts) => {
      seen = { url, opts, body: JSON.parse(opts.body) }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: 'halo nelzz, gua hidup nih' } }],
        }),
      }
    },
  })
  assert.equal(out.text, 'halo nelzz, gua hidup nih')
  assert.equal(out.fallback, false)
  assert.equal(seen.body.model, GROQ_MODEL)
  assert.equal(seen.opts.headers.Authorization, 'Bearer test-key')
  assert.match(seen.body.messages[0].content, /pembuat kaizo chat/)
  assert.match(seen.body.messages[0].content, /akun kaizo, itu nelzz/)
})

test('rate limit and network errors fall back in indonesian', async () => {
  const limited = await groqReply({
    apiKey: 'k',
    history: [],
    senderUsername: 'temen',
    fetchImpl: async () => ({ ok: false, status: 429, json: async () => ({}) }),
  })
  assert.equal(limited.text, FALLBACKS.rateLimit)
  const down = await groqReply({
    apiKey: 'k',
    history: [],
    senderUsername: 'temen',
    fetchImpl: async () => {
      throw new Error('boom')
    },
  })
  assert.equal(down.text, FALLBACKS.error)
})

test('insert stores one reply per user message', () => {
  const d = db()
  const plan = planJonathanReply(d, 'u1', 'r1', 'lu hidup ga')
  const msg = insertBotMessage(d, plan, 'hidup dong', uid)
  assert.equal(msg.by, 'u2')
  assert.equal(d.rooms[0].messages.at(-1).text, 'hidup dong')
  assert.equal(d.rooms[0].read.u2, msg.time)
  assert.equal(insertBotMessage(d, plan, 'dobel', uid), null)
  assert.equal(d.rooms[0].messages.length, 4)
})
