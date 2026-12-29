// Optional offline migration, from this app's own private Blob store to an
// empty ZORO Supabase project. This never removes or changes the source.
import { createHash, randomBytes } from 'node:crypto'
import { get, list } from '@vercel/blob'
import { createClient } from '@supabase/supabase-js'
import assert from 'node:assert/strict'
const { ZORO_DEST_URL, ZORO_DEST_SECRET, BLOB_READ_WRITE_TOKEN } = process.env
assert(
  process.argv.includes('--copy') &&
    ZORO_DEST_URL &&
    ZORO_DEST_SECRET &&
    BLOB_READ_WRITE_TOKEN,
  'Provide ZORO_DEST_URL, ZORO_DEST_SECRET and BLOB_READ_WRITE_TOKEN. Run with --copy after pausing writes.',
)
const target = new URL(ZORO_DEST_URL)
assert(
  target.protocol === 'https:' &&
    /^[a-z0-9]+\.supabase\.co$/.test(target.hostname),
  'Expected a Supabase project URL',
)
const db = createClient(target.origin, ZORO_DEST_SECRET, {
  auth: { persistSession: false, autoRefreshToken: false },
})
const bucket = db.storage.from('zoro-private')
function must(result) {
  if (result.error) throw result.error
  return result.data
}
const rows = must(await db.from('zoro_state').select('id').limit(1))
assert.equal(
  rows.length,
  0,
  'Destination contains data. Nothing was overwritten.',
)
const digest = (b) => createHash('sha256').update(b).digest('hex')
const path = 'state/zoro-v1.bin'
async function read(source) {
  const r = await get(source, { access: 'private', useCache: false })
  assert(r?.statusCode === 200, 'Source object unavailable')
  return Buffer.from(await new Response(r.stream).arrayBuffer())
}
const snapshot = await read(path)
let copied = 0,
  cursor
do {
  const page = await list({ prefix: 'media/', cursor, limit: 100 })
  for (const file of page.blobs) {
    assert(
      /^media\/[a-f0-9]{28}\.bin$/.test(file.pathname),
      'Unexpected source key',
    )
    const body = await read(file.pathname)
    const existing = await bucket.download(file.pathname)
    if (existing.error)
      must(
        await bucket.upload(file.pathname, body, {
          contentType: 'application/octet-stream',
          upsert: false,
        }),
      )
    const check = existing.data || must(await bucket.download(file.pathname))
    assert.equal(
      digest(Buffer.from(await check.arrayBuffer())),
      digest(body),
      'File mismatch. Destination not activated.',
    )
    copied++
  }
  cursor = page.hasMore ? page.cursor : null
} while (cursor)
assert.equal(
  digest(await read(path)),
  digest(snapshot),
  'Source changed while copying. Pause all writes and try again.',
)
const rev = randomBytes(14).toString('hex')
must(
  await db
    .from('zoro_state')
    .insert({ id: 1, rev, content: snapshot.toString('base64') }),
)
const targetRow = must(
  await db.from('zoro_state').select('content').eq('id', 1).single(),
)
assert.equal(digest(Buffer.from(targetRow.content, 'base64')), digest(snapshot))
console.log(
  'Verified snapshot and ' +
    copied +
    ' media objects. Keep the same ZORO_SECRET when switching.',
)
