import { useState } from 'react'
import { ArrowLeft, ChevronRight, Dumbbell, Eye, Trophy } from 'lucide-react'
import { Avatar } from './Icons'
import type { Social } from './useSocial'
import type { FriendProfile } from './useFriendActivity'
import './friend-activity.css'

export function FriendActivityPanel({social}: {social: Social}) {
  const { activity, photos, userId } = social
  const [selected, select] = useState<string>()
  const people = activity.directory?.people ?? []
  const person = people.find((p) => p.id === selected)
  const ranked = people.filter((p) => p.sharing && p.xp !== null)
    .sort((a,b) => (b.xp ?? 0)-(a.xp ?? 0) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
  const profilePhoto = (p: FriendProfile) => <Avatar name={p.name} index={photos[p.id]?.avatar ?? 0} photo={photos[p.id]?.photo ?? undefined}/>
  if (person) return <section className="card activityProfile">
    <button className="textBtn" onClick={() => select(undefined)}><ArrowLeft/> Leaderboard &amp; friends</button>
    <div className="profileSummary">{profilePhoto(person)}<div><h2>{person.name}{person.id===userId?' (you)':''}</h2>
      <p>{person.live ? 'Training now' : person.sharing ? 'GymQuest athlete' : 'Workout activity private'}</p></div></div>
    {person.xp !== null && <div className="activityStats">
      <div><strong>{person.xp.toLocaleString()}</strong><small>Total XP</small></div>
      <div><strong>{person.workouts ?? 0}</strong><small>Workouts</small></div>
      <div><strong>{Math.floor(person.xp/500)+1}</strong><small>Level</small></div>
    </div>}
    {person.live && <div className="activityLive"><b><Dumbbell/> Training now: {person.live.name}</b><p>{person.live.exercises.join(' · ')}</p></div>}
    {person.recent !== null ? <><h3>Recent workouts</h3>
      {person.recent.length===0 ? <p>No synced workouts yet.</p> : person.recent.map((log,index)=>
      <article className="activityLog" key={log.day+'-'+index}><b>{log.name}</b><small>{log.day} · {log.sets} sets completed</small><p>{log.exercises.join(' · ')}</p></article>)}</>
      : <p>This friend hasn't enabled workout activity sharing.</p>}
  </section>
  return <section className="card activityProfile">
    <h2><Trophy/> Friends XP leaderboard</h2>
    <p>Ranked by synced total XP. Only friends who choose to share appear in the rankings.</p>
    <div className="activityPrivacy"><Eye/><div><b>Share my workout activity</b><small>Accepted friends can see your XP, current workout and recent exercise names. Your notes, weights and habit details stay private.</small></div>
      <button className="secondary" disabled={activity.busy || !activity.directory} onClick={() => void activity.setSharing(!activity.directory?.sharing)} aria-pressed={!!activity.directory?.sharing}>{activity.directory?.sharing?'On':'Off'}</button>
    </div>
    {activity.error && <p role="alert">{activity.error} <button className="textBtn" onClick={() => void activity.refresh()}>Retry</button></p>}
    {!activity.directory ? !activity.error && <p role="status">Loading leaderboard…</p> : <>
      {ranked.length===0 && <p>No athletes sharing XP yet. Enable sharing to join!</p>}
      {ranked.map((p,i)=><button key={p.id} className="row activityRank" onClick={()=>select(p.id)}>
        <span className={'rankNumber rank'+(i+1)}>{i+1}</span>{profilePhoto(p)}
        <div><b>{p.name}{p.id===userId?' (you)':''}</b><small>{p.live?'Training now · '+p.live.name:'Level '+(Math.floor((p.xp??0)/500)+1)}</small></div>
        <strong>{p.xp?.toLocaleString()} XP</strong><ChevronRight/>
      </button>)}
      <h3>Friend profiles</h3>
      {people.filter(p=>p.id!==userId).length===0 && <p>Add a friend to see their profile.</p>}
      {people.filter(p=>p.id!==userId).map(p=><button className="row activityRank" key={p.id} onClick={()=>select(p.id)}>
        {profilePhoto(p)}<div><b>{p.name}</b><small>{p.live?'Training now':p.sharing?'View workout profile':'Activity private'}</small></div><ChevronRight/>
      </button>)}
    </>}
  </section>
}
