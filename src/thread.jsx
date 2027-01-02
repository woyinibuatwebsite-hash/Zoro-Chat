import { useRef, useState, useEffect, useLayoutEffect } from 'react'
import {
  ArrowLeft,
  Phone,
  Video,
  EllipsisVertical,
  Smile,
  Paperclip,
  Mic,
  Send,
  ChevronDown,
  CheckCheck,
  X,
  Reply,
  Edit3,
  Trash2,
  Copy,
  Flag,
  ShieldBan,
  Info,
  Square,
  Search,
  ArrowDown,
  Pin,
  PinOff,
  Forward,
  MapPin,
  Bell,
  BellOff,
  Sticker,
  Users,
  FileText,
  ImagePlus,
  Download,
  Eraser,
  UserX,
  LogOut,
} from 'lucide-react'
import {
  Avatar,
  urlOf,
  Name,
  Btn,
  Modal,
  Loader,
  MediaView,
  call,
  when,
  clock,
  day,
  other,
  nameOf,
  online,
  label,
} from './ui'
const stickers = [
  ['😸', 'Siap!'],
  ['🤩', 'Gas!'],
  ['🥹', 'Makasih'],
  ['😂', 'WKWK'],
  ['🤙', 'Santai'],
  ['😴', 'Zzz…'],
  ['🙌', 'Mantap!'],
  ['👀', 'Serius?'],
]
const reactions = ['❤️', '😂', '🔥', '👍', '😭', '😮', '👏', '🥲']
const emoji = [
  ...reactions,
  '😀',
  '😁',
  '😆',
  '😅',
  '🤣',
  '😉',
  '😊',
  '🥰',
  '😍',
  '😘',
  '😜',
  '🫠',
  '🫡',
  '🤭',
  '🤔',
  '🥺',
  '😆',
  '😎',
  '🤩',
  '😔',
  '😑',
  '😵‍💫',
  '😤',
  '😱',
  '🙃',
  '😋',
  '🤨',
  '🫶',
  '😴',
  '💀',
  '🤝',
  '💪',
  '👋',
  '🙏',
  '✨',
  '💜',
  '🍥',
  '🌙',
  '🦊',
  '🎉',
  '🗿',
]
function Stamp({ num }) {
  if (!stickers[num]) return null
  return (
    <div className={'stamp stamp' + num}>
      <span>{stickers[num][0]}</span>
      <b>{stickers[num][1]}</b>
    </div>
  )
}
function Member({ a, me, act, close }) {
  const [report, write] = useState(''),
    [err, setErr] = useState('')
  const blocked = (me.blocked || []).includes(a?.id)
  if (!a) return <p className="note">Pengguna tidak tersedia.</p>
  return (
    <div className="stack">
      <div className="row">
        <Avatar a={a} size={58} />
        <div className="flex">
          <Name a={a} />
          <small>@{a.username}</small>
        </div>
      </div>
      {a.photo && (
        <div className="photoFull">
          <img src={urlOf({ id: a.photo })} alt={'Foto profil ' + a.name} />
          <a
            className="saveMedia"
            href={urlOf({ id: a.photo }) + '&save=1'}
            download={'foto-' + a.username + '.jpg'}
          >
            <Download size={17} /> Download foto
          </a>
        </div>
      )}
      {a.bio && <p className="wrap">{a.bio}</p>}
      {a.id !== me.id && (
        <>
          <button
            className="secondary"
            onClick={async () => {
              if (await act('block', { id: a.id, on: !blocked })) close()
            }}
          >
            <ShieldBan />
            {blocked ? 'Buka blokir' : 'Blokir pengguna'}
          </button>
          <textarea
            maxLength={350}
            placeholder="Alasan melaporkan pengguna"
            value={report}
            onChange={(e) => write(e.target.value)}
          />
          <button
            className="secondary red"
            disabled={!report.trim()}
            onClick={async () => {
              if (await act('report', { id: a.id, text: report }))
                setErr('Laporan terkirim ke developer.')
              else setErr('Laporan gagal dikirim.')
            }}
          >
            <Flag />
            Kirim laporan
          </button>
          {err && <p>{err}</p>}
        </>
      )}
    </div>
  )
}
export default function Thread({
  d,
  room: r,
  back,
  act,
  toast,
  phone,
  wall,
  more,
}) {
  const [text, set] = useState(''),
    [modal, open] = useState(''),
    [person, user] = useState(),
    [op, menu] = useState(''),
    [fwd, forward] = useState(null),
    [quote, reply] = useState(null),
    [target, edit] = useState(null),
    [picker, pick] = useState(''),
    [busy, wait] = useState(false),
    [photo, zoom] = useState(''),
    [rec, recording] = useState(false),
    [secs, count] = useState(0),
    [query, find] = useState(''),
    [filter, showSearch] = useState(false),
    [bottom, near] = useState(true)
  const scroll = useRef(),
    input = useRef(),
    file = useRef(),
    lastTyping = useRef(0),
    recorder = useRef(),
    lastRead = useRef(null),
    before = useRef(),
    stick = useRef(true),
    stopping = useRef(false)
  const u = d.me,
    a = other(r, d),
    members = r.members.map((id) => d.users[id]).filter(Boolean),
    typing = [...members, d.jonathan && d.users[d.jonathan.id]]
      .filter(
        (x, i, all) =>
          x && all.findIndex((y) => y?.id === x.id) === i,
      )
      .filter((x) => x.id !== u.id && x.typing === r.id),
    f = d.settings.features
  const muted = r.group ? !f.groups : !a || a.unavailable
  const messages = r.messages || [],
    m = messages.find((x) => x.id === op),
    last = messages.at(-1),
    pins = (r.pinned || [])
      .map((id) => messages.find((x) => x.id === id && !x.deleted))
      .filter(Boolean)
  const status = typing.length
    ? (r.group || typing[0].username === 'jonathan'
        ? typing[0].name + ' '
        : '') + 'mengetik…'
    : r.group
      ? r.members.length + ' anggota'
      : muted
        ? 'Tidak tersedia'
        : online(a, d.time)
          ? 'Online'
          : a?.seen
            ? 'Terakhir dilihat ' + day(a.seen) + ' ' + clock(a.seen)
            : '@' + a?.username
  const filtered =
    filter && query
      ? messages.filter((m) =>
          label(m).toLowerCase().includes(query.toLowerCase()),
        )
      : messages
  function bottomNow() {
    const el = scroll.current
    if (el) {
      el.scrollTop = el.scrollHeight
      near(true)
    }
  }
  useLayoutEffect(() => {
    const el = scroll.current
    if (before.current && before.current.first !== messages[0]?.id) {
      el.scrollTop = el.scrollHeight - before.current.h
      before.current = null
      return
    }
    if (stick.current || bottom || last?.by === u.id) {
      bottomNow()
      stick.current = false
    }
  }, [last?.id, messages[0]?.id, filter])
  useEffect(() => {
    if (
      !last ||
      lastRead.current === last.id ||
      !bottom ||
      filter ||
      !r.unread ||
      document.hidden
    )
      return
    lastRead.current = last.id
    call('read', { room: r.id, id: last.id }).catch(
      () => (lastRead.current = null),
    )
  }, [last?.id, bottom, r.unread, d.time, filter])
  useEffect(() => {
    const t = rec && setInterval(() => count((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [rec])
  useEffect(() => {
    if (secs >= 120 && rec) stopRec(true)
  }, [secs])
  useEffect(
    () => () => {
      stopping.current = true
      const cur = recorder.current
      if (cur) {
        cur.onstop = null
        if (cur.state === 'recording') cur.stop()
        cur.stream.getTracks().forEach((t) => t.stop())
      }
    },
    [],
  )
  function setDraft(s) {
    set(s)
    const now = Date.now()
    if (!s || now - lastTyping.current > 2800) {
      lastTyping.current = now
      call('typing', { room: r.id, on: !!s }).catch(() => {})
    }
  }
  async function send({ attachment, sticker, voice } = {}) {
    if (busy || muted) return
    const value = (voice || sticker !== undefined ? '' : text).trim()
    if (!value && !attachment && sticker === undefined) return
    if (attachment && attachment.size > 50 * 1024 * 1024)
      return toast('Maksimal 50 MB per file.')
    wait(true)
    pick('')
    let result
    if (target)
      result = await act('edit', { id: target.id, room: r.id, text: value })
    else if (attachment && attachment.size > 4 * 1024 * 1024) {
      const mime = (attachment.type || 'application/octet-stream').split(';')[0]
      try {
        const info = await call('uploadUrl', {
          name: attachment.name,
          size: attachment.size,
          mime,
        })
        const put = await fetch(info.upload, {
          method: 'PUT',
          headers: { 'content-type': mime, 'x-upsert': 'true' },
          body: attachment,
        })
        if (!put.ok) throw new Error('upload gagal')
        result = await act('send', {
          room: r.id,
          text: value,
          reply: quote?.id,
          external: {
            id: info.id,
            name: attachment.name,
            size: attachment.size,
            mime,
          },
          nonce: crypto.randomUUID(),
        })
      } catch (e) {
        wait(false)
        return toast('Gagal mengunggah file besar. Coba lagi.')
      }
    } else
      result = await act(
        'send',
        {
          room: r.id,
          text: value,
          sticker,
          reply: quote?.id,
          nonce: crypto.randomUUID(),
        },
        attachment,
      )
    if (result) {
      if (!voice && sticker === undefined) set('')
      reply(null)
      edit(null)
      stick.current = true
      requestAnimationFrame(bottomNow)
    }
    wait(false)
  }
  async function record() {
    if (recorder.current?.state === 'recording' || recorder.current === 'starting') return
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
      return toast('Browser ini belum mendukung rekaman.')
    recorder.current = 'starting'
    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (stopping.current) {
        stream.getTracks().forEach((t) => t.stop())
        recorder.current = null
        return
      }
      const type = [
        'audio/webm;codecs=opus',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ].find((t) => MediaRecorder.isTypeSupported(t))
      const recorderInstance = new MediaRecorder(
          stream,
          type ? { mimeType: type } : {},
        ),
        parts = []
      recorder.current = recorderInstance
      recorderInstance.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data)
      }
      recorderInstance.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        recording(false)
        recorder.current = null
        count(0)
        if (recorderInstance.post && parts.length && !stopping.current) {
          const fileType = recorderInstance.mimeType.split(';')[0]
          send({
            attachment: new File(
              parts,
              'Pesan suara.' + fileType.split('/')[1],
              { type: fileType },
            ),
            voice: true,
          })
        }
      }
      recorderInstance.start()
      recording(true)
      count(0)
      pick('')
    } catch {
      recorder.current = null
      stream?.getTracks().forEach((t) => t.stop())
      toast('Izinkan akses mikrofon buat merekam pesan.')
    }
  }
  function stopRec(post) {
    const current = recorder.current
    if (current?.state === 'recording') {
      current.post = post
      current.stop()
    }
  }
  function sendLocation() {
    if (busy || muted) return
    if (!navigator.geolocation)
      return toast('Perangkat tidak mendukung lokasi.')
    wait(true)
    toast('Mengambil lokasi…')
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const ok = await act('send', {
          room: r.id,
          text: '',
          reply: quote?.id,
          location: { lat: pos.coords.latitude, lng: pos.coords.longitude },
          nonce: crypto.randomUUID(),
        })
        if (ok) {
          reply(null)
          stick.current = true
          requestAnimationFrame(bottomNow)
        }
        wait(false)
      },
      () => {
        wait(false)
        toast('Izinkan akses lokasi di browser.')
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }
  function toMember(x) {
    user(x)
    open('Profil')
  }
  function action(x, fn, icon, cls = '') {
    const I = icon
    return (
      <button type="button" className={'row action ' + cls} onClick={fn}>
        <I size={18} />
        {x}
      </button>
    )
  }
  function openQuote(id) {
    const el = document.getElementById('m' + id)
    if (!el) return toast('Muat pesan sebelumnya dulu.')
    el.scrollIntoView({ block: 'center' })
    el.animate([{ opacity: 0.3 }, { opacity: 1 }], {
      duration: 550,
      iterations: 2,
    })
  }
  const wallpaper = wall.startsWith('data:image/')
    ? {
        backgroundImage:
          'linear-gradient(#08071499,#080714bb),url("' + wall + '")',
      }
    : undefined
  return (
    <main
      className={'stage thread bg-' + (wallpaper ? 'custom' : wall)}
      style={wallpaper}
    >
      <header className="threadTop row">
        <Btn icon={ArrowLeft} cls="mobile" label="Kembali" onClick={back} />
        <button
          className="row flex about"
          onClick={() => (r.group ? open('Anggota grup') : toMember(a))}
        >
          <Avatar
            a={a}
            size={44}
            group={r.group}
            active={!r.group && online(a, d.time)}
          />
          <div className="flex">
            {r.group ? <b className="cut">{r.title}</b> : <Name a={a} />}
            <small
              className={
                'cut ' +
                (typing.length || (!r.group && online(a, d.time))
                  ? 'bright'
                  : '')
              }
            >
              {status}
            </small>
          </div>
        </button>
        {!r.group && f.calls && !muted && (
          <>
            <Btn
              icon={Video}
              label="Panggilan video"
              onClick={() => phone.start(r, true)}
            />
            <Btn
              icon={Phone}
              label="Telepon"
              onClick={() => phone.start(r, false)}
            />
          </>
        )}
        <Btn
          label="Menu chat"
          icon={EllipsisVertical}
          onClick={() => open('Menu chat')}
        />
      </header>
      {filter && (
        <div className="search inThread">
          <Search />
          <input
            autoFocus
            type="search"
            placeholder="Cari di pesan yang dimuat"
            value={query}
            onChange={(e) => find(e.target.value)}
          />
          <Btn
            label="Tutup pencarian"
            icon={X}
            onClick={() => {
              showSearch(false)
              find('')
            }}
          />
        </div>
      )}
      {pins.length > 0 && (
        <div className="pinbar">
          <Pin size={15} />
          <button className="flex cut" onClick={() => openQuote(pins[pins.length - 1].id)}>
            {label(pins[pins.length - 1])}
          </button>
          {pins.length > 1 && <span className="count">{pins.length}</span>}
        </div>
      )}
      <div
        className="history"
        ref={scroll}
        onClick={() => pick('')}
        onScroll={(e) => {
          const el = e.currentTarget
          near(el.scrollHeight - el.scrollTop - el.clientHeight < 100)
        }}
        onLoad={() => {
          if (bottom) bottomNow()
        }}
      >
        {r.older && messages.length < 500 && (
          <button
            className="date"
            onClick={() => {
              before.current = {
                h: scroll.current.scrollHeight,
                first: messages[0]?.id,
              }
              more()
            }}
          >
            Muat pesan sebelumnya
          </button>
        )}
        {!filtered.length && (
          <div className="welcome">
            <Avatar size={74} group={r.group} a={a} />
            <h3>{nameOf(r, d)}</h3>
            <small>
              {filter
                ? 'Pesan nggak ditemukan'
                : r.group
                  ? 'Sapa grup barumu!'
                  : 'Kirim pesan pertama ke @' + a?.username}
            </small>
          </div>
        )}
        {filtered.map((item, i) => {
          const mine = item.by === u.id,
            author = d.users[item.by],
            prev = filtered[i - 1],
            quoted = messages.find((y) => y.id === item.reply)
          const start =
            !prev ||
            new Date(prev.time).toDateString() !==
              new Date(item.time).toDateString()
          const reads = r.members.every((id) => (r.read?.[id] || 0) >= item.time)
          const rs = Object.values(item.reactions || {})
          return (
            <div key={item.id}>
              {start && (
                <div className="date">
                  {new Date(item.time).toDateString() ===
                  new Date().toDateString()
                    ? 'Hari ini'
                    : day(item.time)}
                </div>
              )}
              <div
                className={
                  'line ' +
                  (mine ? 'mine ' : '') +
                  (prev?.by === item.by ? 'compact' : '')
                }
                id={'m' + item.id}
              >
                <div
                  className={
                    'bubble ' + (item.sticker != null ? 'sticker' : '')
                  }
                  onContextMenu={(e) => {
                    e.preventDefault()
                    if (!item.deleted) menu(item.id)
                  }}
                >
                  {!mine && (r.group || author?.username === 'jonathan') && (
                    <button className="author" onClick={() => toMember(author)}>
                      {author?.name || 'Pengguna'}
                      {author?.username === 'jonathan' && (
                        <span className="aiBadge">AI</span>
                      )}
                    </button>
                  )}
                  {item.reply && (
                    <button
                      className="quote"
                      onClick={() => openQuote(item.reply)}
                    >
                      <b>
                        {quoted ? d.users[quoted.by]?.name : 'Pesan sebelumnya'}
                      </b>
                      <span className="cut">
                        {quoted ? label(quoted) : 'Ketuk untuk melihat'}
                      </span>
                    </button>
                  )}
                  {item.forwarded && !item.deleted && (
                    <small className="fwd">Diteruskan</small>
                  )}
                  {item.location && !item.deleted && (
                    <a
                      className="loccard"
                      href={
                        'https://www.google.com/maps?q=' +
                        item.location.lat +
                        ',' +
                        item.location.lng
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <MapPin size={18} />
                      <span className="flex">
                        Lokasi dibagikan
                        <small>Buka di peta</small>
                      </span>
                    </a>
                  )}
                  {item.file && !item.deleted && <MediaView f={item.file} onPhoto={zoom} save />}
                  {item.sticker != null && !item.deleted && <Stamp num={item.sticker} />}
                  {item.deleted ? (
                    <i className="removed">Pesan dihapus</i>
                  ) : (
                    item.text && (
                      <span className="msg wrap" dir="auto">
                        {item.text}
                      </span>
                    )
                  )}
                  <div className="time">
                    {item.edited && !item.deleted ? 'diedit ' : ''}
                    {clock(item.time)}
                    {mine && (
                      <CheckCheck size={16} className={reads ? 'seen' : ''} />
                    )}
                    {!item.deleted && (
                      <button
                        title="Opsi pesan"
                        aria-label="Opsi pesan"
                        onClick={() => menu(item.id)}
                      >
                        <ChevronDown size={14} />
                      </button>
                    )}
                  </div>
                  {rs.length > 0 && (
                    <button className="reactions" onClick={() => menu(item.id)}>
                      {[...new Set(rs)].join(' ')}{' '}
                      {rs.length > 1 ? rs.length : ''}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
      {!bottom && (
        <Btn
          icon={ArrowDown}
          cls="down"
          label="Pesan terkini"
          onClick={bottomNow}
        />
      )}
      <footer className="compose">
        {muted ? (
          <p className="note">
            {r.group
              ? 'Chat grup sedang dinonaktifkan.'
              : 'Pesan ke akun ini dinonaktifkan.'}
          </p>
        ) : (
          <>
            {(target || quote) && (
              <div className="row context">
                <div className="flex">
                  <small>
                    {target ? 'Edit pesan' : 'Balas ' + (d.users[quote.by]?.name || 'teman')}
                  </small>
                  <span className="cut">{label(target || quote)}</span>
                </div>
                <Btn
                  label="Batal"
                  icon={X}
                  onClick={() => {
                    if (target) set('')
                    edit(null)
                    reply(null)
                  }}
                />
              </div>
            )}
            {picker && (
              <div className="picker">
                <div className="pills">
                  <button
                    className={picker === 'emoji' ? 'selected' : ''}
                    onClick={() => pick('emoji')}
                  >
                    Emoji
                  </button>
                  <button
                    className={picker === 'sticker' ? 'selected' : ''}
                    onClick={() => pick('sticker')}
                  >
                    Stiker
                  </button>
                </div>
                <div className={'emojiGrid ' + picker}>
                  {picker === 'emoji'
                    ? emoji.map((x, i) => (
                        <button
                          key={i}
                          onClick={() => setDraft((text + x).slice(0, 3500))}
                        >
                          {x}
                        </button>
                      ))
                    : stickers.map((x, i) => (
                        <button
                          aria-label={x[1]}
                          key={i}
                          onClick={() => send({ sticker: i })}
                        >
                          <Stamp num={i} />
                        </button>
                      ))}
                </div>
              </div>
            )}
            {rec ? (
              <div className="row recorder">
                <Btn
                  icon={Trash2}
                  label="Batalkan rekaman"
                  cls="red"
                  onClick={() => stopRec(false)}
                />
                <span className="flex">
                  ● Merekam · {Math.floor(secs / 60)}:
                  {String(secs % 60).padStart(2, '0')}
                </span>
                <Btn
                  icon={Send}
                  label="Kirim rekaman"
                  cls="accent"
                  onClick={() => stopRec(true)}
                />
              </div>
            ) : (
              <div className="row composer">
                <div className="field">
                  {!target && (
                    <Btn
                      label="Emoji dan stiker"
                      icon={Smile}
                      onClick={() => pick(picker ? '' : 'emoji')}
                    />
                  )}
                  <textarea
                    rows={1}
                    ref={input}
                    disabled={busy}
                    placeholder={
                      target
                        ? 'Edit pesan'
                        : a?.username === 'jonathan' && !r.group
                          ? 'Tanya Jonathan apa aja…'
                          : 'Tulis pesan… @jonathan buat tanya AI'
                    }
                    value={text}
                    maxLength={3500}
                    onChange={(e) => setDraft(e.target.value)}
                    onFocus={() => pick('')}
                    onKeyDown={(e) => {
                      if (
                        e.key === 'Enter' &&
                        !e.nativeEvent.isComposing &&
                        !e.shiftKey &&
                        !matchMedia('(pointer:coarse)').matches
                      ) {
                        e.preventDefault()
                        send()
                      }
                    }}
                  />
                  {!target && (
                    <Btn
                      label="Kirim lokasi"
                      icon={MapPin}
                      disabled={busy}
                      onClick={sendLocation}
                    />
                  )}
                  {f.files && !target && (
                    <>
                      <Btn
                        label="Lampirkan file"
                        icon={Paperclip}
                        disabled={busy}
                        onClick={() => file.current.click()}
                      />
                      <input
                        hidden
                        ref={file}
                        type="file"
                        accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.zip,.xlsx,.pptx,.csv"
                        onChange={(e) => {
                          const f = e.target.files[0]
                          if (f) send({ attachment: f })
                          e.target.value = ''
                        }}
                      />
                    </>
                  )}
                </div>
                {busy ? (
                  <span className="icon">
                    <Loader />
                  </span>
                ) : text.trim() || target || !f.voice ? (
                  <Btn
                    icon={Send}
                    cls="accent"
                    label="Kirim pesan"
                    disabled={!text.trim()}
                    onClick={() => send()}
                  />
                ) : (
                  <Btn
                    icon={Mic}
                    label="Rekam pesan suara"
                    cls="accent"
                    onClick={record}
                  />
                )}
              </div>
            )}
          </>
        )}
      </footer>
      {m && !m.deleted && (
        <Modal title="Opsi pesan" close={() => menu('')}>
          <div className="reactionPicker">
            {reactions.map((x) => (
              <button
                key={x}
                className={m.reactions?.[u.id] === x ? 'selected' : ''}
                onClick={() => {
                  act('react', { room: r.id, id: m.id, emoji: x })
                  menu('')
                }}
              >
                {x}
              </button>
            ))}
          </div>
          {action(
            'Balas',
            () => {
              menu('')
              reply(m)
              edit(null)
              input.current.focus()
            },
            Reply,
          )}
          {action(
            (r.pinned || []).includes(m.id) ? 'Lepas sematan' : 'Sematkan',
            () => {
              act('pin', { room: r.id, id: m.id })
              menu('')
            },
            (r.pinned || []).includes(m.id) ? PinOff : Pin,
          )}
          {(m.text || m.sticker != null) &&
            action(
              'Teruskan',
              () => {
                menu('')
                forward(m)
              },
              Forward,
            )}
          {m.text &&
            action(
              'Salin teks',
              async () => {
                try {
                  await navigator.clipboard.writeText(m.text)
                  toast('Pesan disalin.')
                } catch {
                  toast('Akses papan klip ditolak.')
                }
                menu('')
              },
              Copy,
            )}
          {u.id === m.by &&
            m.text &&
            action(
              'Edit',
              () => {
                menu('')
                reply(null)
                edit(m)
                set(m.text)
                pick('')
                input.current.focus()
              },
              Edit3,
            )}
          {m.by === u.id &&
            action(
              'Hapus untuk semua',
              () => {
                open('Hapus pesan')
              },
              Trash2,
              'red',
            )}
        </Modal>
      )}
      {modal && (
        <Modal title={modal} close={() => open('')}>
          {modal === 'Hapus pesan' ? (
            <div className="stack">
              <p>Pesan ini akan dihapus untuk semua anggota chat.</p>
              <button
                className="primary danger"
                onClick={async () => {
                  if (await act('delete', { id: op, room: r.id })) {
                    menu('')
                    open('')
                  }
                }}
              >
                Hapus pesan
              </button>
            </div>
          ) : [
              'Bersihin chat',
              'Hapus chat',
              'Hapus kontak',
              'Keluar grup',
            ].includes(modal) ? (
            <div className="stack">
              <p>
                {modal === 'Bersihin chat'
                  ? 'Semua pesan di chat ini hilang dari layarmu aja. Chat-nya tetap ada di daftar, dan lawan chat tetap punya riwayatnya.'
                  : modal === 'Hapus chat'
                    ? 'Chat ini hilang dari daftarmu dan riwayatnya bersih buat kamu aja, kayak di WA. Lawan chat tetap punya riwayatnya, dan kalo ada pesan baru masuk chat-nya nongol lagi bersih.'
                    : modal === 'Hapus kontak'
                      ? 'Kontak ini dihapus dari daftarmu: chat-nya hilang, riwayat bersih buat kamu, dan dia nggak nongol lagi di saran cari. Akunnya nggak dihapus, dan kamu tetap bisa nambahin lagi kalo ketik username-nya lengkap.'
                      : 'Kamu keluar dari grup ini dan nggak bakal nerima pesannya lagi. Anggota lain tetap bisa lanjut ngobrol.'}
              </p>
              <button
                className="primary danger"
                onClick={async () => {
                  const actName =
                    modal === 'Bersihin chat'
                      ? 'clearChat'
                      : modal === 'Hapus chat'
                        ? 'deleteChat'
                        : modal === 'Hapus kontak'
                          ? 'deleteContact'
                          : 'leaveGroup'
                  if (await act(actName, { room: r.id })) {
                    open('')
                    toast(
                      modal === 'Bersihin chat'
                        ? 'Chat dibersihin.'
                        : modal === 'Hapus chat'
                          ? 'Chat dihapus dari daftarmu.'
                          : modal === 'Hapus kontak'
                            ? 'Kontak dihapus.'
                            : 'Kamu keluar dari grup.',
                    )
                    if (modal !== 'Bersihin chat') back()
                  }
                }}
              >
                {modal}
              </button>
              <button className="secondary" onClick={() => open('Menu chat')}>
                Batal
              </button>
            </div>
          ) : modal === 'Profil' ? (
            <Member a={person} me={u} act={act} close={() => open('')} />
          ) : modal === 'Anggota grup' ? (
            members.map((a) => (
              <button
                key={a.id}
                className="row action"
                onClick={() => toMember(a)}
              >
                <Avatar a={a} />
                <div>
                  <Name a={a} />
                  <small>
                    @{a.username}
                    {a.id === r.admin ? ' · Pembuat grup' : ''}
                  </small>
                </div>
              </button>
            ))
          ) : (
            <>
              {action(
                'Cari pesan',
                () => {
                  showSearch(true)
                  open('')
                },
                Search,
              )}
              {action(
                (u.muted || []).includes(r.id)
                  ? 'Bunyikan notifikasi'
                  : 'Bisukan notifikasi',
                () => {
                  act('mute', {
                    room: r.id,
                    on: !(u.muted || []).includes(r.id),
                  })
                  open('')
                },
                (u.muted || []).includes(r.id) ? Bell : BellOff,
              )}
              {r.group
                ? action('Anggota grup', () => open('Anggota grup'), Users)
                : action(
                    'Profil, blokir, dan laporkan',
                    () => toMember(a),
                    Info,
                  )}
              {action('Bersihin chat', () => open('Bersihin chat'), Eraser)}
              {a?.username !== 'jonathan' &&
                action('Hapus chat', () => open('Hapus chat'), Trash2, 'red')}
              {!r.group &&
                a?.username !== 'jonathan' &&
                action(
                  'Hapus kontak',
                  () => open('Hapus kontak'),
                  UserX,
                  'red',
                )}
              {r.group &&
                action('Keluar grup', () => open('Keluar grup'), LogOut, 'red')}
              {a?.username === 'jonathan' && (
                <p className="note">
                  Jonathan AI nggak bisa dihapus biar tombolnya tetap ada, tapi
                  riwayatnya bisa dibersihin.
                </p>
              )}
            </>
          )}
        </Modal>
      )}
      {fwd && (
        <Modal title="Teruskan ke" close={() => forward(null)}>
          {d.rooms.filter((x) => x.id !== r.id).length === 0 && (
            <p className="note">Belum ada chat lain.</p>
          )}
          {d.rooms
            .filter((x) => x.id !== r.id)
            .map((x) => (
              <button
                key={x.id}
                className="row action"
                disabled={busy}
                onClick={async () => {
                  if (busy) return
                  wait(true)
                  const ok = await act('forward', {
                    room: x.id,
                    from: r.id,
                    id: fwd.id,
                    nonce: crypto.randomUUID(),
                  })
                  wait(false)
                  forward(null)
                  if (ok) toast('Pesan diteruskan.')
                }}
              >
                <Avatar a={other(x, d)} group={x.group} size={40} />
                <div className="flex">
                  <b className="cut">{nameOf(x, d)}</b>
                </div>
              </button>
            ))}
        </Modal>
      )}
      {photo && (
        <Modal title="Foto" wide close={() => zoom('')}>
          <img src={photo} className="zoom" alt="Foto terlampir" />
        </Modal>
      )}
    </main>
  )
}
