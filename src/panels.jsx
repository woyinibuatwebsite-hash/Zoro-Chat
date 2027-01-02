import { useState, useEffect, useRef } from 'react'
import {
  Link2,
  Check,
  Plus,
  Users,
  ArrowRight,
  MessagesSquare,
  Phone,
  Search,
  Bell,
  ShieldCheck,
  ShieldBan,
  Camera,
  Wallpaper,
  Download,
  LogOut,
  Edit3,
  Megaphone,
  ChevronRight,
  Trash2,
  ImagePlus,
  History,
  UserRound,
  LockKeyhole,
  BadgeCheck,
  UserRoundCheck,
  UserRoundX,
  Settings,
  Flag,
  CheckCheck,
} from 'lucide-react'
import {
  call,
  install,
  installInfo,
  Modal,
  Name,
  Avatar,
  Btn,
  Loader,
  MediaView,
  squarePhoto,
  Toggle,
  colors,
  when,
  clock,
  day,
  online,
} from './ui'
function Invite({ account }) {
  const [status, say] = useState('')
  const link = location.origin + '/#chat=' + account.username + '.' + account.id
  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      say('Link disalin. Kirim ke temanmu agar mereka bisa menemukan akunmu.')
    } catch {
      say('Salin link ini dan kirim ke temanmu.')
    }
  }
  return (
    <div>
      <button className="row action" onClick={copy}>
        <Link2 size={20} />
        Salin link chat
      </button>
      {status && (
        <div className="share">
          <small role="status">{status}</small>
          <input
            readOnly
            className="input"
            aria-label="Link chat"
            value={link}
            onFocus={(e) => e.target.select()}
          />
        </div>
      )}
    </div>
  )
}
export function NewChat({ d, act, seed, select, close, invited }) {
  const [q, set] = useState(seed),
    [list, results] = useState([]),
    [people, pick] = useState([]),
    [group, switchTo] = useState(false),
    [title, setTitle] = useState(''),
    [status, say] = useState(''),
    [busy, wait] = useState(false)
  const term = q.trim().replace(/^@/, '')
  useEffect(() => {
    let live = true
    results([])
    say('')
    if (term.length < 2) return
    say('Mencari…')
    const t = setTimeout(async () => {
      try {
        const r = await call('search', { query: term })
        if (live) {
          const users =
            invited && term === seed
              ? r.users.filter((a) => a.id === invited && a.username === term)
              : r.users
          results(users)
          say(
            users.length
              ? ''
              : invited && term === seed
                ? 'Link ini sudah tidak tersedia.'
                : 'Username tidak ditemukan. Cek ejaannya, ya.',
          )
        }
      } catch (e) {
        if (live) say(e.message)
      }
    }, 220)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [term])
  async function start(ids) {
    wait(true)
    say('')
    try {
      const r = await call('create', { people: ids, group, title })
      select(r.room)
    } catch (e) {
      say(e.message)
    } finally {
      wait(false)
    }
  }
  const choices =
    term.length >= 2
      ? list
      : Object.values(d.users).filter((a) => a.id !== d.me.id && !a.unavailable)
  return (
    <Modal title={group ? 'Grup baru' : 'Chat baru'} close={close}>
      <div className="stack">
        {d.settings.features.groups && (
          <button className="row action soft" onClick={() => switchTo(!group)}>
            {group ? <MessagesSquare /> : <Users />}
            {group ? 'Beralih ke chat pribadi' : 'Buat grup baru'}
            <ChevronRight className="end" />
          </button>
        )}
        {group && (
          <>
            <input
              className="input"
              placeholder="Nama grup"
              maxLength={55}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <div className="pills chosen">
              {people.map((a) => (
                <button
                  key={a.id}
                  onClick={() => pick(people.filter((x) => x.id !== a.id))}
                >
                  @{a.username} ×
                </button>
              ))}
            </div>
          </>
        )}
        <div className="field">
          <Search />
          <input
            autoFocus
            placeholder="Cari username teman"
            value={q}
            onChange={(e) => set(e.target.value)}
            maxLength={25}
          />
        </div>
        {term.length < 2 && (
          <small>
            Masukkan minimal 2 karakter. Username kamu <b>@{d.me.username}</b>.
          </small>
        )}
        {!group && !term && <Invite account={d.me} />}
        {status && <p className="note">{status}</p>}
        <div className="results">
          {choices.map((a) => {
            const added = people.some((x) => x.id === a.id)
            return (
              <button
                className="row action"
                key={a.id}
                disabled={busy}
                onClick={() =>
                  group
                    ? (pick(
                        added
                          ? people.filter((x) => x.id !== a.id)
                          : [...people, a],
                      ),
                      set(''))
                    : start([a.id])
                }
              >
                <Avatar a={a} />
                <div className="flex">
                  <Name a={a} />
                  <small>@{a.username}</small>
                </div>
                {group ? (
                  added ? (
                    <Check className="bright" />
                  ) : (
                    <Plus />
                  )
                ) : (
                  <ArrowRight />
                )}
              </button>
            )
          })}
        </div>
        {group && (
          <button
            className="primary"
            disabled={busy || people.length < 1 || !title.trim()}
            onClick={() => start(people.map((x) => x.id))}
          >
            Buat grup ({people.length + 1})
          </button>
        )}
      </div>
    </Modal>
  )
}
function Setting({ icon: Icon, title, subtitle, click, cls = '' }) {
  return (
    <button className={'row action ' + cls} onClick={click}>
      <Icon size={20} />
      <span className="flex">
        {title}
        {subtitle && <small>{subtitle}</small>}
      </span>
      <ChevronRight size={16} />
    </button>
  )
}
export function Preferences({
  config,
  d,
  act,
  toast,
  wall,
  updateWall,
  logout,
  admin,
  showUpdates,
}) {
  const [modal, open] = useState(''),
    u = d.me
  const [form, edit] = useState({
      name: u.name,
      bio: u.bio,
      avatar: u.avatar,
      username: u.username,
    }),
    [code, setCode] = useState(''),
    [err, setErr] = useState(''),
    [push, enabled] = useState(false),
    [busy, wait] = useState(false)
  const close = () => {
    open('')
    setErr('')
  }
  useEffect(() => {
    if (navigator.serviceWorker && 'PushManager' in window)
      navigator.serviceWorker.ready
        .then((reg) => reg.pushManager.getSubscription())
        .then((s) => enabled(!!s && localStorage.getItem('push-user') === u.id))
        .catch(() => {})
  }, [u.id])
  async function changeNotifications() {
    if (!(
      'Notification' in window &&
      'PushManager' in window &&
      navigator.serviceWorker &&
      config.vapid
    ))
      return toast(
        'Notifikasi tidak tersedia. Coba pasang aplikasi lewat browser.',
      )
    wait(true)
    try {
      const reg = await navigator.serviceWorker.ready
      let sub = await reg.pushManager.getSubscription()
      if (push) {
        await call('subscribe', { sub: null })
        await sub?.unsubscribe()
        enabled(false)
        localStorage.removeItem('push-user')
      } else {
        if ((await Notification.requestPermission()) !== 'granted')
          throw Error('Izinkan notifikasi di pengaturan browser.')
        if (!sub)
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: config.vapid,
          })
        await call('subscribe', { sub: sub.toJSON() })
        enabled(true)
        localStorage.setItem('push-user', u.id)
      }
    } catch (e) {
      toast(e.message)
    } finally {
      wait(false)
    }
  }
  async function save(action, b) {
    wait(true)
    setErr('')
    try {
      const result = await act(action, b)
      if (!result) {
        setErr(
          action === 'claim'
            ? 'Kode tidak sesuai atau sudah terpakai.'
            : 'Gagal menyimpan perubahan. Cek data kamu.',
        )
        return
      }
      close()
      toast(action === 'claim' ? 'Super Admin aktif.' : 'Profil tersimpan.')
    } finally {
      wait(false)
    }
  }
  async function changePhoto(e) {
    const f = e.target.files[0]
    e.target.value = ''
    if (!f) return
    wait(true)
    setErr('')
    try {
      const small = await squarePhoto(f).catch(() => null)
      if (!small) return setErr('Foto tidak bisa dibuka. Coba foto lain.')
      if (await act('photo', {}, small)) toast('Foto profil diganti.')
    } finally {
      wait(false)
    }
  }
  async function removePhoto() {
    wait(true)
    if (await act('photo')) toast('Foto profil dihapus.')
    wait(false)
  }
  function custom(e) {
    const f = e.target.files[0]
    e.target.value = ''
    if (!f) return
    if (
      f.size > 2100000 ||
      !['image/jpeg', 'image/png', 'image/webp'].includes(f.type)
    )
      return setErr('Pakai gambar JPG, PNG, atau WebP di bawah 2 MB.')
    const file = new FileReader()
    file.onload = () => {
      updateWall(file.result)
      close()
    }
    file.readAsDataURL(f)
  }
  return (
    <div className="scroll prefs">
      <button
        className="row action profileEdit"
        onClick={() => open('Edit profil')}
      >
        <Avatar a={u} size={60} />
        <div className="flex">
          <Name a={u} />
          <small>@{u.username}</small>
        </div>
        <Edit3 size={18} />
      </button>
      {u.bio && <p className="note">{u.bio}</p>}
      <Invite account={u} />
      <div className="row action">
        <Bell size={20} />
        <span className="flex">Notifikasi pesan</span>
        <Toggle
          label="Notifikasi pesan"
          on={push}
          disabled={busy}
          click={changeNotifications}
        />
      </div>
      <Setting
        icon={Wallpaper}
        title="Wallpaper chat"
        click={() => open('Wallpaper chat')}
      />
      <Setting
        icon={ShieldBan}
        title="Akun diblokir"
        click={() => open('Akun diblokir')}
      />
      <Setting
        icon={Megaphone}
        title="Pengumuman & versi"
        click={showUpdates}
      />
      <Setting
        icon={Download}
        title="Pasang aplikasi"
        click={() => install(() => open('Pasang aplikasi'))}
      />
      {u.owner ? (
        <Setting
          icon={ShieldCheck}
          title="Panel developer"
          cls="bright"
          click={admin}
        />
      ) : (
        d.canClaim && (
          <Setting
            icon={LockKeyhole}
            title="Aktifkan panel developer"
            click={() => open('Aktifkan panel developer')}
          />
        )
      )}
      <Setting
        icon={LogOut}
        cls="red"
        title="Keluar"
        click={() => open('Keluar')}
      />
      <p className="version">
        KAIZO Chat · {d.announcements.find((x) => x.version)?.version || '1.0.0'}
      </p>
      {modal && (
        <Modal title={modal} close={close}>
          {modal === 'Hapus akun' ? (
            <form
              className="stack"
              onSubmit={async (e) => {
                e.preventDefault()
                const data = new FormData(e.currentTarget)
                wait(true)
                try {
                  await call('removeAccount', {
                    confirm: data.get('username'),
                    password: data.get('password'),
                  })
                  localStorage.removeItem('wall-' + u.id)
                  location.replace('/')
                } catch (e) {
                  setErr(e.message)
                } finally {
                  wait(false)
                }
              }}
            >
              <p>
                Profil, pesan yang kamu kirim, dan lampiranmu akan dihapus
                permanen. Kamu akan keluar dari semua grup dan perangkat. Pesan
                orang lain tetap ada di perangkat mereka.
              </p>
              <label>
                Ketik username {u.username}
                <input
                  className="input"
                  name="username"
                  required
                  autoComplete="off"
                />
              </label>
              <label>
                Konfirmasi kata sandi
                <input
                  className="input"
                  type="password"
                  required
                  name="password"
                  autoComplete="current-password"
                />
              </label>
              <button disabled={busy} className="primary danger">
                Hapus permanen
              </button>
            </form>
          ) : modal === 'Pasang aplikasi' ? (
            installInfo
          ) : modal === 'Keluar' ? (
            <div className="stack">
              <p>Keluar dari akun @{u.username} di perangkat ini?</p>
              <button className="primary danger" onClick={logout}>
                Ya, keluar
              </button>
            </div>
          ) : modal === 'Edit profil' ? (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                save('profile', form)
              }}
            >
              <div className="row photoEdit">
                <Avatar a={u} size={84} />
                <div className="stack">
                  <label className="secondary" aria-disabled={busy}>
                    <Camera size={18} />
                    {busy ? 'Menyimpan…' : u.photo ? 'Ganti foto' : 'Pilih foto'}
                    <input
                      type="file"
                      hidden
                      accept="image/*"
                      disabled={busy}
                      onChange={changePhoto}
                    />
                  </label>
                  {u.photo && (
                    <button
                      type="button"
                      className="red"
                      disabled={busy}
                      onClick={removePhoto}
                    >
                      Hapus foto
                    </button>
                  )}
                </div>
              </div>
              <div className="row avatarBoxes">
                {colors.map((c, i) => (
                  <button
                    className={form.avatar === i ? 'picked' : ''}
                    type="button"
                    key={c}
                    aria-label={'Warna ' + (i + 1)}
                    onClick={() => edit({ ...form, avatar: i })}
                  >
                    <Avatar a={{ ...form, avatar: i }} size={35} />
                  </button>
                ))}
              </div>
              <label>
                Nama tampilan
                <input
                  className="input"
                  required
                  maxLength={36}
                  value={form.name}
                  onChange={(e) => edit({ ...form, name: e.target.value })}
                />
              </label>
              <label>
                Username
                <input
                  className="input"
                  required
                  maxLength={24}
                  value={form.username}
                  onChange={(e) => edit({ ...form, username: e.target.value })}
                />
              </label>
              <label>
                Bio
                <textarea
                  maxLength={120}
                  value={form.bio}
                  onChange={(e) => edit({ ...form, bio: e.target.value })}
                />
              </label>
              <button className="primary" disabled={busy}>
                Simpan
              </button>
              {!u.owner && !u.phoneLogin && (
                <button
                  type="button"
                  className="red"
                  onClick={() => {
                    setErr('')
                    open('Hapus akun')
                  }}
                >
                  Hapus akun
                </button>
              )}
            </form>
          ) : modal === 'Wallpaper chat' ? (
            <div className="stack">
              <div className="wgrid">
                {[
                  ['night', 'Bulan ungu'],
                  ['dark', 'Hitam'],
                  ['dusk', 'Senja'],
                ].map(([id, text]) => (
                  <button
                    key={id}
                    className={'bg-' + id + (wall === id ? ' picked' : '')}
                    onClick={() => {
                      updateWall(id)
                      close()
                    }}
                  >
                    {text}
                  </button>
                ))}
              </div>
              <label className="secondary">
                <ImagePlus />
                Pilih dari galeri
                <input
                  type="file"
                  hidden
                  accept="image/png,image/jpeg,image/webp"
                  onChange={custom}
                />
              </label>
              <small>Wallpaper disimpan di perangkat ini.</small>
            </div>
          ) : modal === 'Akun diblokir' ? (
            <>
              {!(u.blocked || []).length && <p>Tidak ada akun diblokir.</p>}
              {(u.blocked || []).map((id) => (
                <div key={id} className="between cardRow">
                  <Name a={d.users[id]} />
                  <button
                    className="link"
                    onClick={() => act('block', { id, on: false })}
                  >
                    Buka blokir
                  </button>
                </div>
              ))}
            </>
          ) : (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                save('claim', { code })
              }}
            >
              <p>
                Khusus pemilik KAIZO Chat. Kode aktivasi hanya bisa dipakai
                sekali dan akan terikat ke akun <b>@{u.username}</b>.
              </p>
              <input
                autoComplete="off"
                className="input"
                placeholder="Kode aktivasi pemilik"
                type="password"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
              />
              <button className="primary" disabled={busy}>
                Aktifkan
              </button>
            </form>
          )}
          {err && (
            <p className="warn" role="alert">
              {err}
            </p>
          )}
        </Modal>
      )}
    </div>
  )
}
export function Status({ d, act, toast }) {
  const [view, open] = useState(''),
    [text, set] = useState(''),
    [file, choose] = useState(),
    [color, tint] = useState(0),
    [busy, wait] = useState(false),
    [err, say] = useState('')
  const items = [...d.stories].reverse(),
    s = items.find((x) => x.id === view)
  const close = () => {
    open('')
    say('')
    choose(null)
    set('')
  }
  async function post() {
    wait(true)
    try {
      if (await act('story', { text, color }, file)) close()
      else say('Unggah gagal. Gunakan foto atau video maksimal 4 MB.')
    } finally {
      wait(false)
    }
  }
  if (!d.settings.features.stories)
    return <p className="note">Status dinonaktifkan oleh developer.</p>
  return (
    <div className="scroll">
      <button className="row action" onClick={() => open('new')}>
        <span className="add">
          <Avatar a={d.me} />
          <Plus />
        </span>
        <div>
          <b>Buat status</b>
          <small>Bagikan ke teman selama 24 jam</small>
        </div>
      </button>
      <p className="section">Terbaru</p>
      {!items.length && (
        <p className="note">
          Status dari teman chat pribadimu akan muncul di sini.
        </p>
      )}
      {items.map((x) => (
        <button key={x.id} className="row action" onClick={() => open(x.id)}>
          <span className="ring">
            <Avatar a={d.users[x.by]} />
          </span>
          <div className="flex">
            <Name a={d.users[x.by]} />
            <small className="cut">{x.text || 'Media'}</small>
          </div>
          <small>{when(x.time)}</small>
        </button>
      ))}
      {view === 'new' ? (
        <Modal title="Buat status" close={close}>
          <div className="stack">
            <textarea
              className={'storyText paint' + color}
              maxLength={450}
              placeholder="Ada cerita apa hari ini?"
              value={text}
              onChange={(e) => set(e.target.value)}
            />
            <div className="row">
              {[0, 1, 2, 3].map((n) => (
                <button
                  aria-label={'Latar ' + (n + 1)}
                  className={'swatch paint' + n}
                  key={n}
                  onClick={() => tint(n)}
                >
                  {n === color && <Check />}
                </button>
              ))}
            </div>
            {d.settings.features.files && (
              <label className="secondary cut">
                <Camera />
                {file?.name || 'Tambah foto atau video'}
                <input
                  hidden
                  type="file"
                  accept="image/*,video/*"
                  onChange={(e) => choose(e.target.files[0])}
                />
              </label>
            )}
            <p className="note">
              Bisa dilihat orang yang pernah kamu kirimi pesan pribadi selama 24
              jam. File maksimal 4 MB.
            </p>
            {err && <p className="warn">{err}</p>}
            <button
              disabled={busy || (!file && !text.trim())}
              className="primary"
              onClick={post}
            >
              {busy ? <Loader /> : 'Bagikan'}
            </button>
          </div>
        </Modal>
      ) : (
        s && (
          <Modal title={d.users[s.by]?.name} close={close}>
            <div className={'storyFull paint' + s.color}>
              {s.file && <MediaView f={s.file} />}
              <p className="wrap">{s.text}</p>
            </div>
            {s.by !== d.me.id && (
              <div className="reactionPicker">
                {['❤️', '😂', '🔥', '👍', '😭', '😮', '👏', '🥲'].map(
                  (x) => (
                    <button
                      key={x}
                      className={s.reactions?.[d.me.id] === x ? 'selected' : ''}
                      onClick={() => act('storyReact', { id: s.id, emoji: x })}
                    >
                      {x}
                    </button>
                  ),
                )}
              </div>
            )}
            {s.reactions && Object.keys(s.reactions).length > 0 && (
              <p className="note">
                {[...new Set(Object.values(s.reactions))].join(' ')}{' '}
                {Object.keys(s.reactions).length}
              </p>
            )}
            <div className="between">
              <small>
                {day(s.time)} · {clock(s.time)}
              </small>
              {s.by === d.me.id && (
                <button
                  className="row red action"
                  onClick={async () => {
                    if (await act('removeStory', { id: s.id })) close()
                  }}
                >
                  <Trash2 size={17} /> Hapus status
                </button>
              )}
            </div>
          </Modal>
        )
      )}
    </div>
  )
}
const features = {
  groups: 'Chat grup',
  stories: 'Status',
  calls: 'Panggilan',
  files: 'Lampiran',
  voice: 'Pesan suara',
  signup: 'Pendaftaran',
}
export function Admin({ d, act, close, toast }) {
  const [page, show] = useState(0),
    [q, set] = useState(''),
    [message, type] = useState(''),
    [version, ver] = useState(''),
    [reason, change] = useState(d.settings.reason),
    [info, say] = useState(''),
    [busy, wait] = useState(false)
  const a = d.admin,
    active = d.settings.maintenance
  async function run(task, fields) {
    wait(true)
    say('')
    try {
      if (await act('admin', { task, ...fields })) {
        say(
          task === 'announce'
            ? 'Pengumuman sudah disiarkan.'
            : 'Perubahan disimpan.',
        )
        if (task === 'announce') {
          type('')
          ver('')
        }
      } else say('Gagal menyimpan. Coba lagi.')
    } finally {
      wait(false)
    }
  }
  return (
    <Modal title="Panel developer" wide close={close}>
      {!a ? (
        <Loader />
      ) : (
        <div className="stack">
          <div className="metrics">
            {[
              [a.users.length, 'Pengguna'],
              [a.users.filter((u) => online(u, d.time)).length, 'Online'],
              [a.chats, 'Chat'],
              [a.messages, 'Pesan'],
            ].map(([v, l]) => (
              <div key={l}>
                <b>{v}</b>
                <small>{l}</small>
              </div>
            ))}
          </div>
          <div className="pills chosen">
            {['Kontrol', 'Pengguna', 'Broadcast', 'Laporan'].map((x, i) => (
              <button
                className={page === i ? 'selected' : ''}
                key={x}
                onClick={() => {
                  show(i)
                  say('')
                }}
              >
                {x}
              </button>
            ))}
          </div>
          {info && (
            <div className="note" role="status">
              {info}
            </div>
          )}
          {page === 0 ? (
            <>
              <div className="box stack">
                <div className="between">
                  <strong>Mode perawatan</strong>
                  <Toggle
                    disabled={busy || (!active && !reason.trim())}
                    label="Perawatan"
                    on={active}
                    click={() => run('maintenance', { on: !active, reason })}
                  />
                </div>
                <textarea
                  aria-label="Pesan perawatan"
                  value={reason}
                  maxLength={250}
                  onChange={(e) => change(e.target.value)}
                />
                <small>
                  Kalau aktif, cuma pemilik yang bisa masuk ke chat.
                </small>
                {reason !== d.settings.reason && (
                  <button
                    className="secondary"
                    disabled={!reason.trim() || busy}
                    onClick={() => run('maintenance', { on: active, reason })}
                  >
                    Simpan pesan
                  </button>
                )}
              </div>
              {Object.entries(features).map(([key, l]) => (
                <div className="between" key={key}>
                  {l}
                  <Toggle
                    label={l}
                    on={d.settings.features[key]}
                    disabled={busy}
                    click={() =>
                      run('feature', { key, on: !d.settings.features[key] })
                    }
                  />
                </div>
              ))}
              <small>
                Lampiran tersimpan · {(a.bytes / 1048576).toFixed(1)} MB
              </small>
            </>
          ) : page === 1 ? (
            <>
              <input
                type="search"
                placeholder="Cari username"
                className="input"
                value={q}
                onChange={(e) => set(e.target.value)}
              />
              {a.users
                .filter((x) => x.username.includes(q.toLowerCase()))
                .map((x) => (
                  <div key={x.id} className="row">
                    <Avatar size={40} a={x} active={online(x, d.time)} />
                    <div className="flex">
                      <Name a={x} />
                      <small>
                        @{x.username}
                        {x.banned ? ' · Diblokir' : ''}
                      </small>
                    </div>
                    {!x.owner ? (
                      <>
                        <Btn
                          icon={BadgeCheck}
                          cls={x.verified ? 'bright' : ''}
                          disabled={busy}
                          label={x.verified ? 'Cabut lencana' : 'Beri lencana'}
                          onClick={() =>
                            run('verify', { id: x.id, on: !x.verified })
                          }
                        />
                        <button
                          className={x.banned ? 'link' : 'red'}
                          disabled={busy}
                          onClick={() =>
                            run('ban', { id: x.id, on: !x.banned })
                          }
                        >
                          {x.banned ? 'Unban' : 'Ban'}
                        </button>
                      </>
                    ) : (
                      <small>Pemilik</small>
                    )}
                  </div>
                ))}
            </>
          ) : page === 2 ? (
            <>
              <input
                className="input"
                placeholder="Versi, misalnya 1.1.0 (opsional)"
                maxLength={30}
                value={version}
                onChange={(e) => ver(e.target.value)}
              />
              <textarea
                maxLength={700}
                placeholder="Tulis pengumuman untuk semua pengguna"
                value={message}
                onChange={(e) => type(e.target.value)}
              />
              <button
                className="primary"
                disabled={busy || !message.trim()}
                onClick={() => run('announce', { text: message, version })}
              >
                Siarkan ke semua
              </button>
              <h3>Riwayat rilis</h3>
              {d.announcements
                .filter((x) => x.version)
                .map((x) => (
                  <article className="box" key={x.id}>
                    <b>
                      {x.version} · {day(x.time)}
                    </b>
                    <p>{x.text}</p>
                  </article>
                ))}
            </>
          ) : (
            <>
              {!a.reports.length && <p>Belum ada laporan.</p>}
              {a.reports.map((x) => (
                <div key={x.id} className="box stack">
                  <b>
                    @{a.users.find((y) => y.id === x.by)?.username} melaporkan @
                    {a.users.find((y) => y.id === x.who)?.username}
                  </b>
                  <p>{x.text}</p>
                  {x.resolved ? (
                    <small>Selesai</small>
                  ) : (
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() => run('resolve', { id: x.id })}
                    >
                      Tandai selesai
                    </button>
                  )}
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </Modal>
  )
}
