import { useEffect, useRef, useState } from 'react'
import {
  PhoneOff,
  Mic,
  MicOff,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Send,
} from 'lucide-react'
import { call, Avatar, Btn, useTicker } from './ui'

// Telepon AI Jonathan: suara user dikenali browser (SpeechRecognition
// id-ID, paling bener di Chrome), teksnya dikirim ke server yang nanya
// Groq, balasannya diucapkan speechSynthesis. Kalo browser ga dukung
// pengenalan suara, tetap bisa ketik di layar panggilan.
const SR =
  typeof window !== 'undefined'
    ? window.SpeechRecognition || window.webkitSpeechRecognition
    : null

export default function AiCall({ person, me, video, hang }) {
  const [phase, setPhase] = useState('connecting') // connecting|talk
  const [state, setState] = useState('idle') // idle|listening|thinking|speaking
  const [caption, setCaption] = useState('')
  const [heard, setHeard] = useState('')
  const [muted, setMuted] = useState(false)
  const [speaker, setSpeaker] = useState(true)
  const [camOn, setCamOn] = useState(video)
  const [typed, setTyped] = useState('')
  const [local, setLocal] = useState(null)
  const started = useRef(Date.now())
  const history = useRef([])
  const rec = useRef(null)
  const alive = useRef(true)
  const flags = useRef({ muted: false, speaker: true, state: 'idle' })
  flags.current = { muted, speaker, state }
  const now = useTicker()
  const sec = Math.max(0, Math.floor((now - started.current) / 1000))
  const clock =
    String(Math.floor(sec / 60)).padStart(2, '0') +
    ':' +
    String(sec % 60).padStart(2, '0')

  function speak(text, thenListen = true) {
    setCaption(text)
    if (!flags.current.speaker || !window.speechSynthesis) {
      setState('idle')
      if (thenListen) setTimeout(listen, 350)
      return
    }
    setState('speaking')
    speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'id-ID'
    u.rate = 1.03
    u.pitch = 0.95
    const v = speechSynthesis
      .getVoices()
      .find((x) => x.lang?.toLowerCase().startsWith('id'))
    if (v) u.voice = v
    u.onend = u.onerror = () => {
      if (!alive.current) return
      setState('idle')
      if (thenListen) setTimeout(listen, 300)
    }
    speechSynthesis.speak(u)
  }

  async function send(text) {
    const clean = text.trim()
    if (!clean || !alive.current) return
    setHeard(clean)
    setState('thinking')
    try {
      const out = await call('jonathanCall', {
        text: clean,
        history: history.current.slice(-12),
      })
      history.current.push(
        { role: 'user', content: clean },
        { role: 'assistant', content: out.text },
      )
      if (alive.current) speak(out.text)
    } catch (e) {
      if (alive.current)
        speak(
          e.status === 429
            ? 'waduh, gua lagi kebanyakan ditanya nih, tunggu bentar ya terus ngomong lagi.'
            : 'aduh, koneksi gua ngadat bentar. coba ngomong lagi ya.',
        )
    }
  }

  function listen() {
    if (!alive.current || flags.current.muted || !SR) return
    if (flags.current.state === 'speaking' || flags.current.state === 'thinking')
      return
    try {
      rec.current?.abort()
    } catch {}
    const r = new SR()
    rec.current = r
    r.lang = 'id-ID'
    r.interimResults = true
    r.continuous = false
    let final = ''
    r.onresult = (e) => {
      let interim = ''
      for (const res of e.results) {
        if (res.isFinal) final += res[0].transcript
        else interim += res[0].transcript
      }
      setHeard(final || interim)
    }
    r.onerror = (e) => {
      if (!alive.current) return
      setState('idle')
      if (e.error === 'not-allowed')
        setCaption(
          'mikrofonnya belum diizinin nih, izinin di browser ya, atau ketik aja di bawah.',
        )
    }
    r.onend = () => {
      if (!alive.current) return
      if (final.trim()) send(final)
      else if (flags.current.state === 'listening') setState('idle')
    }
    setState('listening')
    try {
      r.start()
    } catch {
      setState('idle')
    }
  }

  // sapaan pembuka pas tersambung
  useEffect(() => {
    const t = setTimeout(() => {
      if (!alive.current) return
      setPhase('talk')
      started.current = Date.now()
      speak(
        me?.username === 'kaizo'
          ? 'halo nelzz, gua jonathan. udah tersambung nih, ngomong aja, gua dengerin.'
          : 'halo, gua jonathan. udah tersambung nih, ngomong aja, gua dengerin.',
      )
    }, 1100)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // kamera buat video call, izin ditolak pun suara tetap jalan
  useEffect(() => {
    if (!video || !camOn) return
    let stream
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 } } })
      .then((s) => {
        stream = s
        if (alive.current) setLocal(s)
        else s.getTracks().forEach((t) => t.stop())
      })
      .catch(() =>
        setCaption('kamera ga diizinin, santai, suaranya tetap jalan kok.'),
      )
    return () => {
      stream?.getTracks().forEach((t) => t.stop())
      setLocal(null)
    }
  }, [video, camOn])

  useEffect(
    () => () => {
      alive.current = false
      try {
        rec.current?.abort()
      } catch {}
      speechSynthesis?.cancel()
    },
    [],
  )

  const status =
    phase === 'connecting'
      ? 'Menyambungkan ke Jonathan…'
      : state === 'listening'
        ? 'Lagi dengerin lu…'
        : state === 'thinking'
          ? 'Jonathan lagi mikir…'
          : state === 'speaking'
            ? 'Jonathan lagi ngomong'
            : clock

  return (
    <div className="phoneOverlay">
      <div className="phoneCard aiCard">
        {local && camOn && (
          <LocalFeed stream={local} />
        )}
        <div className="callInfo aiInfo">
          <div className={'aiAvatar ' + (state === 'speaking' ? 'talking' : '')}>
            <Avatar a={person} size={video ? 150 : 110} />
            {state === 'speaking' && (
              <span className="aiBars" aria-hidden="true">
                <i /><i /><i /><i /><i />
              </span>
            )}
          </div>
          <h2>{person?.name || 'Jonathan'}</h2>
          <p>{status}</p>
          {phase === 'talk' && state !== 'idle' && <p className="aiClock">{clock}</p>}
          {heard && <p className="aiHeard">“{heard}”</p>}
          {caption && <p className="aiCaption">{caption}</p>}
          {!SR && (
            <p className="aiNote">
              Browser ini belum dukung pengenalan suara, ketik aja di bawah,
              Jonathan tetap jawab pake suara. Buat ngomong langsung, pake
              Chrome ya.
            </p>
          )}
        </div>
        <form
          className="aiType"
          onSubmit={(e) => {
            e.preventDefault()
            if (!typed.trim()) return
            speechSynthesis?.cancel()
            const t = typed
            setTyped('')
            send(t)
          }}
        >
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="atau ketik di sini…"
            aria-label="Ketik buat Jonathan"
          />
          <Btn icon={Send} label="Kirim" type="submit" />
        </form>
        <div className="row phoneButtons aiButtons">
          <Btn
            label={muted ? 'Nyalakan mikrofon' : 'Matikan mikrofon'}
            icon={muted ? MicOff : Mic}
            cls={muted ? 'danger' : ''}
            onClick={() => {
              const next = !muted
              setMuted(next)
              if (next) {
                try {
                  rec.current?.abort()
                } catch {}
                if (state === 'listening') setState('idle')
              } else setTimeout(listen, 200)
            }}
          />
          {SR && (
            <Btn
              label="Ngomong sekarang"
              icon={Mic}
              cls={state === 'listening' ? 'green' : ''}
              onClick={() => {
                // satu-satunya cara motong Jonathan: pencet tombol ini
                speechSynthesis?.cancel()
                setState('idle')
                flags.current.state = 'idle'
                setTimeout(listen, 150)
              }}
            />
          )}
          <Btn icon={PhoneOff} label="Tutup panggilan" cls="danger" onClick={hang} />
          <Btn
            label={speaker ? 'Matikan suara Jonathan' : 'Nyalakan suara Jonathan'}
            icon={speaker ? Volume2 : VolumeX}
            onClick={() => {
              const next = !speaker
              setSpeaker(next)
              flags.current.speaker = next
              if (!next) {
                speechSynthesis?.cancel()
                if (state === 'speaking') {
                  setState('idle')
                  setTimeout(listen, 300)
                }
              }
            }}
          />
          {video && (
            <Btn
              label={camOn ? 'Matikan kamera' : 'Nyalakan kamera'}
              icon={camOn ? Video : VideoOff}
              onClick={() => setCamOn(!camOn)}
            />
          )}
        </div>
      </div>
    </div>
  )
}

function LocalFeed({ stream }) {
  const ref = useRef()
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream
      ref.current.play().catch(() => {})
    }
  }, [stream])
  return <video autoPlay playsInline muted ref={ref} className="local" />
}
