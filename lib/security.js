import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
  scrypt,
} from 'node:crypto'
import { promisify } from 'node:util'
import { uid, transaction, hint } from './store.js'
const derive = promisify(scrypt),
  env = process.env
export const hash = (s) => createHash('sha256').update(s).digest('hex')
export function check(ok, message = 'Akses ditolak.', status = 403) {
  if (!ok) throw Object.assign(new Error(message), { status, expose: true })
}
export function str(input, max = 120, required = true) {
  const text = typeof input === 'string' ? input.trim() : ''
  check(
    text.length <= max && (!required || text.length),
    'Cek lagi isianmu. Maksimal ' + max + ' karakter.',
    400,
  )
  return text
}
export function current(db, raw) {
  const s =
    raw && db.sessions.find((s) => s.hash === hash(raw) && s.until > Date.now())
  const u = s && db.users.find((u) => u.id === s.user)
  check(u, 'Sesi berakhir. Masuk lagi, ya.', 401)
  check(!u.banned, 'Akun ini dinonaktifkan.', 403)
  return u
}
export function allowed(db, u) {
  check(u.owner || !db.settings.maintenance, db.settings.reason, 503)
}
const same = (a, b) =>
  typeof a === 'string' &&
  typeof b === 'string' &&
  a.length === b.length &&
  timingSafeEqual(Buffer.from(a), Buffer.from(b))
export const ownerKey = (s) => same(hash(str(s, 100)), env.ZORO_OWNER_HASH)
const privateID = (s) =>
  createHmac('sha256', env.ZORO_SECRET).update(s).digest('hex')
export async function throttle(kind, id, max, ms = 60000) {
  const k = 'rl-' + privateID(kind + id),
    ts = Date.now()
  const hit = await hint(k),
    recent = (hit || []).filter((t) => ts - t < ms)
  check(recent.length < max, 'Terlalu sering. Coba beberapa saat lagi.', 429)
  recent.push(ts)
  await hint(k, recent, Math.ceil(ms / 1000))
}
export const smsReady = () =>
  !!(
    env.TWILIO_ACCOUNT_SID &&
    env.TWILIO_AUTH_TOKEN &&
    env.TWILIO_VERIFY_SERVICE_SID
  )
