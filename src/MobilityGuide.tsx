import { useEffect, useState } from 'react'
import { Activity, Check, Clock3, Pause, Play, RotateCcw, ChevronRight } from 'lucide-react'
import type { Workout } from './model'
import { duration } from './model'
import type { LibraryExercise } from './routineLibrary'
import { mobilityPlan, mobilitySeconds, secondsLeft, type MobilityStep, type MobilityPhase } from './mobility'
import { ExerciseMedia } from './ExerciseMedia'
import './mobility.css'

function StepTimer({step,onNext,last}:{step:MobilityStep;onNext:()=>void;last:boolean}) {
  const [remaining,setRemaining]=useState(step.seconds)
  const [until,setUntil]=useState<number>()
  const [now,setNow]=useState(Date.now)
  const left=until===undefined?remaining:secondsLeft(until,now)
  useEffect(()=>{
    if(until===undefined)return
    const tick=()=>setNow(Date.now())
    tick()
    const timer=window.setInterval(tick,250)
    document.addEventListener('visibilitychange',tick)
    return ()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',tick)}
  },[until])
  return <div className="mobility-step">
    <h3>{step.name}</h3>
    <p>{step.cue}</p>
    {step.demo&&<ExerciseMedia name={step.demo} title={<b>Movement demo</b>} group="mobility-demo" showInstructions={false}/>}
    <div className="mobility-timer">
      <Clock3 aria-hidden="true"/><output aria-label="Time remaining">{duration(left)}</output>
      <span>{left===0?'Time up':until!==undefined?'Running':'Ready'}</span>
    </div>
    <div className="mobility-meter" aria-hidden="true"><span style={{width:(1-left/step.seconds)*100+'%'}}/></div>
    <div className="mobility-actions">
      <button className="secondary" disabled={left===0} onClick={()=>{
        if(until!==undefined){setRemaining(secondsLeft(until,Date.now()));setUntil(undefined)}
        else {const time=Date.now();setNow(time);setUntil(time+remaining*1000)}
      }}>{until!==undefined&&left>0?<><Pause/> Pause</>:<><Play/> Start timer</>}</button>
      <button className="secondary" onClick={()=>{setUntil(undefined);setRemaining(step.seconds)}}><RotateCcw/> Reset</button>
    </div>
    {left===0&&<p role="status">Time up. Move on when you are ready.</p>}
    <button className="primary" onClick={onNext}>{last?'Finish guide':'Next movement'} <ChevronRight/></button>
    <small>Next skips the remaining time; stop anytime if uncomfortable.</small>
  </div>
}
function GuidedRoutine({steps,phase}:{steps:MobilityStep[];phase:MobilityPhase}) {
  const [index,setIndex]=useState(0)
  if(index===steps.length)return <div className="mobility-step"><h3><Check/> Guide finished</h3>
    <p>{phase==='warmup'?'Ease into your first exercise with light practice sets before increasing load.':'Keep breathing normally and hydrate. You can leave the workout summary whenever you are ready.'}</p>
    <button className="secondary" onClick={()=>setIndex(0)}><RotateCcw/> Repeat guide</button>
  </div>
  return <div className="mobility-routine">
    <p>{phase==='warmup'?'Move gently and stay well below working effort.':'Stretch only while warm, slowly to mild tension, never pain or bouncing.'} Skip any movement that does not feel right.</p>
    <div className="mobility-index"><b>Movement {index+1} of {steps.length}</b><small>{Math.round(mobilitySeconds(steps)/60)} min total</small></div>
    <StepTimer key={steps[index].id} step={steps[index]} last={index===steps.length-1} onNext={()=>setIndex(i=>Math.min(i+1,steps.length))}/>
    {index>0&&<button className="textBtn" onClick={()=>setIndex(i=>i-1)}>Previous movement</button>}
    <details className="mobility-list"><summary>See all movements</summary><ol>{steps.map(s=><li key={s.id}>{s.name} · {duration(s.seconds)}</li>)}</ol></details>
    <small>For an injury or health condition, follow advice from a qualified professional. <a href="https://www.heart.org/en/healthy-living/exercise-and-physical-activity/fitness-basics/warm-up-cool-down" target="_blank" rel="noreferrer noopener">Warm-up and cooldown guidance</a>.</small>
  </div>
}
export function MobilityGuide({workout,phase,custom}:{workout:Workout;phase:MobilityPhase;custom?:LibraryExercise[]}) {
  const [open,setOpen]=useState(false)
  const steps=mobilityPlan(workout,phase,custom)
  const title=phase==='warmup'?'Pre-workout warm-up':'Post-workout cooldown'
  return <section className="mobility-guide" aria-label={title}>
    <button className="mobility-heading" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>
      <Activity aria-hidden="true"/><span><b>{title}</b><small>{Math.round(mobilitySeconds(steps)/60)} min · {phase==='warmup'?'Dynamic mobility':'Gentle stretches'} · Optional</small></span><ChevronRight className={open?'expanded':''}/>
    </button>
    {open&&<GuidedRoutine key={steps.map(s=>s.id).join('|')} steps={steps} phase={phase}/>}
  </section>
}
