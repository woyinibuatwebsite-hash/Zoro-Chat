import { useEffect, useRef, useState } from 'react'
import {
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  Video,
  VideoOff,
  SwitchCamera,
} from 'lucide-react'
import { call, Avatar, Btn, other, useTicker } from './ui'
import AiCall from './aicall'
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
  flip,
  muted,
  paused,
  time,
  ringing,
  peerMuted,
  peerPaused,
}) {
  const now = useTicker(),
    sec = Math.max(0, Math.floor((now - time) / 1000)),
    clock =
      String(Math.floor(sec / 60)).padStart(2, '0') +
      ':' +
      String(sec % 60).padStart(2, '0')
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
                ? ringing
                  ? 'Berdering…'
                  : 'Memanggil…'
                : phase === 'talk'
                  ? clock
                  : phase === 'reconnecting'
                    ? 'Koneksi putus, menyambungkan ulang… ' + clock
                    : 'Menyambungkan…'}
          </p>
          {phase === 'talk' && (peerMuted || peerPaused) && (
            <p className="callPeerState">
              {peerMuted && peerPaused
                ? 'Mikrofon dan kamera lawan mati'
                : peerMuted
                  ? 'Mikrofon lawan mati'
                  : 'Kamera lawan mati'}
            </p>
          )}
        </div>
        <div className="row phoneButtons">
          {local && (
            <Btn
              label={muted ? 'Nyalakan mikrofon' : 'Matikan mikrofon'}
              icon={muted ? MicOff : Mic}
              onClick={mute}
            />
          )}
          {local && video && (
            <Btn label="Ganti kamera" icon={SwitchCamera} onClick={flip} />
          )}
          <Btn
            icon={PhoneOff}
            label={phase === 'ring' ? 'Tolak panggilan' : 'Tutup panggilan'}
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
  function sendEnd(l, reason) {
    if (!l.id) return
    const body = JSON.stringify({
      action: 'call',
      room: l.room,
      id: l.id,
      task: 'end',
      reason: reason || '',
    })
    // keepalive bikin permintaan tetap terkirim walau tab lagi ditutup,
    // beda sama fetch biasa yang ikut mati bareng halamannya.
    fetch('/api/zoro', {
      method: 'POST',
      headers: { 'X-Zoro': '1', 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    })
      .then(() => sync())
      .catch(() => {})
  }
  function hang(send = true, msg = '', reason = '') {
    const l = link.current
    if (!l) return
    link.current = null
    set(null)
    clearTimeout(l.timer)
    clearTimeout(l.dropTimer)
    clearInterval(l.pingTimer)
    l.local?.getTracks().forEach((t) => t.stop())
    l.pc?.close()
    if (l.id) {
      skipped.current.add(l.id)
      if (send) sendEnd(l, reason)
    }
    if (msg) toast(msg)
  }
  function ping(l) {
    if (!l.id || link.current !== l) return
    call('call', {
      room: l.room,
      id: l.id,
      task: 'ping',
      muted: !!l.muted,
      paused: !!l.paused,
    }).catch(() => {})
  }
  function startPing(l) {
    clearInterval(l.pingTimer)
    ping(l)
    l.pingTimer = setInterval(() => ping(l), 10000)
  }
  async function restartIce(l) {
    if (link.current !== l || !l.pc || l.restarting) return
    if ((l.restarts || 0) >= 3)
      return hang(
        true,
        'Koneksi panggilan gagal. Coba pindah jaringan, atau telepon lagi.',
      )
    l.restarting = true
    l.restarts = (l.restarts || 0) + 1
    patch(l, { phase: 'reconnecting' })
    try {
      await l.pc.setLocalDescription(
        await l.pc.createOffer({ iceRestart: true }),
      )
      const sdp = await gather(l.pc)
      if (link.current !== l) return
      await call('call', { room: l.room, id: l.id, task: 'reoffer', sdp })
      clearTimeout(l.dropTimer)
      l.dropTimer = setTimeout(() => {
        if (link.current === l && l.phase === 'reconnecting')
          hang(true, 'Koneksi lawan terputus.')
      }, 20000)
    } catch {
      if (link.current === l)
        hang(true, 'Koneksi panggilan gagal. Coba telepon lagi.')
    } finally {
      l.restarting = false
    }
  }
  function watchPc(l, pc) {
    pc.ontrack = (e) => patch(l, { remote: e.streams[0] })
    pc.onconnectionstatechange = () => {
      if (link.current !== l) return
      if (pc.connectionState === 'connected') {
        clearTimeout(l.timer)
        clearTimeout(l.dropTimer)
        l.restarts = 0
        patch(l, { phase: 'talk', time: l.time || Date.now() })
      }
      if (pc.connectionState === 'disconnected') {
        if (l.phase === 'talk') patch(l, { phase: 'reconnecting' })
        clearTimeout(l.dropTimer)
        l.dropTimer = setTimeout(() => {
          if (link.current !== l) return
          if (pc.connectionState === 'connected') return
          // yang nelpon duluan yang mulai ICE restart, biar ga tabrakan
          if (l.caller) restartIce(l)
          else
            l.dropTimer = setTimeout(() => {
              if (link.current === l && pc.connectionState !== 'connected')
                hang(true, 'Koneksi lawan terputus.')
            }, 20000)
        }, 6000)
      }
      if (pc.connectionState === 'failed') {
        if (l.caller && l.id) restartIce(l)
        else if (l.phase === 'talk' || l.phase === 'reconnecting') {
          clearTimeout(l.dropTimer)
          l.dropTimer = setTimeout(() => {
            if (link.current === l && pc.connectionState !== 'connected')
              hang(
                true,
                'Koneksi panggilan gagal. Jaringan ini mungkin perlu server TURN.',
              )
          }, 20000)
        } else
          hang(
            true,
            'Koneksi panggilan gagal. Jaringan ini mungkin perlu server TURN.',
          )
      }
    }
  }
  async function connect(l, offer, reuseStream) {
    if (!l || l.connecting) return
    l.connecting = true
    clearTimeout(l.timer)
    l.timer = setTimeout(
      () => hang(true, 'Tidak ada jawaban.', 'timeout'),
      60000,
    )
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
      hang(true, 'Panggilan belum tersedia di browser ini.')
      return
    }
    patch(l, { phase: 'connecting' })
    try {
      const stream =
        reuseStream ||
        (await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
          video: l.video
            ? { facingMode: l.facing || 'user', width: { ideal: 960 } }
            : false,
        }))
      if (link.current !== l) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      patch(l, { local: stream })
      const ice = await call('ice')
      if (link.current !== l) return
      const pc = (l.pc = new RTCPeerConnection({ iceServers: ice.list }))
      stream.getTracks().forEach((t) => pc.addTrack(t, stream))
      watchPc(l, pc)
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
        if (out.call && !out.glare)
          call('call', { task: 'end', room: l.room, id: out.call }).catch(
            () => {},
          )
        return
      }
      if (out.glare && out.offer) {
        // kalian nelpon barengan: panggilan lawan yang menang, kita yang
        // jawab, pake stream lokal yang udah kebuka biar ga minta izin lagi
        pc.close()
        l.pc = null
        l.connecting = false
        l.caller = false
        patch(l, { id: out.call, video: !!out.video, phase: 'connecting' })
        toast('Kalian saling menelepon, menyambungkan…')
        startPing(l)
        const reuse =
          !out.video || stream.getVideoTracks().length ? stream : null
        if (!reuse) stream.getTracks().forEach((t) => t.stop())
        return await connect(l, out.offer, reuse)
      }
      if (!offer) patch(l, { id: out.call, phase: 'dial' })
      startPing(l)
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
    } finally {
      l.connecting = false
    }
  }
  function start(r, video) {
    if (link.current || !r || r.group) return
    const person = other(r, d)
    // telepon ke jonathan = telepon AI, bukan WebRTC ke akun kosong
    if (person?.username === 'jonathan') {
      const l = { room: r.id, person, video, phase: 'ai', ai: true }
      link.current = l
      set({ ...l })
      return
    }
    const l = {
      room: r.id,
      person,
      video,
      phase: 'connecting',
      caller: true,
      facing: 'user',
    }
    link.current = l
    set({ ...l })
    l.timer = setTimeout(
      () => hang(true, 'Tidak ada jawaban.', 'timeout'),
      60000,
    )
    connect(l)
  }
  async function handleReoffer(l, c) {
    if (!l.pc || l.handledRe === c.reTime) return
    l.handledRe = c.reTime
    patch(l, { phase: 'reconnecting' })
    try {
      await l.pc.setRemoteDescription({
        type: 'offer',
        sdp: c.reoffer.trim() + '\r\n',
      })
      await l.pc.setLocalDescription(await l.pc.createAnswer())
      const sdp = await gather(l.pc)
      if (link.current !== l) return
      await call('call', { room: l.room, id: l.id, task: 'reanswer', sdp })
    } catch {
      if (link.current === l)
        hang(true, 'Gagal menyambungkan ulang panggilan.')
    }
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
      if (c?.ended)
        return hang(
          false,
          c.reason === 'rejected'
            ? 'Panggilan ditolak.'
            : l.phase === 'talk' || l.phase === 'reconnecting'
              ? 'Panggilan selesai.'
              : '',
        )
      if (c) {
        if (l.phase === 'dial' && c.ringing && !l.ringing)
          patch(l, { ringing: true })
        const peerFlags = c.flags?.[l.person.id]
        if (peerFlags)
          patch(l, {
            peerMuted: !!peerFlags.muted,
            peerPaused: !!peerFlags.paused,
          })
        // lawan berhenti heartbeat: tabnya ditutup / jaringannya mati
        const peerSeen = c.seen?.[l.person.id]
        if (
          (l.phase === 'talk' || l.phase === 'reconnecting') &&
          peerSeen &&
          d.time - peerSeen > 35000
        )
          return hang(true, 'Koneksi lawan terputus.')
        if (c.reoffer && c.reofferBy !== d.me.id && l.pc) handleReoffer(l, c)
        if (c.reanswer && l.caller && l.pc && l.handledReAnswer !== c.reTime) {
          l.handledReAnswer = c.reTime
          l.pc
            .setRemoteDescription({
              type: 'answer',
              sdp: c.reanswer.trim() + '\r\n',
            })
            .catch(() => {})
        }
      }
      if (c?.answer && l.pc && l.phase === 'dial' && !l.accepted) {
        l.accepted = true
        patch(l, { phase: 'connecting' })
        l.pc
          .setRemoteDescription({
            type: 'answer',
            sdp: c.answer.trim() + '\r\n',
          })
          .catch(() => {
            if (link.current === l)
              hang(true, 'Gagal menyambungkan panggilan.')
          })
      }
      if (l.phase === 'ring' && c?.answered && !l.connecting) return hang(false)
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
          caller: false,
          facing: 'user',
        }
        link.current = r
        set({ ...r })
        r.timer = setTimeout(
          () => hang(true, '', 'timeout'),
          60000 - (d.time - c.time),
        )
        // kabarin penelpon kalo HP kita beneran berdering
        call('call', { room: c.room, id: c.id, task: 'ringing' }).catch(
          () => {},
        )
        startPing(r)
      }
    }
  }, [d])
  useEffect(() => {
    const leave = () => {
      const l = link.current
      if (l?.id) sendEnd(l, 'left')
    }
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
    ping(l)
  }
  async function flip() {
    const l = link.current
    if (!l?.local || !l.video || l.flipping) return
    l.flipping = true
    const next = l.facing === 'environment' ? 'user' : 'environment'
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { exact: next }, width: { ideal: 960 } },
      })
      if (link.current !== l) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      const track = stream.getVideoTracks()[0]
      track.enabled = !l.paused
      const sender = l.pc?.getSenders().find((s) => s.track?.kind === 'video')
      if (sender) await sender.replaceTrack(track)
      l.local.getVideoTracks().forEach((t) => t.stop())
      const merged = new MediaStream([...l.local.getAudioTracks(), track])
      patch(l, { local: merged, facing: next })
    } catch {
      toast('Kamera lain tidak ditemukan di perangkat ini.')
    } finally {
      l.flipping = false
    }
  }
  return {
    active: !!view,
    start,
    view: view && view.ai ? (
      <AiCall
        person={view.person}
        me={d.me}
        video={view.video}
        hang={() => hang(false)}
      />
    ) : view && (
      <PhoneView
        {...view}
        hang={() =>
          hang(true, '', view.phase === 'ring' ? 'rejected' : 'hangup')
        }
        answer={() => connect(link.current, view.offer)}
        mute={() => toggle('audio', 'muted')}
        cam={() => toggle('video', 'paused')}
        flip={flip}
      />
    ),
  }
}
