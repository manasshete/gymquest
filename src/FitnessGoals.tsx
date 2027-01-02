import {useState,type FormEvent} from 'react'
import {Target,ChevronRight,Scale,Plus,Pencil,CalendarDays,Utensils} from 'lucide-react'
import {type Data,dayNames,uid,shift,showDate,weekOf} from './model'
import {activityLevels,calorieSexes,fitnessGoals,mealTypes,validateFitness,validateFood,bmi,bmiCategory,currentWeight,energyEstimate, nutritionTotals,targetPlan,type FitnessProfile,type FoodEntry} from './fitnessGoals'
import {trainerLevels,trainerEquipment} from './trainer'
import {saveRoutines} from './programs'
import {usePreferences} from './PreferencesPanel'
import {displayToKg,kgToDisplay,formatWeight,roundedDisplay} from './preferences'
import './fitness-goals.css'
import { PageHeading, MenuGroup, MenuLink } from './FocusNavigation'

export const fitnessRoute='#progress/goals'
type Props={data:Data;today:string;update:(change:Partial<Data>)=>void}
const fmt=(n:number)=>new Intl.NumberFormat(undefined,{maximumFractionDigits:1}).format(n)
const label=(value:string)=>value==='Female equation'?'Female':value==='Male equation'?'Male':'Prefer not to say'
const validProfile=(data:Data)=>validateFitness(data.fitness)
function CardMeter({label,value,target,unit}:{label:string;value:number;target?:number;unit:string}) {
  return <div className="gqGoalMeter"><div><span>{label}</span><b>{fmt(value)}{target!==undefined?' / '+fmt(target):''} {unit}</b></div>
    {target!==undefined&&target>0&&<progress value={Math.min(value,target)} max={target} aria-label={label}/>}</div>
}
export function FitnessLink({data,today}:{data:Data;today:string}) {
  const profile=validProfile(data), totals=nutritionTotals(data.foods??[],today)
  const estimate=profile&&energyEstimate(profile,currentWeight(data,profile,today).kg)
  return <a className="practiceEntry fitnessEntry" href={fitnessRoute}><Target/><div>
    <b>Fitness goals & nutrition</b><small>{profile?profile.goal+(totals.count?' · '+fmt(totals.kcal)+(estimate?' / '+fmt(estimate.suggested):'')+' kcal logged':estimate?' · '+fmt(estimate.suggested)+' kcal estimate':' · View targets'):'Set your goal, BMI and daily targets'}</small>
  </div><ChevronRight/></a>
}
function ProfileForm({data,today,update,close}:Props & {close:()=>void}) {
  const existing=validProfile(data)
  const {weightUnit}=usePreferences()
  const current=existing&&currentWeight(data,existing,today)
  const fields=existing??{goal:'Build muscle',experience:'Beginner',equipment:'Full gym',days:Math.min(7,Math.max(1,data.goal||3)),sex:'Not specified',activity:'Lightly active',estimateCalories:false}
  const [draft,setDraft]=useState({age:existing?String(existing.age):'',height:existing?String(existing.heightCm):'',weight:current?String(roundedDisplay(kgToDisplay(current.kg,weightUnit),1)):'',target:existing?.targetKg?String(roundedDisplay(kgToDisplay(existing.targetKg,weightUnit),1)):'',protein:existing?.proteinGoal?String(existing.proteinGoal):'',goal:fields.goal,experience:fields.experience,equipment:fields.equipment,days:fields.days,sex:fields.sex,activity:fields.activity,estimate:fields.estimateCalories})
  const [error,setError]=useState('')
  function set<K extends keyof typeof draft>(key:K,value:typeof draft[K]){setDraft(old=>({...old,[key]:value}));setError('')}
  function submit(e:FormEvent){
    e.preventDefault()
    const kg=displayToKg(Number(draft.weight),weightUnit), raw={age:Number(draft.age),heightCm:Number(draft.height),startingKg:existing?.startingKg??kg,startingDay:existing?.startingDay??today,
      sex:draft.sex,activity:draft.activity,goal:draft.goal,experience:draft.experience,equipment:draft.equipment,days:draft.days,
      estimateCalories:draft.estimate&&draft.sex!=='Not specified'&&Number(draft.age)>=20&&Number(draft.age)<=78,
      ...(Number(draft.age)>=20&&draft.target.trim()?{targetKg:displayToKg(Number(draft.target),weightUnit)}:{}),...(Number(draft.age)>=20&&draft.protein.trim()?{proteinGoal:Number(draft.protein)}:{})}
    const profile=validateFitness(raw)
    if(!profile||kg<25||kg>350||!Number.isFinite(kg)){setError('Check your measurements and targets. Adult goal weight must not fall below the standard BMI range.');return}
    if(profile.targetKg!==undefined&&profile.targetKg!==existing?.targetKg&&((profile.goal==='Lose fat'&&profile.targetKg>kg)||(profile.goal==='Build muscle'&&profile.targetKg<kg))){setError('Choose a goal weight that matches your goal, or leave it blank.');return}
    const measurements=data.measurements??[], previous=measurements.find(m=>m.day===today)
    // Saving height, goals or preferences must not manufacture a weigh-in.
    const recordWeight=!current||Math.abs(current.kg-kg)>0.08
    update({fitness:profile,...(recordWeight?{measurements:[{...previous,day:today,weightKg:kg},...measurements.filter(m=>m.day!==today)]}:{})})
    close()
  }
  return <form className="card gqGoalCard" onSubmit={submit}>
    <h2><Scale/> Your fitness profile</h2><p>Optional, private measurements. BMI uses only height and weight; age helps interpret it, and sex and activity help estimate energy needs.</p>
    <div className="gqGoalGrid">
      <label>Age (years)<input type="number" required min="13" max="120" step="1" value={draft.age} onChange={e=>set('age',e.target.value)}/></label>
      <label>Height (cm)<input type="number" required min="100" max="250" step="0.1" value={draft.height} onChange={e=>set('height',e.target.value)}/></label>
      <label>Current weight ({weightUnit})<input type="number" required min="1" step="0.1" value={draft.weight} onChange={e=>set('weight',e.target.value)}/></label>
      <label>Sex for energy estimate<select value={draft.sex} onChange={e=>set('sex',e.target.value as FitnessProfile['sex'])}>{calorieSexes.map(s=><option key={s} value={s}>{label(s)}</option>)}</select></label>
      <label>Daily activity<select value={draft.activity} onChange={e=>set('activity',e.target.value as FitnessProfile['activity'])}>{activityLevels.map(s=><option key={s}>{s}</option>)}</select></label>
      <label>Primary goal<select value={draft.goal} onChange={e=>set('goal',e.target.value as FitnessProfile['goal'])}>{fitnessGoals.map(s=><option key={s}>{s}</option>)}</select></label>
      <label>Experience<select value={draft.experience} onChange={e=>set('experience',e.target.value as FitnessProfile['experience'])}>{trainerLevels.map(s=><option key={s}>{s}</option>)}</select></label>
      <label>Equipment<select value={draft.equipment} onChange={e=>set('equipment',e.target.value as FitnessProfile['equipment'])}>{trainerEquipment.map(s=><option key={s}>{s}</option>)}</select></label>
      <label>Training days / week<select value={draft.days} onChange={e=>set('days',Number(e.target.value))}>{dayNames.map((_,i)=><option key={i} value={i+1}>{i+1}</option>)}</select></label>
      <label>Target weight ({weightUnit}, optional)<input type="number" min="1" step="0.1" value={draft.target} disabled={Number(draft.age)<20} onChange={e=>set('target',e.target.value)}/></label>
      <label>Protein target (g, optional)<input type="number" min="1" max="350" step="1" disabled={Number(draft.age)<20} value={draft.protein} onChange={e=>set('protein',e.target.value)}/></label>
    </div>
    <label className="gqGoalCheck"><input type="checkbox" checked={draft.estimate} disabled={Number(draft.age)<20||Number(draft.age)>78||draft.sex==='Not specified'} onChange={e=>set('estimate',e.target.checked)}/> Show estimated calorie targets (optional)</label>
    <p className="gqGoalHelp">Only enable estimates if appropriate for you. Avoid automated energy targets during pregnancy, breastfeeding, eating-disorder recovery or when following a clinician's guidance. There is no required calorie goal.</p>
    {error&&<p role="alert">{error}</p>}
    <div className="actions"><button type="button" className="secondary" onClick={close}>Cancel</button><button className="primary" type="submit">Save fitness profile</button></div>
  </form>
}
function PlanCard({data,today,update,profile}:Props&{profile:FitnessProfile}){
  const [expanded,setExpanded]=useState(false),[confirm,setConfirm]=useState(false),[notice,setNotice]=useState('')
  const plan=targetPlan(profile),completed=new Set(data.logs.filter(l=>weekOf(today).includes(l.day)).map(l=>l.day)).size
  const applied=plan.week.every((id,i)=>data.plan[i]===id)&&data.goal===profile.days
  return <section className="card gqGoalCard"><h2><CalendarDays/> Training target</h2>
    <CardMeter label="Training days this week" value={completed} target={profile.days} unit="days"/>
    <p>{profile.goal} · {profile.experience} · {profile.equipment}</p>
    <p className="gqGoalHelp">Your routine is based on your goal, experience, equipment and available time, not your BMI alone.</p>
    <button className="secondary" type="button" onClick={()=>{setExpanded(!expanded);setConfirm(false)}}>{expanded?'Hide recommended plan':'Preview recommended plan'}</button>
    {expanded&&<><p>{plan.guidance} Start gradually, use controlled form, and rest or seek guidance if you have pain or medical restrictions.</p>
      <ol className="gqGoalWeek">{plan.week.map((id,i)=><li key={i}><span>{dayNames[i]}</span><b>{plan.workouts.find(w=>w.id===id)?.name.replace(/^Trainer /,'')??'Rest'}</b></li>)}</ol>
      <div className="actions"><button className="secondary" type="button" onClick={()=>{update({workouts:saveRoutines(data.workouts,plan.workouts)});setNotice('Recommended routines saved.')}}>Save routines only</button><button type="button" className="primary" disabled={applied||!!data.active} onClick={()=>setConfirm(true)}>{applied?'Plan active':'Use recommended plan'}</button></div>
      {data.active&&<p>Finish your active workout before replacing your weekly plan.</p>}
      {confirm&&!data.active&&<><p>Replace your repeating schedule? Your saved routines, completed workouts and date-specific swaps will stay intact.</p><div className="actions"><button type="button" className="secondary" onClick={()=>setConfirm(false)}>Cancel</button><button type="button" className="primary" onClick={()=>{update({workouts:saveRoutines(data.workouts,plan.workouts),plan:plan.week,goal:profile.days});setConfirm(false);setNotice('Weekly plan applied.')}}>Apply weekly plan</button></div></>}
      {notice&&<p role="status">{notice}</p>}</>}
  </section>
}
function FoodDiary({data,today,update,profile}:Props&{profile?:FitnessProfile}){
  const [day,setDay]=useState(today),[editing,setEditing]=useState<string|null>(null),[draft,setDraft]=useState({meal:'Breakfast',name:'',kcal:'',protein:''}),[error,setError]=useState(''),[remove,setRemove]=useState<string|null>(null)
  const foods=(data.foods??[]).map(validateFood).filter((e):e is FoodEntry=>!!e), list=foods.filter(f=>f.day===day), totals=nutritionTotals(foods,day)
  const estimate=profile&&energyEstimate(profile,currentWeight(data,profile,today).kg)
  const target=day===today?estimate?.suggested:undefined
  const reset=()=>{setEditing(null);setDraft({meal:'Breakfast',name:'',kcal:'',protein:''});setError('')}
  function submit(e:FormEvent){
    e.preventDefault()
    const food=validateFood({id:editing||uid(),day,meal:draft.meal,name:draft.name,kcal:Number(draft.kcal),...(draft.protein.trim()?{protein:Number(draft.protein)}:{})})
    if(!food||!draft.kcal.trim()||day>today){setError('Enter a valid food name, calories and optional protein.');return}
    update({foods:[...foods.filter(f=>f.id!==food.id),food]});reset()
  }
  const week=Array.from({length:7},(_,i)=>shift(day,i-6))
  if(profile&&profile.age<20&&!foods.length)return <section className="card gqGoalCard"><h2>Nutrition</h2><p>Calorie and weight-target tracking is intended for adults age 20 and older in this app. Focus on regular meals and training you enjoy.</p></section>
  return <section className="card gqGoalCard"><h2><Utensils/> Food diary</h2><p>Optional manual logging. Use nutrition labels or your own estimates; blank days are not zero intake.</p>
    <div className="gqGoalDate"><button type="button" className="secondary" onClick={()=>{setDay(shift(day,-1));reset();setRemove(null)}} aria-label="Previous food diary day">‹</button>
      <label>Diary date<input type="date" max={today} value={day} onChange={e=>{if(e.target.value&&e.target.value<=today){setDay(e.target.value);reset();setRemove(null)}}}/></label>
      <button type="button" className="secondary" disabled={day>=today} onClick={()=>{setDay(shift(day,1));reset();setRemove(null)}} aria-label="Next food diary day">›</button></div>
    {totals.count?<><CardMeter value={totals.kcal} target={target} label="Calories logged" unit="kcal"/>
      {target!==undefined&&<p className="gqGoalHelp">Estimated today: {fmt(target)} kcal. {totals.kcal<target?fmt(target-totals.kcal)+' below estimate':totals.kcal>target?fmt(totals.kcal-target)+' above estimate':'Matches estimate'}. No compensation or extra exercise required.</p>}
      {!!totals.proteinCount&&<CardMeter value={totals.protein} target={day===today?profile?.proteinGoal:undefined} label={totals.proteinCount<totals.count?'Protein logged (partial)':'Protein logged'} unit="g"/>}</>:<p>No food entries for this day.</p>}
    {!totals.count&&target!==undefined&&<p>Today's estimated target: {fmt(target)} kcal.</p>}
    {profile&&profile.age>=20?<form className="gqFoodForm" onSubmit={submit}><div className="gqGoalGrid">
      <label>Meal<select value={draft.meal} onChange={e=>setDraft({...draft,meal:e.target.value})}>{mealTypes.map(m=><option key={m}>{m}</option>)}</select></label>
      <label>Food or meal name<input required maxLength={120} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})} placeholder="e.g. Lunch"/></label>
      <label>Calories (kcal)<input required type="number" min="0" max="10000" step="1" value={draft.kcal} onChange={e=>setDraft({...draft,kcal:e.target.value})}/></label>
      <label>Protein (g, optional)<input type="number" min="0" max="350" step="0.1" value={draft.protein} onChange={e=>setDraft({...draft,protein:e.target.value})}/></label>
    </div>{error&&<p role="alert">{error}</p>}
    <div className="actions">{editing&&<button type="button" className="secondary" onClick={reset}>Cancel edit</button>}<button className="primary"><Plus/>{editing?'Save food entry':'Add food entry'}</button></div></form>:<p>Set up an adult fitness profile to log food. You can still remove previous entries.</p>}
    {list.map(f=><div className="gqFoodRow" key={f.id}><div><b>{f.name}</b><small>{f.meal} · {fmt(f.kcal)} kcal{f.protein!==undefined?' · '+fmt(f.protein)+' g protein':''}</small></div>{profile&&profile.age>=20&&<button type="button" className="textBtn" onClick={()=>{setEditing(f.id);setDraft({meal:f.meal,name:f.name,kcal:String(f.kcal),protein:f.protein===undefined?'':String(f.protein)});setError('')}} aria-label={'Edit '+f.name}>Edit</button>}<button type="button" className="textBtn" onClick={()=>setRemove(f.id)} aria-label={'Remove '+f.name}>Remove</button>
      {remove===f.id&&<div className="gqFoodConfirm"><p>Remove this food entry?</p><button type="button" className="secondary" onClick={()=>setRemove(null)}>Cancel</button><button type="button" className="secondary" onClick={()=>{update({foods:foods.filter(i=>i.id!==f.id)});setRemove(null);if(editing===f.id)reset()}}>Confirm remove</button></div>}</div>)}
    <details><summary>7-day food log</summary><ul className="gqGoalWeek">{week.map(d=>{const t=nutritionTotals(foods,d);return <li key={d}><span>{showDate(d)}</span><b>{t.count?fmt(t.kcal)+' kcal':'Not logged'}</b></li>})}</ul></details>
  </section>
}
export function FitnessGoals(props:Props & {section?:string}){
  const {data,today,update}=props, profile=validProfile(data), [editing,setEditing]=useState(false), [deleteConfirm,setDeleteConfirm]=useState(false)
  const {weightUnit}=usePreferences(), current=profile&&currentWeight(data,profile,today)
  const value=profile&&current&&profile.age>=20?bmi(current.kg,profile.heightCm):undefined
  const estimate=profile&&current&&energyEstimate(profile,current.kg)
  const back={to:'#progress',label:'Progress'}
  if(props.section==='nutrition')return <div className="gqGoalsScreen"><PageHeading title="Nutrition" back={back}/><FoodDiary {...props} profile={profile}/><MenuGroup><MenuLink to="#progress/goals" icon={Target} title="Fitness goals" detail="Set calorie and protein targets"/></MenuGroup></div>
  if(props.section==='target-plan')return <div className="gqGoalsScreen"><PageHeading title="Training target" back={back}/>{profile&&profile.age>=20?<PlanCard {...props} key={JSON.stringify(profile)} profile={profile}/>:<section className="card gqGoalCard"><p>Set up an eligible adult fitness profile to get a goal-based plan.</p><a className="primary" href="#progress/goals">Fitness profile</a></section>}</div>
  return <div className="gqGoalsScreen">
    <PageHeading title="Fitness goals" back={back}/>
    {editing?<ProfileForm {...props} close={()=>setEditing(false)}/>:!profile?<section className="card gqGoalCard"><h2>Set your personal targets</h2><p>Choose your training goal and optionally enable BMI and energy estimates.</p><button className="primary" onClick={()=>setEditing(true)}>Set up fitness profile</button></section>:<section className="card gqGoalCard">
      <div className="gqGoalTitle"><h2><Target/> Your targets</h2><button className="textBtn" onClick={()=>setEditing(true)}><Pencil/> Edit</button></div>
      <div className="gqGoalMetrics">
        <div><span>Latest weight</span><strong>{formatWeight(current!.kg,weightUnit,1)}</strong><small>{showDate(current!.day)}</small></div>
        {value!==undefined&&<div><span>BMI (screening)</span><strong>{fmt(value)}</strong><small>{bmiCategory(value)}</small></div>}
        {profile.targetKg!==undefined&&<div><span>Goal weight</span><strong>{formatWeight(profile.targetKg,weightUnit,1)}</strong><small>{formatWeight(Math.abs(profile.targetKg-current!.kg),weightUnit,1)} difference</small></div>}
        {estimate&&<div><span>Estimated daily energy</span><strong>{fmt(estimate.suggested)} kcal</strong><small>Maintenance estimate: {fmt(estimate.maintenance)} kcal</small></div>}
      </div>
      <p className="gqGoalHelp">{value===undefined?'Adult BMI categories are only shown for ages 20+.':'BMI is a screening measure, not a diagnosis or a measure of muscle or body fat.'} {estimate?'Energy targets use the Mifflin–St Jeor estimate and an activity factor; actual needs vary.':'No automatic calorie target is set.'} <a href="https://www.cdc.gov/bmi/about/index.html" target="_blank" rel="noreferrer">About BMI</a> · <a href="https://pubmed.ncbi.nlm.nih.gov/2305711/" target="_blank" rel="noreferrer">Energy formula</a></p>
      <a href="#progress/measurements">Log weight and view trends in Progress</a>
      {deleteConfirm?<><p>Remove your fitness profile? Food entries, body measurements and workouts will remain.</p><div className="actions"><button className="secondary" onClick={()=>setDeleteConfirm(false)}>Cancel</button><button className="secondary" onClick={()=>{update({fitness:undefined});setDeleteConfirm(false);setEditing(false)}}>Remove profile</button></div></>:<button className="textBtn" onClick={()=>setDeleteConfirm(true)}>Clear fitness profile</button>}
    </section>}
    {!editing&&<MenuGroup><MenuLink to="#progress/target-plan" icon={CalendarDays} title="Training target"/><MenuLink to="#progress/nutrition" icon={Utensils} title="Food diary"/></MenuGroup>}
    <p className="gqGoalHelp">Your profile, food entries and body measurements are private to your account; never included in the friends feed. Guest data stays on this device.</p>
  </div>
}
