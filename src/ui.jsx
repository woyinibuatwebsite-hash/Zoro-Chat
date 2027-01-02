import { useEffect, useState, useRef } from 'react'
import {
  BadgeCheck,
  X,
  Users,
  Download,
  LoaderCircle,
  FileText,
} from 'lucide-react'
export const call = async (action, payload = {}, file) => {
  const headers = {
    'X-Zoro': '1',
    'Content-Type': file ? 'application/octet-stream' : 'application/json',
  }
  let data = { ...payload, action }
  if (file) {
    if (file.size > 4 * 1024 * 1024) throw new Error('File maksimal 4 MB.')
    data = {
      ...data,
      name: file.name || 'Audio',
      mime: file.type.split(';')[0],
    }
    const encoded = Array.from(
      new TextEncoder().encode(JSON.stringify(data)),
      (c) => String.fromCharCode(c),
    ).join('')
    headers['X-Zoro-Meta'] = btoa(encoded)
  }
  const res = await fetch('/api/zoro', {
    method: 'POST',
    headers,
    body: file || JSON.stringify(data),
    signal: AbortSignal.timeout(file ? 55000 : 22000),
  })
  const info = await res
    .json()
    .catch(() => ({ error: 'Koneksi ke server terganggu.' }))
  if (!res.ok || info.error)
    throw Object.assign(Error(info.error || 'Terjadi masalah. Coba lagi.'), {
      status: res.status,
    })
  return info
}
export const clock = (t) =>
  new Date(t)
    .toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    .replace('.', ':')
export const day = (t) =>
  new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })
export function when(t) {
  if (!t) return ''
  const date = new Date(t)
  return date.toDateString() === new Date().toDateString() ? clock(t) : day(t)
}
export const online = (a, now = Date.now()) =>
  a?.seen && now - a.seen < 50000 && now - a.seen > -5000
export const other = (r, state) =>
  state.users[r.members.find((id) => id !== state.me.id)]
export const nameOf = (r, d) =>
  r.group ? r.title : other(r, d)?.name || 'Pengguna'
export const label = (m) =>
  m?.deleted
    ? 'Pesan dihapus'
    : m?.text ||
      (m?.file
        ? {
            image: 'Foto',
            video: 'Video',
            voice: 'Pesan suara',
            document: m.file.name,
          }[m.file.type] || 'File'
        : m?.location
          ? 'Lokasi'
          : m?.sticker != null
            ? 'Stiker'
            : '')
export const urlOf = (f) => '/api/zoro?file=' + f.id
export const colors = [
  '#8847ec',
  '#1e849b',
  '#c54386',
  '#2d73cf',
  '#cb6749',
  '#298267',
  '#805fca',
  '#bc4c59',
]
export function Avatar({ a, size = 46, active, group }) {
  const [broken, fail] = useState('')
  const photo = !group && a?.photo
  const style = {
    width: size,
    height: size,
    fontSize: size * 0.39,
    background:
      'linear-gradient(145deg,' +
      colors[group ? 0 : Math.min(7, Math.max(0, a?.avatar || 0))] +
      ' 10%,#241640 132%)',
  }
  return (
    <span className="avatar" style={style}>
      {group ? (
        <Users size={size * 0.5} />
      ) : (
        Array.from(a?.name || '?')[0].toUpperCase()
      )}
      {photo && broken !== photo && (
        <img
          alt=""
          src={urlOf({ id: photo })}
          onError={() => fail(photo)}
          draggable={false}
        />
      )}
      {!!active && <i />}
    </span>
  )
}
export function Name({ a }) {
  return (
    <span className="person">
      <b>{a?.name || 'Pengguna'}</b>
      {a?.verified && (
        <BadgeCheck
          size={17}
          fill="#9871ff"
          stroke="#160e29"
          aria-label="Terverifikasi"
        />
      )}
    </span>
  )
}
export function Brand() {
  return (
    <div className="brand">
      <img alt="" src="/mark.svg" />
      <strong>KAIZO</strong>
      <span>Chat</span>
    </div>
  )
}
export function Btn({ icon: Icon, label, size = 21, cls = '', ...rest }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={'icon ' + cls}
      {...rest}
    >
      <Icon size={size} />
    </button>
  )
}
export function Loader() {
  return <LoaderCircle className="spin" size={21} />
}
export function Modal({ title, children, close, wide = false }) {
  const dialog = useRef()
  useEffect(() => {
    dialog.current?.showModal()
    return () => dialog.current?.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      className={wide ? 'wide' : ''}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="sheet">
        <div className="sheetTitle">
          <h2>{title}</h2>
          <Btn icon={X} label="Tutup" onClick={close} />
        </div>
        {children}
      </div>
    </dialog>
  )
}
export async function squarePhoto(file) {
  const img = await createImageBitmap(file)
  const side = Math.min(img.width, img.height),
    canvas = document.createElement('canvas')
  canvas.width = canvas.height = Math.min(512, side)
  const pen = canvas.getContext('2d')
  pen.fillStyle = '#fff'
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.drawImage(
    img,
    (img.width - side) / 2,
    (img.height - side) / 2,
    side,
    side,
    0,
    0,
    canvas.width,
    canvas.height,
  )
  const blob = await new Promise((ok) =>
    canvas.toBlob(ok, 'image/jpeg', 0.88),
  )
  return new File([blob], 'foto-profil.jpg', { type: 'image/jpeg' })
}
export function MediaView({ f, onPhoto, save }) {
  const src = urlOf(f)
  const saveLink = (label) =>
    save && (
      <a className="saveMedia" href={src + '&save=1'} download={f.name}>
        <Download size={17} /> {label}
      </a>
    )
  if (f.type === 'image')
    return (
      <>
        <button type="button" className="photo" onClick={() => onPhoto?.(src)}>
          <img loading="lazy" src={src} alt={f.name} />
        </button>
        {saveLink('Download foto')}
      </>
    )
  if (f.type === 'video')
    return (
      <>
        <video controls playsInline preload="metadata" src={src} />
        {saveLink('Download video')}
      </>
    )
  if (f.type === 'voice') return <audio controls preload="metadata" src={src} />
  return (
    <a className="row doc" href={src} download={f.name}>
      <FileText />
      <span className="flex cut">
        {f.name}
        <small>{Math.ceil(f.size / 1024)} KB</small>
      </span>
      <Download size={18} />
    </a>
  )
}
export function Toggle({ on, click, label, disabled }) {
  return (
    <button
      type="button"
      className={'toggle ' + (on ? 'on' : '')}
      disabled={disabled}
      onClick={click}
      role="switch"
      aria-checked={!!on}
      aria-label={label}
    >
      <i />
    </button>
  )
}
export function useTicker(period = 1000) {
  const [t, set] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => set(Date.now()), period)
    return () => clearInterval(timer)
  }, [period])
  return t
}
let installEvent
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  installEvent = e
})
export async function install(fallback) {
  if (!installEvent) return fallback()
  await installEvent.prompt()
  installEvent = null
}
export const installInfo = (
  <div className="stack copy">
    <p>
      Di Chrome Android, buka menu ⋮ lalu pilih <b>Tambahkan ke layar utama</b>{' '}
      dan <b>Instal</b>.
    </p>
    <p>
      Di Safari iPhone, ketuk Bagikan lalu <b>Tambah ke Layar Utama</b>. Di
      komputer, cari ikon instal di sisi kanan kolom alamat.
    </p>
  </div>
)