async function sms(phone, code, ip) {
  check(smsReady(), 'SMS belum aktif. Pakai username dulu, ya.', 503)
  check(/^\+[1-9][0-9]{7,14}$/.test(phone), 'Nomor HP belum sesuai.', 400)
  if (code !== undefined)
    check(/^\d{4,10}$/.test(code), 'Periksa kode OTP.', 400)
  const ref = privateID(phone)
  await transaction((db) => {
    const now = Date.now()
    db.limits = db.limits.filter((x) => now - x.t < 86400000)
    const list = db.limits.filter((x) => x.mode === !!code)
    check(
      list.filter((x) => x.ip === ip && now - x.t < 3600000).length <
        (code ? 15 : 5) &&
        list.length < (code ? 400 : 60) &&
        list.filter((x) => x.ref === ref && now - x.t < (code ? 300000 : 60000))
          .length < (code ? 6 : 1),
      'Batas permintaan OTP tercapai. Tunggu dulu, ya.',
      429,
    )
    db.limits.push({ ip, ref, t: now, mode: !!code })
  }, true)
  const res = await fetch(
    'https://verify.twilio.com/v2/Services/' +
      env.TWILIO_VERIFY_SERVICE_SID +
      (code ? '/VerificationCheck' : '/Verifications'),
    {
      method: 'POST',
      headers: {
        Authorization:
          'Basic ' +
          Buffer.from(
            env.TWILIO_ACCOUNT_SID + ':' + env.TWILIO_AUTH_TOKEN,
          ).toString('base64'),
      },
      body: new URLSearchParams(
        code ? { To: phone, Code: code } : { To: phone, Channel: 'sms' },
      ),
      signal: AbortSignal.timeout(12000),
    },
  )
  const json = await res.json()
  check(
    res.ok &&
      (code
        ? json.status === 'approved' && json.to === phone
        : json.status === 'pending'),
    code ? 'Kode OTP salah atau kedaluwarsa.' : 'SMS belum berhasil dikirim.',
    400,
  )
  return ref
}
async function passwordHash(password, salt) {
  return (
    await derive(password, salt, 64, {
      N: 32768,
      r: 8,
      p: 2,
      maxmem: 67108864,
    })
  ).toString('hex')
}
export async function verifyRemoval(u, b) {
  check(
    !u.owner &&
      u.salt &&
      u.password &&
      typeof b.password === 'string' &&
      b.password.length <= 128 &&
      b.confirm === u.username,
    'Konfirmasi akun tidak cocok.',
    400,
  )
  await throttle('remove-account', u.id, 5, 300000)
  check(
    same(await passwordHash(b.password, u.salt), u.password),
    'Kata sandi salah.',
    400,
  )
}
export async function login(action, b, address) {
  check(
    ['register', 'login', 'sms', 'verify'].includes(action),
    'Permintaan tidak sesuai.',
    400,
  )
  const ip = privateID(address)
  await throttle('login', ip, 14, 5 * 60000)
  let phone, username, password, passhash, salt
  if (action === 'sms' || action === 'verify') {
    phone = await sms(
      str(b.phone, 16),
      action === 'verify' ? str(b.code, 10) : undefined,
      ip,
    )
    if (action === 'sms') return { sent: true }
  } else {
    username = str(b.username, 24).toLowerCase().replace(/^@/, '')
    check(
      /^[a-z0-9_]{3,24}$/.test(username),
      'Username harus 3–24 karakter. Gunakan huruf, angka, atau garis bawah.',
      400,
    )
    password = b.password
    check(
      typeof password === 'string' &&
        password.length >= 8 &&
        password.length <= 128,
      'Kata sandi harus 8–128 karakter.',
      400,
    )
    await throttle('attempt', username, 10, 300000)
    const record = await transaction(
      (db) => db.users.find((x) => x.username === username),
      false,
      true,
    )
    salt = record?.salt || randomBytes(16).toString('hex')
    passhash = await passwordHash(password, salt)
    if (action === 'login')
      check(
        same(passhash, record?.password),
        'Username atau kata sandi salah.',
        400,
      )
  }
  const raw = randomBytes(32).toString('base64url')
  await transaction((db) => {
    let u = db.users.find((x) =>
      phone ? x.phone === phone : x.username === username,
    )
    if (action === 'register')
      check(!u, 'Username sudah dipakai. Coba yang lain.', 409)
    if (action === 'login')
      check(same(passhash, u?.password), 'Username atau kata sandi salah.', 400)
    if (!u) {
      check(
        db.settings.features.signup && !db.settings.maintenance,
        'Pendaftaran sedang ditutup.',
        403,
      )
      check(
        db.users.filter(
          (u) => u.origin === ip && u.created > Date.now() - 3600000,
        ).length < 8,
        'Batas akun baru tercapai. Coba lagi nanti.',
        429,
      )
      u = {
        id: uid(),
        name: phone ? 'Pengguna KAIZO' : str(b.name || username, 36),
        username: username || 'user_' + uid().slice(0, 10),
        salt,
        password: passhash,
        phone,
        created: Date.now(),
        origin: ip,
        bio: '',
        blocked: [],
        subscriptions: [],
        seen: Date.now(),
        avatar: Math.floor(Math.random() * 8),
      }
      db.users.push(u)
    }
    check(!u.banned, 'Akun ini dinonaktifkan.')
    db.sessions = db.sessions.filter((s) => s.until > Date.now())
    const sessions = db.sessions.filter((s) => s.user === u.id)
    if (sessions.length >= 6)
      db.sessions = db.sessions.filter((s) => s !== sessions[0])
    db.sessions.push({
      hash: hash(raw),
      user: u.id,
      until: Date.now() + 30 * 86400000,
    })
  }, true)
  return { raw }
}
