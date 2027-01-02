import webpush from 'web-push'
import { transaction, uid, hint, media, signUpload, signDownload } from '../lib/store.js'
import {
  allowed,
  check,
  login,
  current,
  throttle,
  smsReady,
  verifyRemoval,
} from '../lib/security.js'
import { accessFile, state, mutate, search } from '../lib/chat.js'
import {
  planJonathanReply,
  groqReply,
  insertBotMessage,
  FALLBACKS,
} from '../lib/jonathan.js'
const env = process.env,
  prod = !!env.VERCEL,
  cookie = prod ? '__Host-zoro' : 'zoro',
  secure = prod ? '; Secure' : ''
const settings = () => ({
  sms: smsReady(),
  vapid: env.VAPID_PUBLIC_KEY || null,
})
const kinds = {
  'image/jpeg': 'image',
  'image/webp': 'image',
  'image/gif': 'image',
  'image/png': 'image',
  'image/avif': 'image',
  'audio/webm': 'voice',
  'audio/mp4': 'voice',
  'audio/ogg': 'voice',
  'audio/mpeg': 'voice',
  'audio/wav': 'voice',
  'video/mp4': 'video',
  'video/webm': 'video',
  'video/quicktime': 'video',
  'application/pdf': 'document',
  'application/zip': 'document',
  'text/plain': 'document',
  'application/msword': 'document',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    'document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
    'document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation':
    'document',
  'text/csv': 'document',
}
async function read(req, binary) {
  const max = binary ? 4 * 1024 * 1024 : 90000
  let body = req.body
  if (body === undefined) {
    const parts = []
    let size = 0
    for await (const buf of req) {
      size += buf.length
      check(size <= max, 'File maksimal 4 MB.', 413)
      parts.push(buf)
    }
    body = Buffer.concat(parts)
  }
  if (!binary && !Buffer.isBuffer(body) && typeof body === 'object') {
    check(JSON.stringify(body).length <= max, 'Data terlalu besar.', 413)
    return body
  }
  if (typeof body === 'string') body = Buffer.from(body)
  check(
    Buffer.isBuffer(body) && body.length > 0 && body.length <= max,
    'Data kosong atau terlalu besar. Maksimal 4 MB.',
    413,
  )
  if (binary) return body
  try {
    return JSON.parse(body.toString())
  } catch {
    check(false, 'Data tidak sesuai.', 400)
  }
}
async function notify(pushes, body, room) {
  if (!env.VAPID_PRIVATE_KEY || !pushes.length) return
  const opts = {
    TTL: 60,
    timeout: 3500,
    vapidDetails: {
      subject:
        'https://' +
        (env.VERCEL_PROJECT_PRODUCTION_URL || 'zoro-chat.vercel.app'),
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY,
    },
  }
  await Promise.allSettled(
    pushes
      .slice(0, 80)
      .map((s) =>
        webpush.sendNotification(s, JSON.stringify({ body, room }), opts),
      ),
  )
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  const json = (data, status = 200) => {
    res.statusCode = status
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify(data))
  }
  const setToken = (raw = '') =>
    res.setHeader(
      'Set-Cookie',
      cookie +
        '=' +
        raw +
        '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' +
        (raw ? 2592000 : 0) +
        secure,
    )
  let pending
  try {
    const url = new URL(req.url, 'https://zoro.invalid'),
      h = req.headers,
      raw = (h.cookie || '')
        .split(';')
        .map((x) => x.trim())
        .find((x) => x.startsWith(cookie + '='))
        ?.slice(cookie.length + 1)
    if (req.method === 'GET') {
      if (!url.searchParams.has('file'))
        return json({ ...settings(), signed: !!raw })
      check(raw, 'Masuk dulu.', 401)
      const id = url.searchParams.get('file')
      const f = await transaction((db) => {
        let u = current(db, raw)
        allowed(db, u)
        return accessFile(db, u, id)
      })
      const save = f.type === 'document' || url.searchParams.has('save')
      if (f.external) {
        res.statusCode = 302
        res.setHeader('Location', await signDownload(f.id, save && f.name))
        return res.end()
      }
      const file = await media(f.id)
      check(file, 'File tidak ditemukan.', 404)
      if (f.profile)
        res.setHeader('Cache-Control', 'private, max-age=86400, immutable')
      res.setHeader('Content-Type', f.mime)
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; media-src 'self'; img-src 'self'; sandbox",
      )
      res.setHeader(
        'Content-Disposition',
        (save ? 'attachment' : 'inline') +
          "; filename*=UTF-8''" +
          encodeURIComponent(f.name),
      )
      res.setHeader('Accept-Ranges', 'bytes')
      const range = h.range?.match(/^bytes=(\d+)-(\d*)$/)
      if (range) {
        const start = Number(range[1]),
          end = Math.min(
            file.length - 1,
            range[2] ? Number(range[2]) : file.length - 1,
          )
        check(start <= end, 'Rentang tidak valid.', 416)
        res.statusCode = 206
        res.setHeader(
          'Content-Range',
          'bytes ' + start + '-' + end + '/' + file.length,
        )
        res.setHeader('Content-Length', end + 1 - start)
        return res.end(file.subarray(start, end + 1))
      }
      res.setHeader('Content-Length', file.length)
      return res.end(file)
    }
    check(
      req.method === 'POST' &&
        h['x-zoro'] === '1' &&
        (!h.origin || h.origin === (prod ? 'https' : 'http') + '://' + h.host),
    )
    const binary = h['content-type'] === 'application/octet-stream'
    let b
    if (binary) {
      try {
        b = JSON.parse(Buffer.from(h['x-zoro-meta'] || '', 'base64').toString())
      } catch {
        check(false, 'Informasi file tidak valid.', 400)
      }
      check(['send', 'story', 'photo'].includes(b.action))
      check(
        typeof b.mime === 'string' && Object.hasOwn(kinds, b.mime),
        'Format file belum didukung.',
        400,
      )
      check(
        b.action !== 'photo' ||
          ['image/jpeg', 'image/png', 'image/webp'].includes(b.mime),
        'Pakai foto JPG, PNG, atau WebP.',
        400,
      )
    } else b = await read(req, false)
    check(b && typeof b.action === 'string', 'Permintaan tidak sesuai.', 400)
    const action = b.action
    if (['register', 'login', 'sms', 'verify'].includes(action)) {
      const info = await login(
        action,
        b,
        (
          h['x-real-ip'] ||
          h['x-vercel-forwarded-for'] ||
          req.socket.remoteAddress ||
          ''
        ).split(',')[0],
      )
      if (info.raw) setToken(info.raw)
      return json({ ok: true })
    }
    if (!raw && action === 'logout') {
      setToken()
      return json({ ok: true })
    }
    check(raw, 'Silakan masuk.', 401)
    if (
      action === 'sync' ||
      action === 'search' ||
      action === 'typing' ||
      action === 'ice'
    )
      return json(
        await transaction(async (db) => {
          const u = current(db, raw)
          if (action === 'sync') {
            const k = 'active-' + u.id,
              old = await hint(k)
            if (
              b.active &&
              (!old || Date.now() - old.seen >= 20000) &&
              (!db.settings.maintenance || u.owner)
            )
              await hint(k, { seen: Date.now() }, 86400)
            return state(db, u, b)
          }
          allowed(db, u)
          if (action === 'search') {
            await throttle('search', u.id, 60)
            return { users: search(db, u, b.query) }
          }
          if (action === 'ice') {
            const list = [
              {
                urls: [
                  'stun:stun.l.google.com:19302',
                  'stun:stun.cloudflare.com:3478',
                ],
              },
            ]
            if (env.TURN_URL && env.TURN_USERNAME && env.TURN_PASSWORD)
              list.push({
                urls: env.TURN_URL.split(','),
                username: env.TURN_USERNAME,
                credential: env.TURN_PASSWORD,
              })
            return { list }
          }
          const r = db.rooms.find(
            (x) => x.id === b.room && x.members.includes(u.id),
          )
          check(r)
          await hint(
            'active-' + u.id,
            { seen: Date.now(), typing: b.on ? r.id : null },
            86400,
          )
          return { ok: true }
        }),
      )
    if (action === 'uploadUrl') {
      check(
        typeof b.mime === 'string' && Object.hasOwn(kinds, b.mime),
        'Format file belum didukung.',
        400,
      )
      check(
        Number.isInteger(b.size) && b.size > 0 && b.size <= 50 * 1024 * 1024,
        'File maksimal 50 MB.',
        413,
      )
      const who = await transaction((db) => {
        const u = current(db, raw)
        allowed(db, u)
        check(db.settings.features.files, 'Fitur ini sedang dinonaktifkan.')
        return u.id
      })
      await throttle('upload', who, 30)
      const fid = uid()
      return json({ id: fid, upload: await signUpload(fid) })
    }
    const account = await transaction((db) => current(db, raw))
    const id = account.id
    if (action === 'jonathanCall') {
      await throttle('jonathanCall', id, 12)
      const text = typeof b.text === 'string' ? b.text.trim().slice(0, 500) : ''
      check(text, 'Ngomong atau ketik dulu ya.', 400)
      const history = (Array.isArray(b.history) ? b.history : [])
        .filter(
          (m) =>
            m &&
            ['user', 'assistant'].includes(m.role) &&
            typeof m.content === 'string' &&
            m.content.trim(),
        )
        .slice(-12)
        .map((m) => ({ role: m.role, content: m.content.slice(0, 500) }))
      history.push({ role: 'user', content: text })
      const reply = await groqReply({
        history,
        senderUsername: account.username,
        voice: true,
      })
      if (reply.fallback)
        console.error('Jonathan call fallback', reply.reason)
      return json({ ok: true, text: reply.text })
    }
    if (action === 'removeAccount') await verifyRemoval(account, b)
    await throttle('write', id, 80)
    if (['claim', 'report', 'create', 'call'].includes(action))
      // heartbeat + tanda berdering jangan kena limit panggilan,
      // itu bukan percobaan nelpon baru
      if (!(action === 'call' && ['ping', 'ringing'].includes(b.task)))
        await throttle(action, id, action === 'claim' ? 5 : 15)
    let upload
    if (binary) {
      const body = await read(req, true)
      check(
        b.action !== 'photo' || body.length <= 1024 * 1024,
        'Foto profil maksimal 1 MB.',
        413,
      )
      upload = {
        id: uid(),
        type: kinds[b.mime],
        mime: b.mime,
        name:
          String(b.name || 'File')
            .replace(/[\u0000-\u001f/\\]/g, '')
            .slice(0, 140) || 'Media',
        size: body.length,
      }
      await transaction((db) => {
        const u = current(db, raw)
        allowed(db, u)
        check(
          b.action === 'photo'
            ? true
            : b.action === 'story'
              ? db.settings.features.stories
              : db.rooms.some((r) => r.id === b.room && r.members.includes(u.id)),
        )
      })
      await media(upload.id, body)
      pending = upload.id
    }
    if (!binary && action === 'send' && b.external) {
      const ex = b.external
      check(
        typeof ex.mime === 'string' && Object.hasOwn(kinds, ex.mime),
        'Format file belum didukung.',
        400,
      )
      check(/^[0-9a-f]{28}$/.test(ex.id), 'Berkas tidak sah.', 400)
      check(
        Number.isInteger(ex.size) && ex.size > 0 && ex.size <= 50 * 1024 * 1024,
        'File maksimal 50 MB.',
        413,
      )
      upload = {
        id: ex.id,
        type: kinds[ex.mime],
        mime: ex.mime,
        name:
          String(ex.name || 'File')
            .replace(/[\u0000-\u001f/\\]/g, '')
            .slice(0, 140) || 'Media',
        size: ex.size,
        external: true,
      }
    }
    const out = await transaction((db) => {
      const u = current(db, raw),
        op = mutate(db, u, b, raw, upload)
      op.subs = db.users
        .filter((x) => op.notify?.includes(x.id))
        .flatMap((x) =>
          x.subscriptions.filter((s) =>
            db.sessions.some(
              (k) =>
                k.user === x.id && k.hash === s.session && k.until > Date.now(),
            ),
          ),
        )
      return op
    }, true)
    pending = undefined
    if (action === 'logout' || action === 'removeAccount') {
      setToken()
      await hint('active-' + id, { seen: Date.now() - 90000 })
    }
    if (action === 'send')
      await hint('active-' + id, { seen: Date.now() }, 86400)
    await Promise.allSettled([
      ...(out.remove || []).map((x) => media(x, null)),
      notify(out.subs, out.body, out.room),
    ])
    if (action === 'send' && !upload && typeof b.text === 'string') {
      try {
        const plan = await transaction((db) =>
          planJonathanReply(db, id, b.room, b.text),
        )
        if (plan) {
          await hint(
            'active-' + plan.botId,
            { seen: Date.now(), typing: plan.roomId },
            86400,
          )
          let reply
          try {
            await throttle('jonathan', id, 8)
            reply = await groqReply({
              apiKey: env.GROQ_API_KEY,
              history: plan.history,
              senderUsername: plan.senderUsername,
              context: plan.context,
            })
          } catch {
            reply = { text: FALLBACKS.rateLimit }
          }
          if (reply.fallback)
            console.error('Jonathan fallback', reply.reason || 'rate-limit')
          await transaction(
            (db) => insertBotMessage(db, plan, reply.text, uid),
            true,
          )
          await hint(
            'active-' + plan.botId,
            { seen: Date.now(), typing: null },
            86400,
          )
        }
      } catch (e) {
        console.error('Jonathan reply failed', e.name)
      }
    }
    json({
      ok: true,
      room: out.room,
      call: out.call,
      glare: out.glare || undefined,
      offer: out.offer || undefined,
      video: out.video,
    })
  } catch (e) {
    if (pending) await media(pending, null).catch(() => {})
    if (e.status === 401) setToken()
    if (!e.expose)
      console.error(
        'Zoro operation failed',
        e.name,
        prod
          ? String(e.message)
              .replace(/https?:\/\/\S+|vercel_blob_\S+/gi, '[private]')
              .slice(0, 150)
          : e,
      )
    json(
      {
        error: e.expose
          ? e.message
          : 'Server belum bisa dihubungi. Coba lagi sebentar.',
      },
      e.expose ? e.status : 503,
    )
  }
}
