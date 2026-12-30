import { useEffect, useRef, useState } from 'react'
import { Phone, PhoneOff, Video, Mic, MicOff, VideoOff } from 'lucide-react'
import { client } from './client'
import './calls.css'

type CallMode = 'voice' | 'video'
type Call = {id:string; room:string; caller:string; callee:string; name:string; mode:CallMode; state:'ringing'|'accepted'|'ended'|'declined'; offer:string|null; answer:string|null; expires:string}
declare global { interface Window { GymQuestCalls?: { supported():boolean; ring?(userId:string, call:string, room:string, expires:string):void; stopRing?(userId:string, call:string):void } } }
const supported = () => Boolean(window.isSecureContext && typeof navigator.mediaDevices?.getUserMedia === 'function' &&
  window.RTCPeerConnection && (location.hostname !== 'appassets.androidplatform.net' || window.GymQuestCalls?.supported()))

async function rpc(op:string, args:object = {}):Promise<Call|null> {
  const {data,error} = await client!.rpc('gymquest_calls',{op,args}).abortSignal(AbortSignal.timeout(12000))
  if(error) throw new Error(error.code==='P0001' ? error.message : 'Calling is unavailable. Check your connection.')
  return data as Call|null
}
// A slow STUN server should not block signaling if a usable route is already available.
async function localDescription(peer:RTCPeerConnection, description:RTCSessionDescriptionInit) {
  await peer.setLocalDescription(description)
  if(peer.iceGatheringState !== 'complete') await new Promise<void>((resolve,reject)=>{
    let timeout:number
    const cleanup=()=>{clearTimeout(timeout);peer.removeEventListener('icegatheringstatechange',check)}
    const check=()=>{if(peer.iceGatheringState==='complete'){cleanup();resolve()}}
    timeout=window.setTimeout(()=>{
      cleanup()
      if (peer.localDescription?.sdp.includes('a=candidate:')) resolve()
      else reject(new Error('Could not establish a network route. Try again.'))
    },12000)
    peer.addEventListener('icegatheringstatechange',check);check()
  })
  if(!peer.localDescription?.sdp.includes('a=candidate:')) throw new Error('No network route available. Try another network.')
  return peer.localDescription.sdp
}

