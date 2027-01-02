import { useState } from 'react'
import {
  UserRound,
  Eye,
  EyeOff,
  LockKeyhole,
  Smartphone,
  AtSign,
  ArrowRight,
  Download,
  HelpCircle,
  KeyRound,
  ArrowLeft,
  ChevronDown,
  ShieldCheck,
} from 'lucide-react'
import {
  Brand,
  Btn,
  Loader,
  Modal,
  call,
  useTicker,
  install,
  installInfo,
} from './ui'
export default function Login({ config, done, initialError }) {
  const [mode, setMode] = useState('login'),
    [popup, setPopup] = useState(''),
    [show, setShow] = useState(false),
    [error, setError] = useState(initialError || ''),
    [busy, setBusy] = useState(false),
    [user, setUser] = useState(''),
    [pass, setPass] = useState(''),
    [name, setName] = useState(''),
    [phone, setPhone] = useState(''),
    [prefix, setPrefix] = useState('+62'),
    [code, setCode] = useState(''),
    [next, setNext] = useState(0)
  const now = useTicker(),
    sms = ['sms', 'verify'].includes(mode),
    verify = mode === 'verify',
    reg = mode === 'register',
    number =
      prefix +
      phone
        .replace(/\D/g, '')
        .replace(new RegExp('^' + prefix.replace(/\D/g, '')), '')
        .replace(/^0+/, '')
  const change = (x) => {
    setMode(x)
    setError('')
    setShow(false)
    setCode('')
  }
  async function submit(e, act = mode) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (sms && !config.sms)
        throw Error('SMS belum aktif. Pakai username dulu, ya.')
      await call(
        act,
        sms
          ? { phone: number, code }
          : { username: user.trim(), password: pass, name: name.trim() },
      )
      if (act === 'sms') {
        if (mode !== 'verify') change('verify')
        setNext(Date.now() + 60000)
      } else await done()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="entry">
      <header className="top">
        <Brand />
        <div className="row">
          <button
            className="install"
            onClick={() => install(() => setPopup('Pasang aplikasi'))}
          >
            <Download size={17} /> <span>Pasang aplikasi</span>
          </button>
          <Btn
            icon={HelpCircle}
            label="Bantuan"
            onClick={() => setPopup('Bantuan')}
          />
        </div>
      </header>
      <div className="intro">
        <h1>
          Ngobrol bebas.
          <br />
          <em>Tetap dekat.</em>
        </h1>
        <p>Chat, telepon, dan berbagi cerita bareng teman.</p>
      </div>
      <main className="entryPanel">
        <div className="glass login">
          <h2>
            {reg ? 'Buat akun' : verify ? 'Cek SMS kamu' : 'Selamat datang'}
            <span className="star" aria-hidden="true">
              ✦
            </span>
          </h2>
          <p>
            {reg
              ? 'Pilih username biar teman bisa nemuin kamu.'
              : verify
                ? 'Masukkan kode yang dikirim ke ' + number + '.'
                : 'Masuk ke KAIZO Chat untuk mulai ngobrol.'}
          </p>
          {!verify && (
            <div className="switcher">
              <button aria-pressed={!sms} onClick={() => change('login')}>
                <UserRound size={17} />
                Username
              </button>
              <button aria-pressed={sms} onClick={() => change('sms')}>
                <Smartphone size={17} />
                Nomor HP
              </button>
            </div>
          )}
          <form className="stack" onSubmit={(e) => submit(e)}>
            {!sms ? (
              <>
                {reg && (
                  <label>
                    Nama tampilan
                    <div className="field">
                      <UserRound />
                      <input
                        maxLength={36}
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        autoComplete="nickname"
                        placeholder="Nama kamu"
                      />
                    </div>
                  </label>
                )}
                <label>
                  Username
                  <div className="field">
                    <AtSign />
                    <input
                      required
                      autoCapitalize="none"
                      minLength={3}
                      maxLength={24}
                      value={user}
                      onChange={(e) => setUser(e.target.value)}
                      autoComplete="username"
                      placeholder="Masukkan username"
                    />
                  </div>
                </label>
                <label>
                  Kata sandi
                  <div className="field">
                    <LockKeyhole />
                    <input
                      required
                      minLength={8}
                      maxLength={128}
                      type={show ? 'text' : 'password'}
                      placeholder={
                        reg ? 'Minimal 8 karakter' : 'Masukkan kata sandi'
                      }
                      value={pass}
                      onChange={(e) => setPass(e.target.value)}
                      autoComplete={reg ? 'new-password' : 'current-password'}
                    />
                    <Btn
                      icon={show ? EyeOff : Eye}
                      label={show ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                      onClick={() => setShow(!show)}
                    />
                  </div>
                </label>
              </>
            ) : verify ? (
              <label>
                Kode OTP
                <div className="field">
                  <KeyRound />
                  <input
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    placeholder="Kode verifikasi"
                    value={code}
                    pattern="[0-9]{4,10}"
                    onChange={(e) => setCode(e.target.value)}
                    required
                  />
                </div>
              </label>
            ) : (
              <>
                <label>
                  Nomor HP
                  <div className="field">
                    <div className="country">
                      <select
                        aria-label="Kode negara"
                        value={prefix}
                        onChange={(e) => setPrefix(e.target.value)}
                      >
                        {[
                          '+62',
                          '+60',
                          '+65',
                          '+81',
                          '+82',
                          '+63',
                          '+91',
                          '+1',
                          '+44',
                          '+61',
                          '+66',
                          '+86',
                          '+49',
                          '+33',
                          '+971',
                        ].map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                      <ChevronDown size={14} />
                    </div>
                    <input
                      type="tel"
                      autoComplete="tel-national"
                      inputMode="tel"
                      maxLength={17}
                      placeholder="812 3456 7890"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </div>
                </label>
                <p className="note">
                  {config.sms
                    ? 'Kode verifikasi sekali pakai akan dikirim lewat SMS.'
                    : 'Layanan SMS belum aktif. Kamu bisa daftar dan masuk dengan username sekarang.'}
                </p>
              </>
            )}
            {error && (
              <div className="warn" role="alert">
                {error}
              </div>
            )}
            {sms && !config.sms ? (
              <button
                className="primary"
                type="button"
                onClick={() => change('login')}
              >
                Pakai username <ArrowRight />
              </button>
            ) : (
              <button disabled={busy} className="primary" type="submit">
                {busy ? (
                  <Loader />
                ) : (
                  <>
                    {reg
                      ? 'Buat akun'
                      : verify
                        ? 'Verifikasi'
                        : sms
                          ? 'Kirim kode OTP'
                          : 'Masuk'}
                    <ArrowRight size={20} />
                  </>
                )}
              </button>
            )}
          </form>
          {verify ? (
            <div className="between small">
              <button className="link" onClick={() => change('sms')}>
                <ArrowLeft size={15} /> Ubah nomor
              </button>
              <button
                className="link"
                disabled={next > now || busy}
                onClick={(e) => submit(e, 'sms')}
              >
                Kirim ulang{' '}
                {next > now ? Math.ceil((next - now) / 1000) + ' dtk' : ''}
              </button>
            </div>
          ) : (
            <div className="formFoot">
              {reg ? 'Sudah punya akun?' : 'Belum punya akun?'}{' '}
              <button
                className="link"
                onClick={() => change(reg ? 'login' : 'register')}
              >
                {reg ? 'Masuk' : 'Daftar sekarang'}
              </button>
            </div>
          )}
        </div>
        <div className="privacy">
          <ShieldCheck size={15} />{' '}
          <button onClick={() => setPopup('Privasi')}>Privasi</button>
          <i />{' '}
          <button onClick={() => setPopup('Bantuan')}>Pusat bantuan</button>
        </div>
      </main>
      {popup && (
        <Modal title={popup} close={() => setPopup('')}>
          {popup === 'Pasang aplikasi' ? (
            installInfo
          ) : popup === 'Bantuan' ? (
            <div className="stack copy">
              <h3>Baru di KAIZO?</h3>
              <p>
                Pilih <b>Daftar sekarang</b>. Setelah masuk, ketuk tombol chat
                baru dan cari username teman yang juga punya akun KAIZO.
              </p>
              <h3>Masuk lewat SMS</h3>
              <p>
                {config.sms
                  ? 'Pilih kode negara, lalu ketik nomor HP tanpa kode negara.'
                  : 'Layanan SMS belum aktif. Untuk sekarang, gunakan username dan kata sandi.'}{' '}
                Akun nomor HP terpisah dari akun username.
              </p>
              <h3>Jaga akses akun</h3>
              <p>
                Simpan kata sandi dengan baik. Pemulihan sandi belum tersedia.
                Jangan pernah membagikan kode login.
              </p>
            </div>
          ) : (
            <div className="stack copy">
              <p>
                Pengguna lain bisa menemukan profilmu lewat username. Status
                selama 24 jam hanya terlihat oleh orang yang pernah kamu kirimi
                pesan pribadi.
              </p>
              <p>
                Pesan dan file disimpan di server dalam bentuk terenkripsi.
                Server bisa membaca data untuk menampilkannya ke anggota chat.
                KAIZO belum menggunakan enkripsi end-to-end untuk pesan.
              </p>
              <p>
                Sesi masuk disimpan hingga 30 hari di perangkat ini. Jangan lupa
                keluar dari perangkat bersama.
              </p>
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}
