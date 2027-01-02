import { createRoot } from 'react-dom/client'
import { useState, useRef, useEffect, useCallback } from 'react'
import {
  MessageCircle,
  MessageCirclePlus,
  Search,
  Users,
  Settings,
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  Video,
  CircleDashed,
  Megaphone,
  LogOut,
  CheckCheck,
  Plus,
  ArrowRight,
  MessagesSquare,
  ShieldCheck,
  WifiOff,
  Send,
  Clock3,
  Sparkles,
  ArrowLeft,
  EllipsisVertical,
  Trash2,
  Eraser,
  UserX,
  LogOut,
} from 'lucide-react'
import {
  call,
  Avatar,
  Name,
  Brand,
  Btn,
  Loader,
  when,
  other,
  label,
  nameOf,
  online,
  Modal,
  MediaView,
} from './ui'
import Login from './auth'
import Thread from './thread'
import { Preferences, Admin, NewChat, Status } from './panels'
import usePhone from './phone'
import './app.css'
const nav = [
  ['chat', 'Chat', MessageCircle],
  ['status', 'Status', CircleDashed],
  ['calls', 'Panggilan', Phone],
  ['settings', 'Pengaturan', Settings],
]
function Menu({ page, go, me }) {
  return (
    <nav>
      <img className="miniMark" src="/mark.svg" alt="KAIZO" />
      {nav.map(([key, title, Icon]) => (
        <button
          key={key}
          onClick={() => go(key)}
          aria-current={page === key ? 'page' : undefined}
          aria-label={title}
          title={title}
        >
          <Icon size={22} />
          <span>{title}</span>
        </button>
      ))}
      <button className="profile" title="Profil" onClick={() => go('settings')}>
        <Avatar size={38} a={me} />
      </button>
    </nav>
  )
}
function Chats({ d, start, room, select, openJonathan, act, toast }) {
  const [q, setQ] = useState(''),
    [filter, setFilter] = useState(0),
    [menuRoom, setMenuRoom] = useState(null),
    [confirm, setConfirm] = useState('')
  const pressTimer = useRef(),
    pressed = useRef(false)
  const menuPeer = menuRoom && other(menuRoom, d),
    menuIsBot = !menuRoom?.group && menuPeer?.username === 'jonathan'
  async function runMenu() {
    const actName =
      confirm === 'Bersihin chat'
        ? 'clearChat'
        : confirm === 'Hapus chat'
          ? 'deleteChat'
          : confirm === 'Hapus kontak'
            ? 'deleteContact'
            : 'leaveGroup'
    if (await act(actName, { room: menuRoom.id })) {
      toast(
        confirm === 'Bersihin chat'
          ? 'Chat dibersihin.'
          : confirm === 'Hapus chat'
            ? 'Chat dihapus dari daftarmu.'
            : confirm === 'Hapus kontak'
              ? 'Kontak dihapus.'
              : 'Kamu keluar dari grup.',
      )
      if (confirm !== 'Bersihin chat' && room === menuRoom.id) select('')
      setConfirm('')
      setMenuRoom(null)
    }
  }
  const bot = d.jonathan,
    botRoom = bot && d.rooms.find((r) => !r.group && r.members.includes(bot.id)),
    showBotRow =
      bot &&
      !botRoom &&
      filter === 0 &&
      'jonathan ai @jonathan'.includes(q.trim().toLowerCase())
  const items = d.rooms
    .slice()
    .sort((a, b) => (b.id === botRoom?.id) - (a.id === botRoom?.id))
    .filter(
    (r) =>
      (
        nameOf(r, d) +
        ' ' +
        (r.group ? '' : other(r, d)?.username) +
        ' ' +
        label(r.last)
      )
        .toLowerCase()
        .includes(q.toLowerCase()) &&
        (!filter || (filter === 1 ? r.unread : r.group)),
    )
  return (
    <>
      <div className="search">
        <Search size={18} />
        <input
          type="search"
          placeholder="Cari chat"
          aria-label="Cari chat"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <div className="pills">
        {['Semua', 'Belum dibaca', 'Grup'].map((x, i) => (
          <button
            className={filter === i ? 'selected' : ''}
            onClick={() => setFilter(i)}
            key={x}
          >
            {x}
          </button>
        ))}
      </div>
      <div className="scroll">
        {items.length === 0 && !showBotRow ? (
          <div className="empty">
            <span className="tint">{q ? <Search /> : <MessagesSquare />}</span>
            <h3>
              {!d.rooms.length
                ? 'Belum ada chat'
                : filter === 1
                  ? 'Semua sudah dibaca'
                  : 'Chat nggak ditemukan'}
            </h3>
            <p>
              {!d.rooms.length
                ? 'Cari username temanmu atau buat grup bareng.'
                : filter === 1
                  ? 'Pesan yang belum dibaca akan muncul di sini.'
                  : 'Coba kata kunci atau filter lain.'}
            </p>
            {(!d.rooms.length || q) && (
              <button className="primary" onClick={() => start(q)}>
                <MessageCirclePlus /> Chat baru
              </button>
            )}
          </div>
        ) : (
          <>
            {showBotRow && (
              <button className="chatRow jonathanRow" onClick={openJonathan}>
                <Avatar size={50} a={bot} active />
                <div className="flex">
                  <div className="between">
                    <span className="person">
                      <b>Jonathan</b>
                      <span className="aiBadge">AI</span>
                    </span>
                    <small className="bright">selalu aktif</small>
                  </div>
                  <div className="between">
                    <span className="cut preview">
                      tanya apa aja, gua jawab cepet
                    </span>
                  </div>
                </div>
              </button>
            )}
            {items.map((r) => {
            const a = other(r, d),
              m = r.last,
              typing = [...r.members, bot?.id].filter(
                (id, i, all) =>
                  id &&
                  all.indexOf(id) === i &&
                  id !== d.me.id &&
                  d.users[id]?.typing === r.id,
              ),
              isBot = !r.group && a?.username === 'jonathan'
            return (
              <button
                key={r.id}
                className={
                  'chatRow ' +
                  (room === r.id ? 'active ' : '') +
                  (isBot ? 'jonathanRow' : '')
                }
                onClick={() => {
                  if (pressed.current) {
                    pressed.current = false
                    return
                  }
                  select(r.id)
                }}
                onContextMenu={(e) => {
                  e.preventDefault()
                  setConfirm('')
                  setMenuRoom(r)
                }}
                onPointerDown={() => {
                  pressed.current = false
                  clearTimeout(pressTimer.current)
                  pressTimer.current = setTimeout(() => {
                    pressed.current = true
                    setConfirm('')
                    setMenuRoom(r)
                  }, 550)
                }}
                onPointerUp={() => clearTimeout(pressTimer.current)}
                onPointerLeave={() => clearTimeout(pressTimer.current)}
                onPointerMove={() => clearTimeout(pressTimer.current)}
              >
                <Avatar
                  size={50}
                  a={a}
                  group={r.group}
                  active={!r.group && online(a, d.time)}
                />
                <div className="flex">
                  <div className="between">
                    {r.group ? (
                      <b className="cut">{r.title}</b>
                    ) : (
                      <span className="person">
                        <Name a={a} />
                        {isBot && <span className="aiBadge">AI</span>}
                      </span>
                    )}
                    <small className={r.unread || isBot ? 'bright' : ''}>
                      {isBot && !m ? 'selalu aktif' : when(m?.time || r.created)}
                    </small>
                  </div>
                  <div className="between">
                    <span
                      className={
                        'cut preview ' + (typing.length ? 'bright' : '')
                      }
                    >
                      {typing.length ? (
                        (r.group ? (d.users[typing[0]]?.name || 'Teman') + ' ' : '') +
                        'mengetik…'
                      ) : m ? (
                        <>
                          {m.by === d.me.id ? (
                            <CheckCheck
                              size={15}
                              className={
                                r.members.every((id) => (r.read?.[id] || 0) >= m.time)
                                  ? 'seen'
                                  : ''
                              }
                            />
                          ) : r.group ? (
                            d.users[m.by]?.name + ' · '
                          ) : (
                            ''
                          )}
                          {label(m)}
                        </>
                      ) : isBot ? (
                        'tanya apa aja, gua jawab cepet'
                      ) : r.group ? (
                        'Grup dibuat'
                      ) : (
                        'Mulai ngobrol'
                      )}
                    </span>
                    {r.unread > 0 && <span className="count">{r.unread}</span>}
                    <EllipsisVertical size={16} className="rowMenuHint" />
                  </div>
                </div>
              </button>
              )
            })}
          </>
        )}
      </div>
      {menuRoom && (
        <Modal
          title={confirm || nameOf(menuRoom, d)}
          close={() => {
            setConfirm('')
            setMenuRoom(null)
          }}
        >
          {confirm ? (
            <div className="stack">
              <p>
                {confirm === 'Bersihin chat'
                  ? 'Semua pesan di chat ini hilang dari layarmu aja. Chat-nya tetap ada di daftar, dan lawan chat tetap punya riwayatnya.'
                  : confirm === 'Hapus chat'
                    ? 'Chat ini hilang dari daftarmu dan riwayatnya bersih buat kamu aja, kayak di WA. Lawan chat tetap punya riwayatnya, dan kalo ada pesan baru masuk chat-nya nongol lagi bersih.'
                    : confirm === 'Hapus kontak'
                      ? 'Kontak ini dihapus dari daftarmu: chat-nya hilang, riwayat bersih buat kamu, dan dia nggak nongol lagi di saran cari. Akunnya nggak dihapus, dan kamu tetap bisa nambahin lagi kalo ketik username-nya lengkap.'
                      : 'Kamu keluar dari grup ini dan nggak bakal nerima pesannya lagi. Anggota lain tetap bisa lanjut ngobrol.'}
              </p>
              <button className="primary danger" onClick={runMenu}>
                {confirm}
              </button>
              <button className="secondary" onClick={() => setConfirm('')}>
                Batal
              </button>
            </div>
          ) : (
            <div className="stack">
              <button
                className="row action"
                onClick={() => setConfirm('Bersihin chat')}
              >
                <Eraser size={18} /> Bersihin chat
              </button>
              {!menuIsBot && (
                <button
                  className="row action red"
                  onClick={() => setConfirm('Hapus chat')}
                >
                  <Trash2 size={18} /> Hapus chat
                </button>
              )}
              {!menuRoom.group && !menuIsBot && (
                <button
                  className="row action red"
                  onClick={() => setConfirm('Hapus kontak')}
                >
                  <UserX size={18} /> Hapus kontak
                </button>
              )}
              {menuRoom.group && (
                <button
                  className="row action red"
                  onClick={() => setConfirm('Keluar grup')}
                >
                  <LogOut size={18} /> Keluar grup
                </button>
              )}
              {menuIsBot && (
                <p className="note">
                  Jonathan AI nggak bisa dihapus biar tombolnya tetap ada, tapi
                  riwayatnya bisa dibersihin.
                </p>
              )}
            </div>
          )}
        </Modal>
      )}
    </>
  )
}
function History({ d, phone, select }) {
  if (!d.calls?.length)
    return (
      <div className="empty">
        <span className="tint">
          <Phone />
        </span>
        <h3>Belum ada panggilan</h3>
        <p>Buka chat pribadi untuk menelepon teman.</p>
      </div>
    )
  return (
    <div className="scroll">
      {d.calls.map((c) => {
        const mine = c.from === d.me.id,
          a = d.users[mine ? c.to : c.from],
          Icon = mine ? PhoneOutgoing : PhoneIncoming
        return (
          <div className="row cardRow" key={c.id}>
            <button className="row flex" onClick={() => select(c.room)}>
              <Avatar a={a} />
              <div className="flex">
                <Name a={a} />
                <small className="row">
                  <Icon size={14} />
                  {c.answered ? when(c.time) : 'Tak terjawab · ' + when(c.time)}
                </small>
              </div>
            </button>
            <Btn
              icon={c.video ? Video : Phone}
              label="Telepon lagi"
              onClick={() =>
                phone.start(
                  d.rooms.find((r) => r.id === c.room),
                  c.video,
                )
              }
            />
          </div>
        )
      })}
    </div>
  )
}
function Updates({ d, close }) {
  return (
    <Modal title="Pengumuman" close={close}>
      <div className="stack">
        {!d.announcements.length ? (
          <p>Belum ada pengumuman dari developer.</p>
        ) : (
          d.announcements.map((n) => (
            <article className="box" key={n.id}>
              <div className="between">
                <strong>
                  {n.version ? 'Versi ' + n.version : 'KAIZO Chat'}
                </strong>
                <small>{when(n.time)}</small>
              </div>
              <p className="wrap">{n.text}</p>
            </article>
          ))
        )}
      </div>
    </Modal>
  )
}
function App() {
  const [config, setConfig] = useState(),
    [d, setData] = useState(),
    [page, setPage] = useState('chat'),
    [popup, setPopup] = useState(''),
    [seed, setSeed] = useState(''),
    [invited, setInvited] = useState(''),
    [room, setRoom] = useState(
      new URLSearchParams(location.search).get('r') || '',
    ),
    [notice, setNotice] = useState(''),
    [error, setError] = useState(''),
    [limit, setLimit] = useState(60),
    [stale, setStale] = useState(false),
    [wall, setWall] = useState('night'),
    [lastAnnouncement, setLast] = useState(''),
    [ready, setReady] = useState(false),
    [returnTo, setReturnTo] = useState('')
  const toastTimer = useRef(),
    params = useRef(),
    seq = useRef(0),
    signed = useRef(false)
  params.current = { room, limit, admin: popup === 'admin' }
  useEffect(() => {
    if (d?.rooms && room && !d.rooms.some((r) => r.id === room)) {
      setRoom('')
      history.replaceState(null, '', location.pathname)
    }
  }, [d, room])
  const toast = useCallback((msg) => {
    clearTimeout(toastTimer.current)
    setNotice(msg)
    toastTimer.current = setTimeout(() => setNotice(''), 3500)
  }, [])
  function reset(msg = '') {
    signed.current = false
    ++seq.current
    setData(null)
    setPopup('')
    setPage('chat')
    setRoom('')
    setError(msg)
    setReady(true)
    setStale(false)
  }
  const sync = useCallback(async (first = false) => {
    if (!signed.current && !first) return
    const request = ++seq.current
    try {
      const x = await call('sync', {
        ...params.current,
        active: !document.hidden,
      })
      if (request !== seq.current) return
      signed.current = true
      setData(x)
      setStale(false)
      setError('')
      setReady(true)
    } catch (e) {
      if (request !== seq.current) return
      if (e.status === 401 || e.status === 403 || first) {
        reset(e.status === 401 ? '' : e.message)
        if (first && e.status !== 401) throw e
      } else setStale(true)
    }
  }, [])
  useEffect(() => {
    fetch('/api/zoro', {
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    })
      .then((r) => {
        if (!r.ok) throw Error('server')
        return r.json()
      })
      .then(async (c) => {
        setConfig(c)
        if (c.signed) await sync(true)
        else setReady(true)
      })
      .catch(() => {
        setConfig({})
        reset('Gagal menghubungi server. Periksa koneksimu.')
      })
    const open = (e) => {
      if (e.data?.room) select(e.data.room)
    }
    navigator.serviceWorker?.addEventListener('message', open)
    return () => navigator.serviceWorker?.removeEventListener('message', open)
  }, [])
  const me = d?.me?.id
  useEffect(() => {
    if (me) {
      setWall(localStorage.getItem('wall-' + me) || 'night')
      setLast(localStorage.getItem('update-' + me) || '')
    }
  }, [me])
  function updateWall(w) {
    try {
      localStorage.setItem('wall-' + me, w)
      setWall(w)
    } catch {
      toast('Wallpaper terlalu besar untuk perangkat ini.')
    }
  }
  useEffect(() => {
    if (!me || !d?.rooms) return
    const invite = () => {
      const match = location.hash.match(
        /^#chat=([a-z0-9_]{3,24})[.]([a-f0-9]{28})$/,
      )
      if (!match) return
      history.replaceState(null, '', location.pathname)
      if (me === match[2])
        return toast('Ini link chat milikmu. Bagikan ke teman.')
      start(match[1], match[2])
    }
    invite()
    window.addEventListener('hashchange', invite)
    return () => window.removeEventListener('hashchange', invite)
  }, [me, !!d?.rooms])
  const phone = usePhone(d, sync, toast)
  useEffect(() => {
    if (!me) return
    let stop = false,
      timer
    async function poll() {
      if (!document.hidden || phone.active) await sync()
      if (!stop)
        timer = setTimeout(
          poll,
          phone.active ? 1100 : stale ? 5500 : room ? 1900 : 3500,
        )
    }
    poll()
    const wake = () => {
      if (!document.hidden) sync()
    }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    return () => {
      stop = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
    }
  }, [me, room, limit, popup === 'admin', phone.active, stale])
  useEffect(() => {
    document.title =
      (d?.rooms?.reduce((n, r) => n + r.unread, 0)
        ? '(' + d.rooms.reduce((n, r) => n + r.unread, 0) + ') '
        : '') + 'KAIZO Chat'
  }, [d])
  const act = useCallback(async (action, b = {}, file) => {
    try {
      const result = await call(action, b, file)
      await sync()
      return result
    } catch (e) {
      toast(e.message)
      if (e.status === 401) reset()
      return null
    }
  }, [])
  const logout = async () => {
    try {
      await call('logout')
      reset()
    } catch (e) {
      if ([401, 403].includes(e.status)) reset()
      else toast('Keluar gagal. Periksa koneksi.')
    }
  }
  function showUpdates() {
    setPopup('updates')
    const id = d.announcements[0]?.id || ''
    localStorage.setItem('update-' + me, id)
    setLast(id)
  }
  function select(id) {
    setPage('chat')
    setLimit(60)
    setRoom(id)
    setPopup('')
    setReturnTo('')
  }
  const openingJonathan = useRef(false)
  async function openJonathan() {
    const bot = d?.jonathan
    if (!bot || openingJonathan.current) return
    const existing = d.rooms.find(
      (r) => !r.group && r.members.includes(bot.id),
    )
    if (room === existing?.id) return
    openingJonathan.current = true
    try {
      const from = room
      const id =
        existing?.id || (await act('create', { people: [bot.id] }))?.room
      if (!id) return
      select(id)
      if (from && from !== id) setReturnTo(from)
      setTimeout(
        () => document.querySelector('.composer textarea')?.focus(),
        350,
      )
    } finally {
      openingJonathan.current = false
    }
  }
  function start(q = '', id = '') {
    setInvited(id)
    setSeed(q)
    setPopup('new')
  }
  function go(key) {
    setPage(key)
    setRoom('')
    setPopup('')
    setReturnTo('')
  }
  const close = () => setPopup('')
  if (!ready)
    return (
      <div className="center boot">
        <Brand />
        <Loader />
      </div>
    )
  if (!d)
    return (
      <Login config={config} done={() => sync(true)} initialError={error} />
    )
  if (d.settings.maintenance && !d.me.owner)
    return (
      <div className="center boot">
        <div className="glass login stack">
          <Brand />
          <h2>Lagi perawatan</h2>
          <p>{d.settings.reason}</p>
          <button className="secondary" onClick={logout}>
            Keluar
          </button>
        </div>
      </div>
    )
  const current = d.rooms.find((r) => r.id === room)
  return (
    <div className={'workspace ' + (room ? 'hasRoom' : '')}>
      <Menu page={page} me={d.me} go={go} />
      <aside className="left">
        <div className="sideTitle between">
          <Brand />
          <div className="row">
            {d.me.owner && (
              <Btn
                label="Panel developer"
                icon={ShieldCheck}
                onClick={() => setPopup('admin')}
              />
            )}
            <Btn
              cls={
                d.announcements[0] && d.announcements[0].id !== lastAnnouncement
                  ? 'dot'
                  : ''
              }
              icon={Megaphone}
              label="Pengumuman"
              onClick={showUpdates}
            />
          </div>
        </div>
        {d.me.owner && d.settings.maintenance && (
          <button onClick={() => setPopup('admin')} className="warn">
            Mode perawatan aktif
          </button>
        )}
        <div className="heading between">
          <h2>{nav.find((x) => x[0] === page)[1]}</h2>
          {page === 'chat' && (
            <Btn
              cls="accent"
              icon={MessageCirclePlus}
              label="Chat baru"
              onClick={() => start()}
            />
          )}
        </div>
        {page === 'chat' ? (
          <Chats {...{ d, start, room, select, openJonathan, act, toast }} />
        ) : page === 'calls' ? (
          <History {...{ d, phone, select }} />
        ) : page === 'status' ? (
          <Status {...{ d, act, toast }} />
        ) : (
          <Preferences
            {...{
              config,
              d,
              act,
              toast,
              wall,
              updateWall,
              logout,
              showUpdates,
            }}
            admin={() => setPopup('admin')}
          />
        )}
      </aside>
      {current ? (
        <Thread
          key={current.id}
          {...{ d, act, toast, phone, wall }}
          room={current}
          back={() => select('')}
          more={() => setLimit(limit + 60)}
        />
      ) : room ? (
        <div className="center stage">
          <Loader />
          <button className="secondary" onClick={() => select('')}>
            Kembali
          </button>
        </div>
      ) : (
        <main className="stage hero">
          <div>
            <span className="eyebrow">KAIZO CHAT</span>
            <h1>
              Halo, {d.me.name.split(' ')[0]}
              <span>.</span>
            </h1>
            <p>
              {d.rooms.length
                ? 'Pilih chat di sebelah kiri atau mulai obrolan baru.'
                : 'Ajak temanmu gabung dan cari mereka lewat username.'}
            </p>
            <button className="primary" onClick={() => start()}>
              Mulai chat <ArrowRight />
            </button>
          </div>
        </main>
      )}
      {page === 'chat' &&
        d.jonathan &&
        !popup &&
        (current && other(current, d)?.username === 'jonathan' ? (
          returnTo &&
          d.rooms.some((r) => r.id === returnTo) && (
            <button
              className="jonathanFab back"
              onClick={() => select(returnTo)}
              aria-label="Balik ke chat tadi"
            >
              <ArrowLeft size={19} />
              <span>balik ke chat tadi</span>
            </button>
          )
        ) : (
          <button
            className="jonathanFab"
            onClick={openJonathan}
            aria-label="Chat sama Jonathan AI"
            title="Chat sama Jonathan AI"
          >
            <Avatar size={34} a={d.jonathan} />
            <span className="jonathanFabText">
              <b>Jonathan</b>
              <small>
                <Sparkles size={11} /> AI · tanya apa aja
              </small>
            </span>
          </button>
        ))}
      {popup === 'new' && (
        <NewChat invited={invited} {...{ d, act, seed, select, close }} />
      )}
      {popup === 'admin' && d.me.owner && (
        <Admin {...{ d, act, close, toast }} />
      )}
      {popup === 'updates' && <Updates d={d} close={close} />}
      {phone.view}
      {stale && (
        <div className="offline">
          <WifiOff size={16} />
          Menghubungkan ulang…
        </div>
      )}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js').catch(() => {})