function callError(error: unknown, mode: CallMode) {
  const devices = mode === 'video' ? 'microphone and camera' : 'microphone'
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') return 'Allow access to your ' + devices + ' in app settings and try again.'
    if (error.name === 'NotFoundError') return 'No ' + devices + ' available on this device.'
    if (error.name === 'NotReadableError') return 'Close other apps using your ' + devices + ' and try again.'
  }
  return error instanceof Error ? error.message : 'Could not connect the call.'
}
export function useCalls(userId:string|undefined) {
  const [call,setCall]=useState<Call|null>(null)
  const [state,setState]=useState('')
  const [error,setError]=useState('')
  const [local,setLocal]=useState<MediaStream|null>(null)
  const [remote,setRemote]=useState<MediaStream|null>(null)
  const [muted,setMuted]=useState(false)
  const [cameraOff,setCameraOff]=useState(false)
  const [working,setWorking]=useState(false)
  const current=useRef<Call|null>(null)
  const peer=useRef<RTCPeerConnection|null>(null)
  const stream=useRef<MediaStream|null>(null)
  const busy=useRef(false)
  const generation=useRef(0)
  const active=useRef(true)
  const pollInProgress=useRef(false)
  const lastSeen=useRef(Date.now())
  const disconnectTimer=useRef<number|undefined>(undefined)
  const connectTimer=useRef<number|undefined>(undefined)
  const available=!!userId&&!!client&&supported()
  function stopRinging(c: Call | null) {
    if (userId && c?.callee === userId) window.GymQuestCalls?.stopRing?.(userId, c.id)
  }
  function assign(c:Call|null){
    const previous = current.current
    if (previous?.state === 'ringing' && (!c || c.id !== previous.id || c.state !== 'ringing')) stopRinging(previous)
    if (c?.callee === userId && c?.state === 'ringing' && userId && !busy.current) {
      const deadline = Date.parse(c.expires)
      if (Number.isFinite(deadline)) window.GymQuestCalls?.ring?.(userId, c.id, c.room, String(deadline))
    }
    current.current=c;setCall(c)
  }
  function clean(){
    generation.current++
    clearTimeout(disconnectTimer.current)
    clearTimeout(connectTimer.current)
    peer.current?.close();peer.current=null
    stream.current?.getTracks().forEach(t=>t.stop());stream.current=null
    setLocal(null);setRemote(null);setMuted(false);setCameraOff(false);setState('')
  }
  async function stop(reason='', notify=true) {
    const id=current.current?.id
    assign(null);clean(); if(reason)setError(reason)
    if(notify&&id) await rpc('end',{call:id}).catch(()=>{})
  }
  function connecting(connection: RTCPeerConnection) {
    if (connection.connectionState === 'connected') return
    setState('Connecting…')
    connectTimer.current = window.setTimeout(() => {
      if (peer.current === connection && connection.connectionState !== 'connected')
        void stop('Could not connect. Try a different network.')
    }, 25000)
  }
  async function prepare(mode:CallMode,token:number,room:string) {
    const {data:ice,error:iceError}=await client!.rpc('gymquest_call_ice',{room_id:room}).abortSignal(AbortSignal.timeout(12000))
    if(iceError)throw new Error('Unable to configure the call connection.')
    if(token!==generation.current||!active.current)throw new Error('Call cancelled.')
    const media=await navigator.mediaDevices.getUserMedia({
      audio:true,
      video:mode==='video' ? {width:{ideal:640}, height:{ideal:480}, frameRate:{ideal:24, max:30}} : false,
    })
    if(!active.current||token!==generation.current){media.getTracks().forEach(t=>t.stop());throw new Error('Call cancelled.')}
    stream.current=media;setLocal(media)
    const connection=new RTCPeerConnection({iceServers:ice as RTCIceServer[]})
    peer.current=connection
    media.getTracks().forEach(track=>connection.addTrack(track,media))
    // Some Android WebViews advertise hardware codecs that fail when the first frame arrives.
    if (mode === 'video' && window.GymQuestCalls) {
      const codecs = RTCRtpSender.getCapabilities?.('video')?.codecs ?? []
      const vp8 = codecs.filter(codec => codec.mimeType.toLowerCase() === 'video/vp8')
      const video = connection.getTransceivers().find(item => item.sender.track?.kind === 'video')
      if (vp8.length && video?.setCodecPreferences) {
        video.setCodecPreferences([...vp8, ...codecs.filter(codec => !vp8.includes(codec))])
      }
    }
    const received=new MediaStream()
    connection.ontrack=e=>{
      if (peer.current !== connection) return
      received.addTrack(e.track)
      setRemote(received)
    }
    connection.onconnectionstatechange=()=>{
      if(peer.current!==connection)return
      if(connection.connectionState==='connected'){
        clearTimeout(connectTimer.current)
        clearTimeout(disconnectTimer.current)
        setState('Connected')
      }
      if(connection.connectionState==='disconnected'){
        setState('Reconnecting…');clearTimeout(disconnectTimer.current)
        disconnectTimer.current=window.setTimeout(()=>{if(peer.current===connection&&connection.connectionState==='disconnected')void stop('Connection lost.')},20000)
      }
      if(connection.connectionState==='failed')void stop('Connection failed. Try another network.')
    }
    return connection
  }
  async function start(room:string,mode:CallMode) {
    if(!available||busy.current||current.current)return
    busy.current=true;setWorking(true);setError('');setState('Preparing call…')
    const token=++generation.current
    try {
      const p=await prepare(mode,token,room)
      const sdp=await localDescription(p,await p.createOffer())
      if(token!==generation.current) return
      const next=await rpc('start',{room,mode,sdp})
      if(token!==generation.current||!active.current){if(next)void rpc('end',{call:next.id}).catch(()=>{});return}
      if(!next)throw new Error('Call unavailable.')
      assign(next);setState('Ringing…');lastSeen.current=Date.now()
    } catch(e){if(token===generation.current){clean();setError(callError(e,mode))}}
    finally{busy.current=false;setWorking(false)}
  }
  async function accept() {
    const c=current.current
    if(!c||c.callee!==userId||busy.current||!c.offer)return
    stopRinging(c)
    busy.current=true;setWorking(true);setError('')
    const token=++generation.current
    try {
      const p=await prepare(c.mode,token,c.room);await p.setRemoteDescription({type:'offer',sdp:c.offer})
      const sdp=await localDescription(p,await p.createAnswer())
      if(token!==generation.current)return
      const next=await rpc('accept',{call:c.id,sdp})
      if(token!==generation.current||!active.current){void rpc('end',{call:c.id}).catch(()=>{});return}
      assign(next)
      connecting(p)
    } catch(e){if(token===generation.current)await stop(callError(e,c.mode))}
    finally{busy.current=false;setWorking(false)}
  }
  async function decline(){
    const id=current.current?.id
    if(!id)return
    assign(null);clean()
    await rpc('decline',{call:id}).catch(()=>{})
  }
  useEffect(()=>{
    active.current=true
    if(!available)return
    let cancelled=false
    const poll=async()=>{
      if(cancelled||busy.current||pollInProgress.current||document.hidden&&!current.current)return
      pollInProgress.current=true
      try {
        const previous=current.current
        const next=await rpc(previous?'get':'list',previous?{call:previous.id}:{})
        if(cancelled||busy.current||current.current!==previous)return
        lastSeen.current=Date.now()
        if(!next||next.state==='ended'||next.state==='declined'){
          if(previous)await stop(next?.state==='declined'?'Call declined.':'Call ended.',false)
          return
        }
        // A reloaded caller or accepted call has no local peer. Do not activate devices silently.
        if(!previous&&(next.caller===userId||next.state==='accepted')) return
        // Another device belonging to this account answered the incoming invitation.
        if(next.state==='accepted'&&!peer.current){assign(null);return}
        assign(next)
        if(next.caller===userId&&next.state==='accepted'&&peer.current?.signalingState==='have-local-offer'&&next.answer){
          const connection = peer.current
          connecting(connection)
          try {
            await connection.setRemoteDescription({type:'answer',sdp:next.answer})
          } catch {
            if (peer.current === connection) await stop('Could not connect to your friend. Try calling again.')
          }
        }
      }catch(e){
        if(current.current&&(e instanceof Error&&e.message==='Call unavailable.'||Date.now()-lastSeen.current>25000))
          await stop('Call ended or connection lost.',false)
      }finally{pollInProgress.current=false}
    }
    void poll()
    const timer=window.setInterval(poll,2000)
    const hide=()=>{if(document.hidden&&current.current?.state==='accepted'&&!busy.current)void stop('Call ended when app left foreground.')}
    document.addEventListener('visibilitychange',hide)
    return ()=>{
      cancelled=true;active.current=false;clearInterval(timer)
      clearTimeout(connectTimer.current)
      document.removeEventListener('visibilitychange',hide)
      generation.current++;clearTimeout(disconnectTimer.current);peer.current?.close();stream.current?.getTracks().forEach(t=>t.stop())
      stopRinging(current.current)
      const id=current.current?.id;if(id)void rpc('end',{call:id}).catch(()=>{})
    }
  // User identity is the lifetime boundary for call media.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[available,userId])
  return {available,call,state,error,local,remote,muted,cameraOff,working,start,accept,decline,stop,
    dismiss:()=>setError(''),
    mute:()=>{stream.current?.getAudioTracks().forEach(t=>{t.enabled=muted});setMuted(!muted)},
    camera:()=>{stream.current?.getVideoTracks().forEach(t=>{t.enabled=cameraOff});setCameraOff(!cameraOff)}}
}
export type Calling=ReturnType<typeof useCalls>
function Media({stream,muted=false,video}:{stream:MediaStream|null;muted?:boolean;video:boolean}){
  const ref=useRef<HTMLVideoElement>(null)
  const [blocked,setBlocked]=useState(false)
  useEffect(()=>{
    const el=ref.current
    if(!el)return
    el.srcObject=stream;setBlocked(false)
    if(stream)void el.play().catch(()=>setBlocked(true))
    return ()=>{el.srcObject=null}
  },[stream])
  return <><video ref={ref} className={video?'callVideo':'callAudio'} autoPlay playsInline muted={muted}
    onClick={() => void ref.current?.play().catch(() => setBlocked(true))} />
    {blocked&&<button className="secondary" onClick={()=>void ref.current?.play().then(()=>setBlocked(false)).catch(()=>{})}>Enable playback</button>}
  </>
}
export function CallOverlay({calls,userId}:{calls:Calling;userId?:string}){
  const c=calls.call
  if(!c&&!calls.working&&!calls.error)return null
  const incoming=c?.callee===userId&&c?.state==='ringing'
  return <section className="callOverlay" role="dialog" aria-label="GymQuest call">
    <div className="callPanel">
      <h2>{c?.name??'GymQuest call'}</h2>
      <p role="status">{incoming?'Incoming '+c?.mode+' call':calls.state||calls.error}</p>
      {calls.error&&calls.state&&<p role="alert">{calls.error}</p>}
      {c?.state==='accepted'&&<>
        <Media stream={calls.remote} video={c.mode==='video'}/>
        {c.mode==='video'&&<Media stream={calls.local} muted video/>}
      </>}
      <div className="callActions">
        {incoming?<>
          <button className="primary" disabled={calls.working} onClick={()=>void calls.accept()}>{c?.mode==='video'?<Video/>:<Phone/>} Accept</button>
          <button className="danger" onClick={()=>void calls.decline()}><PhoneOff/> Decline</button>
        </>:c||calls.working?<>
          {calls.local&&<button className="secondary" onClick={calls.mute}>{calls.muted?<MicOff/>:<Mic/>}{calls.muted?'Unmute':'Mute'}</button>}
          {calls.local&&c?.mode==='video'&&<button className="secondary" onClick={calls.camera}>{calls.cameraOff?<VideoOff/>:<Video/>}{calls.cameraOff?'Camera on':'Camera off'}</button>}
          <button className="danger" onClick={()=>void calls.stop()}><PhoneOff/> End</button>
        </>:<button className="secondary" onClick={calls.dismiss}>Dismiss</button>}
      </div>
    </div>
  </section>
}
