import { useEffect, useRef, useState } from 'react'
import { Phone, PhoneOff, Mic, MicOff, Video, VideoOff } from 'lucide-react'
import { call, Avatar, Btn, other, useTicker } from './ui'
function Feed({ stream, muted = false, cls }) {
  const ref = useRef()
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream
      if (stream) ref.current.play().catch(() => {})
    }
  }, [stream])
  return <video autoPlay playsInline muted={muted} ref={ref} className={cls} />
}
function PhoneView({
  phase,
  person,
  video,
  local,
  remote,
  hang,
  answer,
  mute,
  cam,
  muted,
  paused,
  time,
}) {
  const now = useTicker(),
    sec = Math.max(0, Math.floor((now - time) / 1000))
  return (
    <div className="phoneOverlay">
      <div className="phoneCard">
        {remote && <Feed stream={remote} cls={video ? 'remote' : 'audible'} />}
        {local && video && (
          <Feed
            stream={local}
            muted
            cls={'local ' + (paused ? 'paused' : '')}
          />
        )}
        <div className={'callInfo ' + (video && remote ? 'connected' : '')}>
          {(!remote || !video) && <Avatar a={person} size={94} />}
          <h2>{person?.name}</h2>
          <p>
            {phase === 'ring'
              ? 'Panggilan ' + (video ? 'video' : 'suara') + ' masuk'
              : phase === 'dial'
                ? 'Memanggil…'
                : phase === 'talk'
                  ? String(Math.floor(sec / 60)).padStart(2, '0') +
                    ':' +
                    String(sec % 60).padStart(2, '0')
                  : 'Menyambungkan…'}
          </p>
        </div>
        <div className="row phoneButtons">
          {local && (
            <Btn
              label={muted ? 'Nyalakan mikrofon' : 'Matikan mikrofon'}
              icon={muted ? MicOff : Mic}
              onClick={mute}
            />
          )}
          <Btn
            icon={PhoneOff}
            label="Tutup panggilan"
            cls="danger"
            onClick={hang}
          />
          {phase === 'ring' && (
            <Btn
              icon={video ? Video : Phone}
              label="Terima"
              cls="green"
              onClick={answer}
            />
          )}
          {local && video && (
            <Btn
              label={paused ? 'Nyalakan kamera' : 'Matikan kamera'}
              icon={paused ? VideoOff : Video}
              onClick={cam}
            />
          )}
        </div>
      </div>
    </div>
  )
}
async function gather(pc) {
  if (pc.iceGatheringState !== 'complete')
    await new Promise((resolve) => {
      let timer
      function finish() {
        clearTimeout(timer)
        pc.removeEventListener('icegatheringstatechange', check)
        resolve()
      }
      function check() {
        if (pc.iceGatheringState === 'complete') finish()
      }
      timer = setTimeout(finish, 4500)
      pc.addEventListener('icegatheringstatechange', check)
    })
  return pc.localDescription.sdp
}
export default function usePhone(d, sync, toast) {
  const [view, set] = useState(null),
    link = useRef(null),
    skipped = useRef(new Set())
  const patch = (l, p) => {
    if (link.current === l) {
      Object.assign(l, p)
      set({ ...l })
    }
  }
  function hang(send = true, msg = '') {
    const l = link.current
    if (!l) return
    link.current = null
    set(null)
    clearTimeout(l.timer)
    l.local?.getTracks().forEach((t) => t.stop())
    l.pc?.close()
    if (l.id) {
      skipped.current.add(l.id)
      if (send)
        call('call', { room: l.room, id: l.id, task: 'end' })
          .then(() => sync())
          .catch(() => {})
    }
    if (msg) toast(msg)
  }
  async function connect(l, offer) {
    if (!l || l.connecting) return
    l.connecting = true
    clearTimeout(l.timer)
    l.timer = setTimeout(() => hang(true, 'Tidak ada jawaban.'), 60000)
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
      hang(true, 'Panggilan belum tersedia di browser ini.')
      return
    }
    patch(l, { phase: 'connecting' })
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true },
        video: l.video ? { facingMode: 'user', width: { ideal: 960 } } : false,
      })
      if (link.current !== l) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      patch(l, { local: stream })
      const ice = await call('ice')
      if (link.current !== l) return
      const pc = (l.pc = new RTCPeerConnection({ iceServers: ice.list }))
      stream.getTracks().forEach((t) => pc.addTrack(t, stream))
      pc.ontrack = (e) => patch(l, { remote: e.streams[0] })
      pc.onconnectionstatechange = () => {
        if (link.current !== l) return
        if (pc.connectionState === 'connected') {
          clearTimeout(l.timer)
          patch(l, { phase: 'talk', time: Date.now() })
        }
        if (pc.connectionState === 'failed')
          hang(
            true,
            'Koneksi panggilan gagal. Jaringan ini mungkin perlu server TURN.',
          )
      }
      if (offer)
        await pc.setRemoteDescription({
          type: 'offer',
          sdp: offer.trim() + '\r\n',
        })
      await pc.setLocalDescription(
        offer ? await pc.createAnswer() : await pc.createOffer(),
      )
      const sdp = await gather(pc)
      if (link.current !== l) return
      const out = await call('call', {
        room: l.room,
        task: offer ? 'answer' : 'offer',
        sdp,
        id: l.id,
        video: l.video,
      })
      if (link.current !== l) {
        if (out.call)
          call('call', { task: 'end', room: l.room, id: out.call }).catch(
            () => {},
          )
        return
      }
      if (!offer) patch(l, { id: out.call, phase: 'dial' })
      sync()
    } catch (e) {
      if (link.current === l)
        hang(
          true,
          e.name === 'NotAllowedError'
            ? 'Izinkan akses mikrofon dan kamera di browser.'
            : e.name === 'NotFoundError'
              ? 'Mikrofon atau kamera tidak ditemukan.'
              : e.message,
        )
    }
  }
  function start(r, video) {
    if (link.current || !r || r.group) return
    const l = { room: r.id, person: other(r, d), video, phase: 'connecting' }
    link.current = l
    set({ ...l })
    l.timer = setTimeout(() => hang(true, 'Tidak ada jawaban.'), 60000)
    connect(l)
  }
  useEffect(() => {
    const l = link.current
    if (!d?.calls || !d.settings.features.calls) {
      if (l) hang(false)
      return
    }
    if (l) {
      if (!d.users[l.person?.id] || d.users[l.person.id].unavailable)
        return hang(false)
      const c = d.calls.find((x) => x.id === l.id)
      if (c?.ended) return hang(false, 'Panggilan selesai.')
      if (c?.answer && l.pc && l.phase === 'dial' && !l.accepted) {
        l.accepted = true
        patch(l, { phase: 'connecting' })
        l.pc
          .setRemoteDescription({
            type: 'answer',
            sdp: c.answer.trim() + '\r\n',
          })
          .catch(() => {
            if (link.current === l) hang(true, 'Gagal menyambungkan panggilan.')
          })
      }
      if (l.phase === 'ring' && c?.answered) return hang(false)
    } else {
      const c = d.calls.find(
        (x) =>
          !x.answered &&
          !x.ended &&
          x.to === d.me.id &&
          x.offer &&
          d.time - x.time < 60000 &&
          !skipped.current.has(x.id),
      )
      if (c) {
        const r = {
          room: c.room,
          person: d.users[c.from],
          video: c.video,
          id: c.id,
          phase: 'ring',
          offer: c.offer,
        }
        link.current = r
        set({ ...r })
        r.timer = setTimeout(() => hang(true), 60000 - (d.time - c.time))
      }
    }
  }, [d])
  useEffect(() => {
    const leave = () => hang(true)
    window.addEventListener('pagehide', leave)
    return () => {
      window.removeEventListener('pagehide', leave)
      hang(false)
    }
  }, [])
  const toggle = (kind, key) => {
    const l = link.current
    if (!l?.local) return
    l.local
      .getTracks()
      .filter((t) => t.kind === kind)
      .forEach((t) => (t.enabled = !t.enabled))
    patch(l, { [key]: !l[key] })
  }
  return {
    active: !!view,
    start,
    view: view && (
      <PhoneView
        {...view}
        hang={() => hang(true)}
        answer={() => connect(link.current, view.offer)}
        mute={() => toggle('audio', 'muted')}
        cam={() => toggle('video', 'paused')}
      />
    ),
  }
}
