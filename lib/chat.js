import { uid, hint } from './store.js'
import { str, check, allowed, ownerKey, hash } from './security.js'
export const person = (u) => ({
  id: u.id,
  name: u.name,
  username: u.username,
  avatar: u.avatar,
  photo: u.photo || null,
  verified: !!u.verified,
  bio: u.bio,
  seen: u.seen,
})
const findUser = (db, id) => db.users.find((x) => x.id === id)
const blocked = (a, b) =>
  !!(
    a &&
    b &&
    ((a.blocked || []).includes(b.id) || (b.blocked || []).includes(a.id))
  )
const feature = (db, key) =>
  check(db.settings.features[key], 'Fitur ini sedang dinonaktifkan.')
function roomFor(db, u, id) {
  const room = db.rooms.find((r) => r.id === id && r.members.includes(u.id))
  check(room, 'Chat tidak ditemukan.', 404)
  return room
}
// hapus/bersihin chat itu per user: cleared = riwayat sebelum waktu ini
// ga ditampilin lagi buat user itu, hidden = chat hilang dari daftar
// sampe ada pesan baru masuk. lawan chat ga kehilangan apa-apa.
const clearedAt = (r, id) => r.cleared?.[id] || 0
const isJonathanRoom = (db, r) =>
  !r.group &&
  r.members.some((id) => findUser(db, id)?.username === 'jonathan')
function canWrite(db, u, r) {
  if (r.group) feature(db, 'groups')
  else {
    const peer = findUser(
      db,
      r.members.find((id) => id !== u.id),
    )
    check(
      peer && !peer.banned && !blocked(peer, u),
      'Kamu tidak bisa menghubungi akun ini.',
    )
  }
}
function visible(db, u, id) {
  const a = findUser(db, id)
  return a && !blocked(a, u) && !a.banned
}
const recentStories = (db, u) =>
  db.settings.features.stories
    ? db.stories.filter(
        (s) =>
          s.time > Date.now() - 86400000 &&
          visible(db, u, s.by) &&
          (s.by === u.id ||
            db.rooms.some(
              (r) =>
                !r.group &&
                r.members.includes(u.id) &&
                r.members.includes(s.by) &&
                r.messages.some((m) => m.by === s.by && !m.deleted),
            )),
      )
    : []
