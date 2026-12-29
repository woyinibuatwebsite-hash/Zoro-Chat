import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomBytes, createHash } from 'node:crypto'
import http from 'node:http'
const temp = await mkdtemp(join(tmpdir(), 'zoro-test-'))
const token = randomBytes(18).toString('hex')
process.env.ZORO_LOCAL = '1'
process.env.ZORO_SECRET = randomBytes(32).toString('hex')
process.env.ZORO_OWNER_HASH = createHash('sha256').update(token).digest('hex')
process.chdir(temp)
const { default: handler } = await import('../api/zoro.js')
const server = http.createServer(handler)
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const host = 'http://127.0.0.1:' + server.address().port
function client(username) {
  let cookie = ''
  async function send(action, fields = {}, status = 200, attachment) {
    const b = { action, ...fields }
    const headers = {
      origin: host,
      cookie,
      'x-zoro': '1',
      'content-type': attachment
        ? 'application/octet-stream'
        : 'application/json',
    }
    if (attachment)
      headers['x-zoro-meta'] = Buffer.from(JSON.stringify(b)).toString('base64')
    const r = await fetch(host + '/api/zoro', {
      method: 'POST',
      headers,
      body: attachment || JSON.stringify(b),
    })
    const data = await r.json()
    assert.equal(r.status, status, action + ' ' + data.error)
    if (r.headers.get('set-cookie'))
      cookie = r.headers.get('set-cookie').split(';')[0]
    return data
  }
  return {
    send,
    register: () =>
      send('register', { username, password: 'a-local-test-password' }),
    sync: (room, admin) => send('sync', { room, admin, active: true }),
    file: (id) => fetch(host + '/api/zoro?file=' + id, { headers: { cookie } }),
  }
}
const a = client('alice'),
  b = client('bob'),
  c = client('chris')
let alice, bob, chris, room
test('private conversations, files, status, permissions and operator actions', async (t) => {
  try {
    await t.test('new accounts and username uniqueness', async () => {
      await a.register()
      await b.register()
      await c.register()
      await client('alice').send(
        'register',
        { username: 'alice', password: 'aaaaaaaaaa' },
        409,
      )
      alice = (await a.sync()).me
      bob = (await b.sync()).me
      chris = (await c.sync()).me
      assert.equal(alice.owner, false)
      assert.equal(
        (await a.send('search', { query: 'bo' })).users[0].id,
        bob.id,
      )
    })
    await t.test(
      'owner key is single-use and admin is checked on server',
      async () => {
        await a.send('claim', { code: token })
        await b.send('claim', { code: token }, 400)
        await b.send(
          'admin',
          { task: 'maintenance', on: true, reason: 'no' },
          403,
        )
        assert.equal((await b.sync(null, true)).admin, undefined)
      },
    )
    await t.test('simultaneous messages, idempotency and privacy', async () => {
      room = (await a.send('create', { people: [bob.id] })).room
      assert.equal((await b.send('create', { people: [alice.id] })).room, room)
      await Promise.all([
        a.send('send', { room, text: 'Hai', nonce: 'a' }),
        b.send('send', { room, text: 'Yo', nonce: 'b' }),
      ])
      await a.send('send', { room, text: 'Hai', nonce: 'a' })
      const messages = (await b.sync(room)).rooms[0].messages
      assert.equal(messages.length, 2)
      const id = messages.find((m) => m.by === alice.id).id
      await b.send('edit', { room, id, text: 'ubah' }, 403)
      await b.send('delete', { room, id }, 403)
      await a.send('edit', { room, id, text: 'edit' })
      await b.send('react', { room, id, emoji: '❤️' })
      assert.equal(
        (await a.sync(room)).rooms[0].messages.find((m) => m.id === id)
          .reactions[bob.id],
        '❤️',
      )
      await c.send('send', { room, text: 'no', nonce: 'z' }, 404)
      assert.equal((await c.sync(room)).rooms.length, 0)
      await b.send('read', { room, id })
      assert.equal((await b.sync(room)).rooms[0].unread, 0)
    })
    await t.test(
      'only members can download and deleted messages lose the file',
      async () => {
        await a.send(
          'send',
          { room, mime: 'text/plain', name: 'file.txt', nonce: 'file' },
          200,
          Buffer.from('private'),
        )
        const m = (await b.sync(room)).rooms[0].last
        assert.equal(await (await b.file(m.file.id)).text(), 'private')
        assert.equal((await c.file(m.file.id)).status, 404)
        await a.send('delete', { id: m.id, room })
        assert.equal((await b.file(m.file.id)).status, 404)
      },
    )
    await t.test(
      'story limited to contacts, group creation, call signaling and blocking',
      async () => {
        await b.send('story', { text: 'status satu', color: 0 })
        await a.send('create', {
          group: true,
          title: 'Grup',
          people: [bob.id, chris.id],
        })
        assert.equal((await c.sync()).stories.length, 0)
        assert.equal((await a.sync()).stories.length, 1)
        const id = (
          await a.send('call', { task: 'offer', sdp: 'test offer', room })
        ).call
        assert.equal((await c.sync()).calls.length, 0)
        await b.send('call', { task: 'answer', room, id, sdp: 'test answer' })
        assert.equal((await a.sync()).calls[0].answer, 'test answer')
        await a.send('call', { task: 'end', room, id })
        await b.send('block', { id: alice.id, on: true })
        await a.send('send', { room, text: 'hello', nonce: 'hi' }, 403)
        assert.equal((await a.sync()).stories.length, 0)
        await b.send('block', { id: alice.id, on: false })
      },
    )
    await t.test('maintenance, broadcast, bans and sign-out', async () => {
      await a.send('admin', { task: 'announce', text: 'uji', version: '2' })
      await a.send('admin', {
        task: 'maintenance',
        on: true,
        reason: 'maintenance test',
      })
      assert.equal((await b.sync()).rooms, undefined)
      await b.send('send', { room, text: 'blocked', nonce: 'a' }, 503)
      await a.send('admin', { task: 'maintenance', on: false, reason: 'done' })
      assert.equal((await b.sync()).announcements[0].text, 'uji')
      await a.send('admin', { task: 'ban', id: bob.id, on: true })
      await b.send('sync', {}, 401)
      await a.send('admin', { task: 'ban', id: bob.id, on: false })
      await b.send('login', {
        username: 'bob',
        password: 'a-local-test-password',
      })
      await b.send('logout')
      await b.send('sync', {}, 401)
    })
    await t.test(
      'account removal requires the owner of the password and keeps other members intact',
      async () => {
        await a.send(
          'removeAccount',
          { confirm: 'alice', password: 'a-local-test-password' },
          400,
        )
        await c.send(
          'removeAccount',
          { confirm: 'chris', password: 'wrong-password' },
          400,
        )
        await c.send('removeAccount', {
          confirm: 'chris',
          password: 'a-local-test-password',
        })
        await c.send('sync', {}, 401)
        assert.equal(
          (await a.send('search', { query: 'chris' })).users.length,
          0,
        )
        assert.equal((await a.sync(null, true)).admin.users.length, 2)
      },
    )
  } finally {
    server.close()
    process.chdir(tmpdir())
    await rm(temp, { recursive: true, force: true })
  }
})
