import { useState } from 'react'
import { ArrowRight, Check, Dumbbell, Target, CalendarDays } from 'lucide-react'
import { dayNames, type Data } from './model'
import { buildTrainingPlan, trainerGoals, trainerLevels, trainerEquipment, type TrainerOptions } from './trainer'
import { saveRoutines } from './programs'
import { normalizePreferences, type Preferences } from './preferences'
import './onboarding.css'

export function Onboarding({data,update}:{data:Data;update:(change:Partial<Data>)=>void}) {
  const [stage,setStage]=useState(0)
  const [options,setOptions]=useState<TrainerOptions>({goal:'Build muscle',experience:'Beginner',equipment:'Full gym',days:Math.min(7,Math.max(1,data.goal||3))})
  const [preferences,setPreferences]=useState<Preferences>(()=>normalizePreferences(data.preferences))
  if(data.onboardingSeen||data.logs.length||data.active) return null
  const plan=stage===2?buildTrainingPlan(options):undefined
  const updateOptions=(change:Partial<TrainerOptions>)=>setOptions(old=>({...old,...change}))
  const skip=()=>update({onboardingSeen:true})
  const finish=(apply:boolean)=>{
    if(!plan)return
    update({onboardingSeen:true,preferences,workouts:saveRoutines(data.workouts,plan.workouts),...(apply?{plan:plan.week,goal:options.days}:{})})
  }
  return <section className="card onboardingCard" aria-label="Set up your training">
    <div className="onboardingHeader"><Dumbbell/><span>GET STARTED · {stage+1}/3</span><button type="button" className="textBtn" onClick={skip}>Skip setup</button></div>
    <div className="onboardingSteps" aria-label={'Step '+(stage+1)+' of 3'}>{[0,1,2].map(i=><span key={i} data-done={i<=stage}/>)}</div>
    {stage===0?<><h2>Make GymQuest yours</h2><p>Tell us what you want from your training. Your existing history and routines stay untouched.</p>
      <label><Target/> Goal<select value={options.goal} onChange={e=>updateOptions({goal:e.target.value as TrainerOptions['goal']})}>{trainerGoals.map(g=><option key={g}>{g}</option>)}</select></label>
      <label>Experience<select value={options.experience} onChange={e=>updateOptions({experience:e.target.value as TrainerOptions['experience']})}>{trainerLevels.map(g=><option key={g}>{g}</option>)}</select></label>
      <button className="primary" onClick={()=>setStage(1)}>Continue <ArrowRight/></button></>:
    stage===1?<><h2>Build around your schedule</h2>
      <label>Available equipment<select value={options.equipment} onChange={e=>updateOptions({equipment:e.target.value as TrainerOptions['equipment']})}>{trainerEquipment.map(g=><option key={g}>{g}</option>)}</select></label>
      <label><CalendarDays/> Days per week<select value={options.days} onChange={e=>updateOptions({days:Number(e.target.value)})}>{[1,2,3,4,5,6,7].map(n=><option key={n} value={n}>{n} days</option>)}</select></label>
      <label>Weight units<select value={preferences.weightUnit} onChange={e=>setPreferences({...preferences,weightUnit:e.target.value as Preferences['weightUnit']})}><option value="kg">Kilograms</option><option value="lb">Pounds</option></select></label>
      <div className="actions"><button className="secondary" onClick={()=>setStage(0)}>Back</button><button className="primary" onClick={()=>setStage(2)}>Preview plan</button></div></>:
    plan&&<><h2><Check/> Your plan is ready</h2><p>{plan.guidance}</p>
      <ol className="onboardingWeek">{plan.week.map((id,i)=><li key={i}><span>{dayNames[i]}</span><strong>{plan.workouts.find(w=>w.id===id)?.name.replace(/^Trainer /,'')??'Rest'}</strong></li>)}</ol>
      <p>Apply the plan to replace your repeating schedule, or save the routines without changing your current schedule.</p>
      <div className="actions"><button className="secondary" onClick={()=>setStage(1)}>Back</button><button className="secondary" onClick={()=>finish(false)}>Save routines only</button><button className="primary" onClick={()=>finish(true)}>Use weekly plan</button></div></>}
  </section>
}
