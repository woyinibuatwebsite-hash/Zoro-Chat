// Only imported from the server. An encrypted snapshot and revision make the
// temporary Blob backend practical for small groups without a shared DB.
import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
  createHash,
} from 'node:crypto'
import fs from 'node:fs/promises'
import { get, put, del, BlobPreconditionFailedError } from '@vercel/blob'
import { getCache } from '@vercel/functions'
import { createClient } from '@supabase/supabase-js'
const env = process.env,
  local = env.ZORO_LOCAL === '1' && !env.VERCEL
const supa =
  env.SUPABASE_URL && env.SUPABASE_SECRET_KEY
    ? createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    : null
const fileName = 'state/zoro-v1.bin'
const key = () => {
  if (!env.ZORO_SECRET || env.ZORO_SECRET.length < 32)
    throw new Error('ZORO_SECRET missing')
  return createHash('sha256').update(env.ZORO_SECRET).digest()
}
function seal(input, path) {
  const nonce = randomBytes(12),
    c = createCipheriv('aes-256-gcm', key(), nonce)
  c.setAAD(Buffer.from(path))
  const body = Buffer.concat([c.update(input), c.final()])
  return Buffer.concat([nonce, c.getAuthTag(), body])
}
function open(buf, path) {
  const d = createDecipheriv('aes-256-gcm', key(), buf.subarray(0, 12))
  d.setAAD(Buffer.from(path))
  d.setAuthTag(buf.subarray(12, 28))
  return Buffer.concat([d.update(buf.subarray(28)), d.final()])
}
function empty() {
  return {
    users: [],
    rooms: [],
    reports: [],
    stories: [],
    announcements: [],
    calls: [],
    sessions: [],
    files: [],
    limits: [],
    settings: {
      maintenance: false,
      reason: 'Kami lagi melakukan perawatan. Coba lagi sebentar, ya.',
      features: {
        groups: true,
        stories: true,
        calls: true,
        files: true,
        voice: true,
        signup: true,
      },
    },
  }
}
export const uid = () => randomBytes(14).toString('hex')
const mem = new Map()
function cacheKey(name) {
  return 'zc-' + createHash('sha256').update(key()).update(name).digest('hex')
}
export async function hint(name, value, ttl = 120) {
  const k = cacheKey(name)
  try {
    if (env.VERCEL) {
      const c = getCache()
      if (value === undefined) return await c.get(k)
      await c.set(k, value, { ttl })
      return value
    }
  } catch {}
  if (value === undefined) {
    let hit = mem.get(k)
    if (hit?.expires > Date.now()) return hit.value
    mem.delete(k)
    return
  }
  if (mem.size > 5000) mem.clear()
  mem.set(k, { value, expires: Date.now() + ttl * 1000 })
}
let snapshot,
  at = 0
