import { useCallback, useEffect, useRef, useState } from 'react'
import { Dumbbell, Target, Trophy } from 'lucide-react'
import { client } from './client'

type Mode = 'battle' | 'goal'
type Challenge = {
  room: string; name: string; state: 'available' | 'sent' | 'invited' | 'active' | 'finished';
  mode: Mode | null; target: number | null; end: string | null; mine: number | null; theirs: number | null
}

export function WorkoutChallenges({ userId }: { userId: string }) {
  const [list, setList] = useState<Challenge[]>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [choice, setChoice] = useState<{ room: string; mode: Mode; target: number }>()
  const [leaving, setLeaving] = useState<string>()
  const generation = useRef(0)
  const running = useRef(false)
  const changing = useRef(false)
  const load = useCallback(async () => {
    if (!client || running.current || changing.current || document.hidden) return
    running.current = true
    const id = ++generation.current
    try {
      const {data,error} = await client.rpc('gymquest_workout_challenges').abortSignal(AbortSignal.timeout(10000))
      if(error) throw error
      if(id===generation.current) { setList(data as Challenge[]); setError('') }
    } catch {
      if(id===generation.current) setError('Could not refresh challenges. Try again.')
    } finally { running.current=false }
  }, [])
  useEffect(() => {
    setList(undefined)
    void load()
    const timer=window.setInterval(load,10000)
    window.addEventListener('online',load)
    document.addEventListener('visibilitychange',load)
    return () => {
      generation.current++
      window.clearInterval(timer)
      window.removeEventListener('online',load)
      document.removeEventListener('visibilitychange',load)
    }
  },[userId,load])
  async function act(op: string, room: string, mode: Mode='battle', target=6) {
    if (!client || changing.current) return
    changing.current=true
    setBusy(true)
    setError('')
    const id=++generation.current
    try {
      const {data,error}=await client.rpc('gymquest_workout_challenges',{
        op, room_id:room, challenge_mode:mode, goal:target, time_zone:Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'
      }).abortSignal(AbortSignal.timeout(10000))
      if(error) throw error
      if(id===generation.current) { setList(data as Challenge[]); setChoice(undefined); setLeaving(undefined) }
    } catch (e) {
      if(id===generation.current) setError((e as {code?:string}).code==='P0001'?(e as {message:string}).message:'Could not update the challenge. Try again.')
    } finally { changing.current=false; setBusy(false) }
  }
  const priority={invited:0,active:1,sent:2,finished:3,available:4}
  return <section className="card workoutChallenges">
    <h2><Trophy/> Weekly workout challenges</h2>
    <p>Challenge an accepted friend for seven days. Earn 100 challenge XP for every newly synced workout you complete, or work together toward a shared goal.</p>
    <small>Only challenge scores are shared with your opponent when you both join. No exercise notes, weights or habit activity are shared. Scores use self-logged workouts.</small>
    {error && <p role="alert">{error} <button className="textBtn" onClick={()=>void load()}>Retry</button></p>}
    {!list && !error && <p role="status">Loading challenges…</p>}
    {list?.length===0 && <p>Add an accepted friend to start a challenge.</p>}
    {[...(list??[])].sort((a,b)=>priority[a.state]-priority[b.state]).map(c=>{
      const mine=c.mine??0, theirs=c.theirs??0, target=c.target??6
      const shared=c.mode==='goal', total=mine+theirs
      const ending=c.end?new Date(c.end).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):''
      return <article className="challengeCard" key={c.room}>
        <h3>{c.name}</h3>
        {c.state==='invited' && <><p>{shared?'Shared goal: '+target+' workouts':'Workout XP battle'} · 7 days</p><div className="actions">
          <button className="primary" disabled={busy} onClick={()=>void act('accept',c.room)}>Accept challenge</button>
          <button className="secondary" disabled={busy} onClick={()=>void act('cancel',c.room)}>Decline</button>
        </div></>}
        {c.state==='sent' && <><p>Waiting for acceptance · {shared?target+' shared workouts':'XP battle'}</p>
          <button className="secondary" disabled={busy} onClick={()=>void act('cancel',c.room)}>Cancel invite</button></>}
        {(c.state==='active'||c.state==='finished') && <>
          <p>{shared?<><Target/> Shared goal: {target} workouts</>:<><Dumbbell/> Workout XP battle</>}</p>
          {shared ? <><div className="scores"><span>You <b>{mine}</b></span><span>{c.name} <b>{theirs}</b></span></div>
            <progress aria-label="Combined workouts" max={target} value={Math.min(total,target)}/><p>{total}/{target} workouts together{total>=target?' · Goal reached!':''}</p></> :
            <div className="scores"><span>You <b>{mine*100} XP</b></span><span>{c.name} <b>{theirs*100} XP</b></span></div>}
          <p>{c.state==='finished'?(shared?(total>=target?'Goal achieved!':'Challenge ended'):mine===theirs?'Draw!':mine>theirs?'You won!':c.name+' won!'):'Ends '+ending}</p>
          {c.state==='active'&&(leaving===c.room?<div><p>End the challenge and discard its result for both friends?</p><div className="actions">
            <button className="secondary" onClick={()=>setLeaving(undefined)}>Keep challenge</button><button className="danger" disabled={busy} onClick={()=>void act('leave',c.room)}>End challenge</button>
          </div></div>:<button className="textBtn" onClick={()=>setLeaving(c.room)}>Leave challenge</button>)}
        </>}
        {(c.state==='available'||c.state==='finished')&&(choice?.room===c.room?<div>
          <label>Challenge type<select value={choice.mode} onChange={e=>setChoice({...choice,mode:e.target.value as Mode})}><option value="battle">XP battle</option><option value="goal">Shared workout goal</option></select></label>
          {choice.mode==='goal'&&<label>Combined workout target<select value={choice.target} onChange={e=>setChoice({...choice,target:Number(e.target.value)})}>{[4,6,8].map(n=><option key={n} value={n}>{n} workouts</option>)}</select></label>}
          <div className="actions"><button className="primary" disabled={busy} onClick={()=>void act('invite',c.room,choice.mode,choice.target)}>Send invite</button><button className="secondary" onClick={()=>setChoice(undefined)}>Cancel</button></div>
        </div>:<button className="secondary" onClick={()=>setChoice({room:c.room,mode:'battle',target:6})}>{c.state==='finished'?'Rematch':'Challenge friend'}</button>)}
      </article>
    })}
  </section>
}