const cleanMessage = (u, m) => ({
  ...m,
  reactions: Object.fromEntries(
    Object.entries(m.reactions || {}).filter(([id]) => !u.blocked.includes(id)),
  ),
})
const validMessage = (db, u, m) => !blocked(u, findUser(db, m.by))
export function accessFile(db, u, id) {
  const f = db.files.find((x) => x.id === id)
  check(f, 'File tidak ditemukan.', 404)
  if (f.profile) {
    check(visible(db, u, f.owner) && findUser(db, f.owner).photo === f.id)
  } else if (f.room) {
    const r = roomFor(db, u, f.room)
    check(
      r.messages.some(
        (m) =>
          m.file?.id === id &&
          !m.deleted &&
          m.time > clearedAt(r, u.id) &&
          validMessage(db, u, m),
      ),
    )
  } else check(recentStories(db, u).some((s) => s.file?.id === id))
  return f
}
export async function state(db, u, b) {
  const time = Date.now()
  const base = {
    me: {
      ...person(u),
      owner: !!u.owner,
      phoneLogin: !!u.phone,
      blocked: u.blocked,
      muted: u.muted || [],
    },
    settings: db.settings,
    announcements: db.announcements.slice(-30).reverse(),
    time,
    rev: db.rev,
  }
  if (db.settings.maintenance && !u.owner) return base
  const rooms = db.rooms.filter(
    (r) =>
      r.members.includes(u.id) &&
      !(
        r.hidden?.[u.id] &&
        !r.messages.some(
          (m) => m.time > r.hidden[u.id] && validMessage(db, u, m),
        )
      ),
  )
  const bot = db.users.find((x) => x.username === 'jonathan' && !x.banned)
  const stories = recentStories(db, u)
  const ids = new Set([
    u.id,
    ...(bot ? [bot.id] : []),
    ...u.blocked,
    ...rooms.flatMap((r) => r.members),
    ...stories.map((s) => s.by),
  ])
  const users = {}
  await Promise.all(
    [...ids].map(async (id) => {
      const a = findUser(db, id)
      if (!a) return
      const x = (users[id] = person(a))
      if (blocked(a, u) || a.banned) {
        x.bio = ''
        x.seen = null
        x.unavailable = true
        return
      }
      const flag = await hint('active-' + id)
      if (flag?.seen) x.seen = flag.seen
      if (
        flag?.typing &&
        flag.seen > time - 4700 &&
        rooms.some((r) => r.id === flag.typing)
      )
        x.typing = flag.typing
    }),
  )
  const list = rooms
    .map((r) => {
      const msgs = r.messages.filter(
        (m) => validMessage(db, u, m) && m.time > clearedAt(r, u.id),
      )
      const last = msgs.at(-1)
      const info = {
        id: r.id,
        group: r.group,
        title: r.title,
        admin: r.admin,
        members: r.members,
        created: r.created,
        last: last ? cleanMessage(u, last) : null,
        read: r.read,
        pinned: (r.pinned || []).filter((id) =>
          msgs.some((m) => m.id === id && !m.deleted),
        ),
        unread: msgs.filter(
          (m) => m.by !== u.id && !m.deleted && m.time > (r.read[u.id] || 0),
        ).length,
      }
      if (b.room === r.id) {
        const limit = Math.max(60, Math.min(500, Number(b.limit) || 60))
        info.messages = msgs.slice(-limit).map((m) => cleanMessage(u, m))
        info.older = msgs.length > limit
      }
      return info
    })
    .sort((a, b) => (b.last?.time || b.created) - (a.last?.time || a.created))
  const calls = db.settings.features.calls
    ? db.calls
        .filter(
          (c) =>
            (c.to === u.id || c.from === u.id) &&
            visible(db, u, c.from) &&
            visible(db, u, c.to) &&
            c.time > time - 86400000,
        )
        .slice(-25)
        .reverse()
        .map((c) => {
          const { offer, answer, reoffer, reanswer, ...meta } = c
          if (c.ended) return meta
          const out = { ...meta }
          if (c.time > time - 70000) {
            if (offer) out.offer = offer
            if (answer) out.answer = answer
          }
          if (c.reTime && c.reTime > time - 70000) {
            if (reoffer) out.reoffer = reoffer
            if (reanswer) out.reanswer = reanswer
          }
          return out
        })
    : []
  const response = {
    ...base,
    rooms: list,
    jonathan: bot && !blocked(bot, u) ? person(bot) : null,
    stories,
    users,
    calls,
    canClaim: !db.users.some((x) => x.owner),
  }
  if (u.owner && b.admin)
    response.admin = {
      users: await Promise.all(
        db.users
          .filter((a) => !a.removed)
          .map(async (a) => ({
            ...person(a),
            seen: (await hint('active-' + a.id))?.seen || a.seen,
            banned: !!a.banned,
            owner: !!a.owner,
          })),
      ),
      reports: db.reports.slice(-100).reverse(),
      chats: db.rooms.length,
      messages: db.rooms.reduce((n, r) => n + r.messages.length, 0),
      bytes: db.files.reduce((n, f) => n + f.size, 0),
    }
  return response
}
export function search(db, u, q) {
  allowed(db, u)
  const term = str(q, 25).replace(/^@/, '').toLowerCase()
  if (term.length < 2) return []
  return db.users
    .filter(
      (a) =>
        a !== u &&
        !a.banned &&
        !blocked(a, u) &&
        a.username.startsWith(term) &&
        // kontak yang udah dihapus ga nongol di saran cari, kecuali
        // username-nya diketik lengkap persis buat nambahin lagi
        (!(u.removedContacts || []).includes(a.id) || a.username === term),
    )
    .sort((a, b) => a.username.localeCompare(b.username))
    .slice(0, 15)
    .map(person)
}
export function mutate(db, u, b, raw, upload) {
  const now = Date.now(),
    act = b.action
  const result = { remove: [], notify: [] }
  const unlink = (f) => {
    if (f) {
      result.remove.push(f.id)
      db.files = db.files.filter((file) => file.id !== f.id)
    }
  }
  db.stories = db.stories.filter((s) => {
    if (s.time > now - 86400000) return true
    unlink(s.file)
    return false
  })
  db.calls = db.calls.filter((c) => c.time > now - 86400000)
  db.calls.forEach((c) => {
    if (c.time < now - 70000 || c.ended) {
      delete c.offer
      delete c.answer
      if (!c.answered && !c.ended) c.ended = c.time + 70000
    }
    if (c.reTime && c.reTime < now - 70000) {
      delete c.reoffer
      delete c.reanswer
    }
    // panggilan yang udah dijawab tapi dua-duanya berhenti heartbeat
    // (tab ditutup / jaringan mati) jangan menggantung selamanya
    if (c.answered && !c.ended) {
      const last = Math.max(c.answered, ...Object.values(c.seen || {}))
      if (last < now - 45000) {
        c.ended = last + 45000
        c.reason = c.reason || 'left'
        delete c.offer
        delete c.answer
        delete c.reoffer
        delete c.reanswer
      }
    }
  })
  u.seen = now
  if (act === 'logout') {
    db.sessions = db.sessions.filter((s) => s.hash !== hash(raw))
    u.subscriptions = u.subscriptions.filter((x) => x.session !== hash(raw))
    return result
  }
  if (act === 'claim') {
    check(
      !db.users.some((a) => a.owner) && ownerKey(b.code),
      'Kode tidak cocok atau sudah digunakan.',
      400,
    )
    u.owner = true
    u.verified = true
    return result
  }
  allowed(db, u)
  if (act === 'removeAccount') {
    check(!u.owner && !!u.password && b.confirm === u.username)
    for (const f of db.files.filter((f) => f.owner === u.id)) unlink(f)
    db.sessions = db.sessions.filter((s) => s.user !== u.id)
    db.stories = db.stories.filter((s) => s.by !== u.id)
    db.calls = db.calls.filter((c) => c.to !== u.id && c.from !== u.id)
    for (const r of db.rooms) {
      if (!r.members.includes(u.id)) continue
      r.messages = r.messages.filter((m) => m.by !== u.id)
      for (const m of r.messages) delete m.reactions[u.id]
      delete r.read[u.id]
      if (r.group) {
        r.members = r.members.filter((id) => id !== u.id)
        if (r.admin === u.id) r.admin = r.members[0]
      }
    }
    for (const a of db.users) a.blocked = a.blocked.filter((id) => id !== u.id)
    const removed = new Set([
      ...db.users.filter((a) => a.removed).map((a) => a.id),
      u.id,
    ])
    db.rooms = db.rooms.filter((r) => r.members.some((id) => !removed.has(id)))
    db.users = db.users
      .filter(
        (a) =>
          !removed.has(a.id) || db.rooms.some((r) => r.members.includes(a.id)),
      )
      .map((a) =>
        a.id !== u.id
          ? a
          : {
              id: u.id,
              name: 'Akun dihapus',
              username: 'terhapus_' + uid(),
              avatar: 0,
              blocked: [],
              subscriptions: [],
              removed: true,
              banned: true,
            },
      )
    return result
  }
  if (act === 'admin') {
    check(u.owner)
    if (b.task === 'maintenance') {
      db.settings.maintenance = !!b.on
      db.settings.reason = str(b.reason, 250)
      if (b.on) db.calls.forEach((c) => (c.ended = true))
    } else if (b.task === 'feature') {
      check(Object.hasOwn(db.settings.features, b.key))
      db.settings.features[b.key] = !!b.on
      if (b.key === 'calls' && !b.on) db.calls.forEach((c) => (c.ended = true))
    } else if (b.task === 'announce') {
      const item = {
        id: uid(),
        text: str(b.text, 700),
        version: str(b.version, 30, false),
        time: now,
      }
      db.announcements.push(item)
      result.notify = db.users
        .filter((a) => a.id !== u.id && !a.banned)
        .map((a) => a.id)
      result.body = 'Ada pengumuman baru dari KAIZO Chat.'
    } else if (b.task === 'resolve') {
      const report = db.reports.find((x) => x.id === b.id)
      check(report)
      report.resolved = true
    } else {
      const a = findUser(db, b.id)
      check(a && !a.owner && !a.removed && ['ban', 'verify'].includes(b.task))
      if (b.task === 'ban') {
        a.banned = !!b.on
        if (a.banned) {
          a.subscriptions = []
          db.sessions = db.sessions.filter((s) => s.user !== a.id)
          db.calls.forEach((c) => {
            if ([c.to, c.from].includes(a.id)) c.ended = true
          })
        }
      } else a.verified = !!b.on
    }
  } else if (act === 'profile') {
    u.name = str(b.name, 36)
    u.bio = str(b.bio, 120, false)
    check(
      Number.isInteger(b.avatar) && b.avatar >= 0 && b.avatar < 8,
      'Avatar tidak tersedia.',
      400,
    )
    u.avatar = b.avatar
    if (b.username != null) {
      const name = str(b.username, 24).toLowerCase()
      check(
        /^[a-z0-9_]{3,24}$/.test(name) &&
          !db.users.some((x) => x.id !== u.id && x.username === name),
        'Username tidak tersedia.',
        400,
      )
      u.username = name
    }
  } else if (act === 'photo') {
    unlink(db.files.find((f) => f.id === u.photo))
    u.photo = null
    if (upload) {
      db.files.push({ ...upload, owner: u.id, profile: true })
      u.photo = upload.id
    }
  } else if (act === 'subscribe') {
    const sub = b.sub
    u.subscriptions = u.subscriptions.filter((s) => s.session !== hash(raw))
    if (sub) {
      const endpoint = str(sub.endpoint, 2048)
      let url
      try {
        url = new URL(endpoint)
      } catch {
        check(false)
      }
      check(
        url.protocol === 'https:' &&
          !url.port &&
          !url.username &&
          !url.password &&
          /^(fcm\.googleapis\.com|(?:[a-z0-9-]+\.)*push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)*push\.apple\.com|(?:[a-z0-9-]+\.)*notify\.windows\.com)$/.test(
            url.hostname,
          ),
      )
      db.users.forEach(
        (x) =>
          (x.subscriptions = x.subscriptions.filter(
            (s) => s.endpoint !== endpoint,
          )),
      )
      u.subscriptions.push({
        endpoint,
        keys: {
          auth: str(sub.keys?.auth, 64),
          p256dh: str(sub.keys?.p256dh, 200),
        },
        session: hash(raw),
      })
      u.subscriptions = u.subscriptions.slice(-5)
    }
  } else if (act === 'block' || act === 'report') {
    const a = findUser(db, b.id)
    check(a && a.id !== u.id)
    if (act === 'block') {
      u.blocked = u.blocked.filter((id) => id !== a.id)
      if (b.on) u.blocked.push(a.id)
      db.calls.forEach((c) => {
        if ([c.to, c.from].includes(a.id) && [c.to, c.from].includes(u.id))
          c.ended = true
      })
    } else
      db.reports.push({
        id: uid(),
        by: u.id,
        who: a.id,
        text: str(b.text, 350),
        time: now,
      })
  } else if (act === 'create') {
    check(
      Array.isArray(b.people) && b.people.length > 0 && b.people.length < 32,
      'Pilih teman terlebih dahulu.',
      400,
    )
    const members = [...new Set([u.id, ...b.people])]
    check(
      members.every((id) => visible(db, u, id)) && members.length >= 2,
      'Ada anggota yang tidak tersedia.',
      400,
    )
    const group = !!b.group
    if (group) feature(db, 'groups')
    else check(members.length === 2)
    const exist =
      !group &&
      db.rooms.find(
        (r) => !r.group && members.every((id) => r.members.includes(id)),
      )
    if (exist) {
      const wasHidden = !!exist.hidden?.[u.id]
      if (exist.hidden) delete exist.hidden[u.id]
      u.removedContacts = (u.removedContacts || []).filter(
        (id) => !members.includes(id),
      )
      return wasHidden
        ? { room: exist.id }
        : { room: exist.id, unchanged: true }
    }
    u.removedContacts = (u.removedContacts || []).filter(
      (id) => !members.includes(id),
    )
    const r = {
      id: uid(),
      title: group ? str(b.title, 55) : '',
      members,
      group,
      admin: group ? u.id : null,
      created: now,
      messages: [],
      read: {},
      pinned: [],
    }
    db.rooms.push(r)
    result.room = r.id
  } else if (act === 'story' || act === 'removeStory') {
    feature(db, 'stories')
    if (act === 'story') {
      check(
        db.stories.filter((s) => s.by === u.id).length < 20,
        'Batas 20 status aktif tercapai.',
        400,
      )
      const s = {
        id: uid(),
        by: u.id,
        time: now,
        text: str(b.text, 450, !upload),
        color: [0, 1, 2, 3].includes(b.color) ? b.color : 0,
      }
      if (upload) {
        feature(db, 'files')
        check(['image', 'video'].includes(upload.type))
        s.file = upload
        db.files.push({ ...upload, owner: u.id })
      }
      db.stories.push(s)
    } else {
      const s = db.stories.find((s) => s.id === b.id && s.by === u.id)
      check(s)
      unlink(s.file)
      db.stories = db.stories.filter((x) => x !== s)
    }
  } else if (act === 'mute') {
    const room = roomFor(db, u, b.room)
    u.muted = (u.muted || []).filter((id) => id !== room.id)
    if (b.on) u.muted.push(room.id)
  } else if (act === 'storyReact') {
    feature(db, 'stories')
    const s = recentStories(db, u).find((x) => x.id === b.id)
    check(s, 'Status tidak ditemukan.', 404)
    check(
      ['❤️', '😂', '🔥', '👍', '😭', '😮', '👏', '🥲'].includes(b.emoji),
    )
    s.reactions = s.reactions || {}
    if (s.reactions[u.id] === b.emoji) delete s.reactions[u.id]
    else s.reactions[u.id] = b.emoji
    if (s.by !== u.id) {
      result.notify = [s.by]
      result.body = 'Seseorang bereaksi ke statusmu.'
    }
  } else {
    const r = roomFor(db, u, b.room)
    if (
      act === 'clearChat' ||
      act === 'deleteChat' ||
      act === 'deleteContact' ||
      act === 'leaveGroup'
    ) {
      if (act === 'leaveGroup') {
        check(r.group, 'Ini bukan grup.', 400)
        r.members = r.members.filter((id) => id !== u.id)
        if (r.admin === u.id) r.admin = r.members[0] || null
        delete r.read[u.id]
        if (r.cleared) delete r.cleared[u.id]
        if (r.hidden) delete r.hidden[u.id]
        u.muted = (u.muted || []).filter((id) => id !== r.id)
        if (!r.members.length)
          db.rooms = db.rooms.filter((x) => x.id !== r.id)
        result.room = r.id
        result.left = true
      } else {
        // jonathan pin paling atas ala meta ai: riwayatnya boleh
        // dibersihin, tapi chat/kontaknya ga bisa dihapus permanen
        if (act !== 'clearChat')
          check(
            !isJonathanRoom(db, r),
            'Jonathan AI nggak bisa dihapus, tapi riwayatnya bisa dibersihin.',
            400,
          )
        if (act === 'deleteContact')
          check(!r.group, 'Kontak cuma buat chat pribadi.', 400)
        r.cleared = {
          ...(r.cleared || {}),
          [u.id]: r.messages.at(-1)?.time || now,
        }
        r.read[u.id] = now
        if (act !== 'clearChat')
          r.hidden = { ...(r.hidden || {}), [u.id]: now }
        if (act === 'deleteContact') {
          const peer = r.members.find((id) => id !== u.id)
          check(peer)
          u.removedContacts = [
            ...new Set([...(u.removedContacts || []), peer]),
          ]
        }
        result.room = r.id
      }
    } else if (act === 'read') {
      const time = r.messages.find((m) => m.id === b.id)?.time || 0
      if ((r.read[u.id] || 0) >= time) return { unchanged: true }
      r.read[u.id] = time
    } else if (act === 'send') {
      canWrite(db, u, r)
      if (upload) feature(db, upload.type === 'voice' ? 'voice' : 'files')
      const sticker =
        Number.isInteger(b.sticker) && b.sticker >= 0 && b.sticker < 8
          ? b.sticker
          : null
      const nonce = str(b.nonce, 60)
      if (r.messages.some((m) => m.by === u.id && m.nonce === nonce))
        return { unchanged: true, remove: upload ? [upload.id] : [] }
      const m = {
        id: uid(),
        by: u.id,
        time: Math.max(now, (r.messages.at(-1)?.time || 0) + 1),
        text: str(
          b.text,
          3500,
          !upload &&
            sticker === null &&
            !(
              b.location &&
              typeof b.location.lat === 'number' &&
              typeof b.location.lng === 'number' &&
              Math.abs(b.location.lat) <= 90 &&
              Math.abs(b.location.lng) <= 180
            ),
        ),
        sticker,
        reactions: {},
        nonce,
      }
      if (
        b.location &&
        typeof b.location.lat === 'number' &&
        typeof b.location.lng === 'number' &&
        Math.abs(b.location.lat) <= 90 &&
        Math.abs(b.location.lng) <= 180
      )
        m.location = { lat: b.location.lat, lng: b.location.lng }
      if (b.reply) {
        const old = r.messages.find((x) => x.id === b.reply)
        check(old && !old.deleted && validMessage(db, u, old))
        m.reply = old.id
      }
      if (upload) {
        m.file = upload
        db.files.push({ ...upload, owner: u.id, room: r.id })
      }
      r.messages.push(m)
      if (r.hidden) delete r.hidden[u.id]
      r.read[u.id] = m.time
      result.room = r.id
      result.notify = r.members.filter(
        (id) =>
          id !== u.id &&
          visible(db, u, id) &&
          !(findUser(db, id).muted || []).includes(r.id),
      )
      result.body = 'Ada pesan baru di KAIZO Chat.'
    } else if (act === 'call') {
      canWrite(db, u, r)
      feature(db, 'calls')
      check(!r.group)
      if (b.task === 'offer') {
        const to = r.members.find((id) => id !== u.id)
        const active = db.calls.find(
          (c) =>
            !c.ended &&
            c.time > now - 60000 &&
            r.members.some((id) => [c.to, c.from].includes(id)),
        )
        if (active) {
          // nelpon barengan (glare): panggilan lawan yang udah masuk duluan
          // yang menang, penelpon kedua dikasih offer-nya buat dijawab
          if (
            active.room === r.id &&
            active.from === to &&
            active.to === u.id &&
            !active.answered &&
            active.offer
          ) {
            active.seen = { ...(active.seen || {}), [u.id]: now }
            result.call = active.id
            result.glare = true
            result.offer = active.offer
            result.video = !!active.video
            result.room = r.id
          } else
            check(false, 'Salah satu pengguna lagi dalam panggilan lain.', 409)
        } else {
          db.calls.push({
            id: uid(),
            time: now,
            room: r.id,
            from: u.id,
            to,
            video: !!b.video,
            offer: str(b.sdp, 50000),
            seen: { [u.id]: now },
            flags: {},
          })
          result.call = db.calls.at(-1).id
          result.notify = [to]
          result.room = r.id
          result.body = 'Ada panggilan masuk.'
        }
      } else {
        const c = db.calls.find(
          (c) =>
            c.id === b.id && c.room === r.id && [c.from, c.to].includes(u.id),
        )
        check(c, 'Panggilan tidak ditemukan.', 404)
        c.seen = { ...(c.seen || {}), [u.id]: now }
        if (b.task === 'answer') {
          check(
            u.id === c.to && !c.ended && !c.answered && c.time > now - 60000,
          )
          c.answer = str(b.sdp, 50000)
          c.answered = now
        } else if (b.task === 'ringing') {
          check(u.id === c.to && !c.ended && !c.answered)
          c.ringing = now
        } else if (b.task === 'ping') {
          c.flags = {
            ...(c.flags || {}),
            [u.id]: { muted: !!b.muted, paused: !!b.paused },
          }
        } else if (b.task === 'reoffer') {
          check(!c.ended && c.answered)
          c.reoffer = str(b.sdp, 50000)
          c.reofferBy = u.id
          c.reTime = now
          delete c.reanswer
        } else if (b.task === 'reanswer') {
          check(!c.ended && c.reoffer && c.reofferBy !== u.id)
          c.reanswer = str(b.sdp, 50000)
        } else {
          check(b.task === 'end')
          if (!c.ended) {
            c.ended = now
            c.reason = ['rejected', 'timeout', 'left', 'hangup'].includes(
              b.reason,
            )
              ? b.reason
              : 'hangup'
          }
          delete c.offer
          delete c.answer
          delete c.reoffer
          delete c.reanswer
        }
        result.call = c.id
        result.room = r.id
      }
    } else if (act === 'forward') {
      canWrite(db, u, r)
      const src = roomFor(db, u, b.from)
      const sm = src.messages.find((x) => x.id === b.id && !x.deleted)
      check(sm && validMessage(db, u, sm), 'Pesan tidak ditemukan.', 404)
      const nonce = str(b.nonce, 60)
      if (r.messages.some((x) => x.by === u.id && x.nonce === nonce))
        return { unchanged: true }
      const fm = {
        id: uid(),
        by: u.id,
        time: Math.max(now, (r.messages.at(-1)?.time || 0) + 1),
        text: sm.sticker === null ? str(sm.text, 3500, false) : '',
        sticker: sm.sticker,
        reactions: {},
        nonce,
        forwarded: true,
      }
      r.messages.push(fm)
      if (r.hidden) delete r.hidden[u.id]
      r.read[u.id] = fm.time
      result.room = r.id
      result.notify = r.members.filter(
        (id) =>
          id !== u.id &&
          visible(db, u, id) &&
          !(findUser(db, id).muted || []).includes(r.id),
      )
      result.body = 'Ada pesan baru di KAIZO Chat.'
    } else {
      const m = r.messages.find((x) => x.id === b.id && !x.deleted)
      check(m, 'Pesan sudah tidak ada.', 404)
      if (act === 'react') {
        canWrite(db, u, r)
        check(
          validMessage(db, u, m) &&
            ['❤️', '😂', '🔥', '👍', '😭', '😮', '👏', '🥲'].includes(b.emoji),
        )
        if (m.reactions[u.id] === b.emoji) delete m.reactions[u.id]
        else m.reactions[u.id] = b.emoji
      } else if (act === 'pin') {
        canWrite(db, u, r)
        check(validMessage(db, u, m))
        const kept = (r.pinned || []).filter((x) => x !== m.id)
        r.pinned =
          kept.length === (r.pinned || []).length
            ? [...kept, m.id].slice(-3)
            : kept
      } else if (act === 'edit') {
        check(m.by === u.id && m.sticker === null)
        canWrite(db, u, r)
        m.text = str(b.text, 3500)
        m.edited = now
      } else if (act === 'delete') {
        check(m.by === u.id)
        unlink(m.file)
        delete m.file
        delete m.location
        m.text = ''
        m.sticker = null
        m.deleted = true
        delete m.reply
        m.reactions = {}
        if (r.pinned) r.pinned = r.pinned.filter((x) => x !== m.id)
      } else check(false, 'Aksi tidak dikenal.', 400)
    }
  }
  if (upload)
    check(
      db.files.reduce((n, f) => n + f.size, 0) < 650 * 1024 * 1024 &&
        db.files
          .filter((f) => f.owner === u.id)
          .reduce((n, f) => n + f.size, 0) <
          64 * 1024 * 1024,
      'Ruang file penuh. Hapus beberapa lampiran dulu.',
      400,
    )
  return result
}