async function read(force = false) {
  if (!force && snapshot && Date.now() - at < 30000) {
    const version = await hint('revision')
    if (version === snapshot.data.rev || (!version && Date.now() - at < 2600))
      return snapshot
  }
  let data, tag, body
  if (local) {
    try {
      body = await fs.readFile('.local/state.bin')
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
    }
  } else if (supa) {
    const res = await supa
      .from('zoro_state')
      .select('rev,content')
      .eq('id', 1)
      .maybeSingle()
    if (res.error) throw res.error
    if (res.data) {
      tag = res.data.rev
      body = Buffer.from(res.data.content, 'base64')
    }
  } else {
    const old = snapshot
    const res = await get(fileName, {
      access: 'private',
      useCache: false,
      ...(old?.tag ? { ifNoneMatch: old.tag } : {}),
    })
    if (res?.statusCode === 304) {
      at = Date.now()
      return (snapshot = old)
    }
    if (res) {
      tag = res.blob.etag.replace(/^W\//, '')
      body = Buffer.from(await new Response(res.stream).arrayBuffer())
    }
  }
  data = body ? JSON.parse(open(body, fileName).toString()) : empty()
  if (local) tag = data.rev
  at = Date.now()
  return (snapshot = { data, tag })
}
async function write(data, prev) {
  data.rev = uid()
  const body = seal(Buffer.from(JSON.stringify(data)), fileName)
  let tag = data.rev
  if (local) {
    await fs.mkdir('.local', { recursive: true })
    await fs.writeFile('.local/next.bin', body)
    await fs.rename('.local/next.bin', '.local/state.bin')
  } else if (supa) {
    const row = { id: 1, rev: tag, content: body.toString('base64') }
    const q = supa.from('zoro_state')
    const { data: rows, error } = await (
      prev ? q.update(row).eq('id', 1).eq('rev', prev) : q.insert(row)
    ).select('id')
    if (error?.code === '23505' || (!error && !rows.length)) return false
    if (error) throw error
  } else {
    try {
      const result = await put(fileName, body, {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: !!prev,
        ...(prev ? { ifMatch: prev } : {}),
        contentType: 'application/octet-stream',
      })
      tag = result.etag
    } catch (e) {
      if (
        e instanceof BlobPreconditionFailedError ||
        /already exists|precondition failed/i.test(e.message)
      )
        return false
      throw e
    }
    if (!tag) throw new Error('No object revision')
  }
  snapshot = { data, tag }
  at = Date.now()
  await hint('revision', data.rev, 86400)
  return true
}
let tail = Promise.resolve()
export function transaction(fn, mutates = false, force = false) {
  if (!mutates) return read(force).then((s) => fn(s.data))
  // Serialize on each worker. Compare revisions across workers before commit.
  const pending = tail.then(async () => {
    for (let i = 0; i < 6; i++) {
      const { data, tag } = await read(force || i > 0)
      const next = structuredClone(data)
      const result = await fn(next)
      if (result?.unchanged || (await write(next, tag))) return result
      snapshot = null
      await new Promise((resolve) =>
        setTimeout(resolve, 25 + Math.random() * 90),
      )
    }
    throw new Error('Concurrent writes')
  })
  tail = pending.catch(() => {})
  return pending
}
export async function media(id, body) {
  if (!/^[0-9a-f]{28}$/.test(id)) throw new Error('Bad file id')
  const path = 'media/' + id + '.bin'
  if (body === null) {
    if (local) return fs.rm('.local/' + id, { force: true })
    if (supa) {
      const r = await supa.storage
        .from('zoro-private')
        .remove([path, 'media/' + id + '.raw'])
      if (r.error) throw r.error
      return
    }
    return del(path, {})
  }
  if (body) {
    const encoded = seal(body, path)
    if (local) return fs.writeFile('.local/' + id, encoded)
    if (supa) {
      const r = await supa.storage
        .from('zoro-private')
        .upload(path, encoded, { contentType: 'application/octet-stream' })
      if (r.error) throw r.error
      return
    }
    return put(path, encoded, {
      access: 'private',
      contentType: 'application/octet-stream',
      addRandomSuffix: false,
    })
  }
  if (local) return open(await fs.readFile('.local/' + id), path)
  if (supa) {
    const r = await supa.storage.from('zoro-private').download(path)
    if (r.error) throw r.error
    return open(Buffer.from(await r.data.arrayBuffer()), path)
  }
  const res = await get(path, { access: 'private' })
  if (!res) return null
  return open(Buffer.from(await new Response(res.stream).arrayBuffer()), path)
}

let bucketReady = false
async function ensureBucket() {
  if (bucketReady || !supa) return
  try {
    await supa.storage.updateBucket('zoro-private', { fileSizeLimit: 52428800 })
  } catch {}
  bucketReady = true
}
export async function signUpload(id) {
  if (!/^[0-9a-f]{28}$/.test(id)) throw new Error('Bad file id')
  if (!supa) throw new Error('Supabase belum aktif')
  await ensureBucket()
  const r = await supa.storage
    .from('zoro-private')
    .createSignedUploadUrl('media/' + id + '.raw')
  if (r.error) throw r.error
  const u = r.data.signedUrl
  return u.startsWith('http') ? u : env.SUPABASE_URL + u
}
export async function signDownload(id, name) {
  if (!/^[0-9a-f]{28}$/.test(id)) throw new Error('Bad file id')
  if (!supa) throw new Error('Supabase belum aktif')
  const r = await supa.storage
    .from('zoro-private')
    .createSignedUrl(
      'media/' + id + '.raw',
      300,
      name ? { download: name } : undefined,
    )
  if (r.error) throw r.error
  const u = r.data.signedUrl
  return u.startsWith('http') ? u : env.SUPABASE_URL + u
}
