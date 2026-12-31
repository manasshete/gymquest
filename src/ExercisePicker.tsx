import { useState, type ReactNode } from 'react'
import type { Exercise, Log } from './model'
import {
  catalogWithCustom, equipmentGroups, exerciseHistory, exerciseKey, filterExercises, libraryMove,
  makeCustomExercise, muscleGroups, type LibraryExercise,
} from './routineLibrary'
import { exerciseGuide } from './exerciseGuides'
import { MuscleMap } from './MuscleMap'
import './routine-library.css'
import { usePreferences } from './PreferencesPanel'
import { formatWeight,formatDistance } from './preferences'

export function ExerciseHistory({ logs, name }: { logs: Log[]; name: string }) {
  const {weightUnit,distanceUnit}=usePreferences()
  const history = exerciseHistory(logs,name)
  return <section className="exerciseHistory" aria-label={name+' history'}>
    <h4>Exercise history</h4>
    {!history.length && <p>No completed sets recorded yet.</p>}
    {history.slice(0,10).map(item=><div className="exerciseHistoryRow" key={item.id}>
      <strong>{item.day} · {item.workout}</strong>
      <small>{item.completed} completed {item.completed===1?'set':'sets'}</small>
      <ul>{item.records.map((record,index)=><li key={index}>
        Set {index+1}: {[
          record.kg!=null?formatWeight(record.kg,weightUnit):'', record.reps!=null?record.reps+' reps':'',
          record.seconds!=null?record.seconds+' sec':record.targetSeconds!=null?'Target '+record.targetSeconds+' sec':'',
          record.distanceKm!=null?formatDistance(record.distanceKm,distanceUnit):'', record.rpe!=null?'RPE '+record.rpe:'',
          record.type&&record.type!=='normal'?record.type:'',
        ].filter(Boolean).join(' · ')||'Completed (values not logged)'}
      </li>)}</ul>
    </div>)}
    {history.length>10&&<small>Showing 10 most recent workouts.</small>}
  </section>
}

function LibraryGuide({name,description}:{name:string;description:string}) {
  const known=exerciseGuide(name)
  const title=<div><b>{name}</b><small>{description}</small></div>
  return known?<details className="exerciseGuide" name="library-guides">
    <summary>{title}<span>How to</span></summary>
    <div className="exerciseImages" role="img" aria-label={name+' starting position on the left and finishing position on the right'}
      style={{backgroundPosition:(known.index%4)*(100/3)+'% '+Math.floor(known.index/4)*12.5+'%'}}/>
    <div className="exerciseLabels" aria-hidden="true"><span>Start</span><span>Finish</span></div>
    <p>{known.instructions}</p>
  </details>:title
}

export function ExercisePicker({ add, close, room=0, guide, logs = [], customExercises = [], saveCustom, browseOnly=false }: {
  add?: (moves: Exercise[]) => void
  close: () => void
  room?: number
  guide?: (name: string, description: string) => ReactNode
  browseOnly?: boolean
  logs?: Log[]
  customExercises?: LibraryExercise[]
  saveCustom?: (exercises: LibraryExercise[]) => void
}) {
  const [query,setQuery] = useState('')
  const [equipment,setEquipment] = useState('')
  const [muscle,setMuscle] = useState('')
  const [selected,setSelected] = useState<Exercise[]>([])
  const [custom,setCustom] = useState(false)
  const [name,setName] = useState('')
  const [customMuscle,setCustomMuscle] = useState<LibraryExercise['muscle']>('Other')
  const [customEquipment,setCustomEquipment] = useState<LibraryExercise['equipment']>('Other')
  const [instructions,setInstructions] = useState('')
  const [timed,setTimed] = useState(false)
  const [error,setError] = useState('')
  const [temporary,setTemporary] = useState<LibraryExercise[]>([])
  const [expanded,setExpanded] = useState<string>()
  const catalog = catalogWithCustom([...customExercises,...temporary])
  const matches = filterExercises(catalog,query,equipment,muscle)
  function create() {
    try {
      if(!browseOnly&&selected.length>=room)throw Error('No more exercises can be added.')
      const exercise=makeCustomExercise(catalog,name,customMuscle,customEquipment,instructions,timed)
      if(saveCustom)saveCustom([...customExercises,exercise])
      else setTemporary([...temporary,exercise])
      if(!browseOnly)setSelected([...selected,libraryMove(exercise)])
      setName('');setInstructions('');setError('');setCustom(false)
    } catch (e) {setError(e instanceof Error?e.message:'Could not create exercise.')}
  }
  return (
    <section className="exercisePicker" aria-label="Exercise library">
      <div className="sectionHead"><h3>{browseOnly?'Exercise library':'Add exercises'}</h3>
        <button type="button" className="textBtn" onClick={close}>Close</button>
      </div>
      <label>Search exercises
        <input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Exercise, muscle or equipment" />
      </label>
      <div className="routineFilter">
        <label>Equipment<select aria-label="Filter by equipment" value={equipment} onChange={event=>setEquipment(event.target.value)}>
          <option value="">All equipment</option>{equipmentGroups.map(item=><option key={item}>{item}</option>)}
        </select></label>
        <label>Muscle group<select aria-label="Filter by muscle group" value={muscle} onChange={event=>setMuscle(event.target.value)}>
          <option value="">All muscles</option>{muscleGroups.map(item=><option key={item}>{item}</option>)}
        </select></label>
      </div>
      <small role="status">{matches.length} matching exercise{matches.length===1?'':'s'}{!browseOnly&&' · '+selected.length+' selected'}</small>
      <div className={"exerciseResults"+(browseOnly?" browseLibrary":"")}>
        {!matches.length&&<p>No matching exercises.</p>}
        {matches.map(item=>{
          const key=exerciseKey(item.name), checked=selected.some(e=>exerciseKey(e.name)===key)
          return <div className="exerciseResult" key={key}>
            {!browseOnly&&<button type="button" className="secondary" aria-pressed={checked}
              aria-label={(checked?'Remove ':'Select ')+item.name}
              disabled={!checked&&selected.length>=room}
              onClick={()=>setSelected(checked?selected.filter(e=>exerciseKey(e.name)!==key):[...selected,libraryMove(item)])}>
              {checked?'Remove':'Select'}
            </button>}
            <div className="exerciseLibraryDetails">
              {guide?guide(item.name,item.muscle+' · '+item.equipment+(item.custom?' · Custom':'')):<LibraryGuide name={item.name} description={item.muscle+' · '+item.equipment+(item.custom?' · Custom':'')}/>}
              <button type="button" className="textBtn exerciseDetailsToggle" aria-expanded={expanded===key}
                onClick={()=>setExpanded(expanded===key?undefined:key)}>{expanded===key?'Hide details':'Details & history'}</button>
              {expanded===key&&<div className="exerciseDetails">
                <MuscleMap primary={[item.muscle]} secondary={item.secondary}/>
                {(item.instructions||exerciseGuide(item.name)?.instructions)&&<p>{item.instructions||exerciseGuide(item.name)?.instructions}</p>}
                {!item.instructions&&!exerciseGuide(item.name)&&<p>No demonstration or instructions available for this exercise.</p>}
                <ExerciseHistory logs={logs} name={item.name}/>
              </div>}
            </div>
          </div>
        })}
      </div>
      <button type="button" className="textBtn" aria-expanded={custom} onClick={()=>{setCustom(!custom);setError('')}}>Create custom exercise</button>
      {custom&&<div className="customExerciseFields">
        <label>Exercise name<input maxLength={40} value={name} onChange={event=>setName(event.target.value)}
          onKeyDown={event=>{if(event.key==='Enter')event.preventDefault()}}/></label>
        <div className="routineFilter">
          <label>Primary muscle<select aria-label="Primary muscle" value={customMuscle} onChange={event=>setCustomMuscle(event.target.value as LibraryExercise['muscle'])}>
            {muscleGroups.map(item=><option key={item}>{item}</option>)}
          </select></label>
          <label>Equipment<select aria-label="Custom exercise equipment" value={customEquipment} onChange={event=>setCustomEquipment(event.target.value as LibraryExercise['equipment'])}>
            {equipmentGroups.map(item=><option key={item}>{item}</option>)}
          </select></label>
        </div>
        <label>Instructions (optional)<textarea aria-label="Instructions (optional)" rows={3} maxLength={500} value={instructions} onChange={event=>setInstructions(event.target.value)} /></label>
        <label className="checkRow"><input type="checkbox" checked={timed} onChange={event=>setTimed(event.target.checked)}/> Time-based exercise</label>
        {error&&<p role="alert">{error}</p>}
        <button type="button" className="secondary" disabled={!name.trim()||(!browseOnly&&selected.length>=room)} onClick={create}>
          {browseOnly?'Save custom exercise':saveCustom?'Save & select custom exercise':'Select custom exercise'}
        </button>
      </div>}
      {!browseOnly&&add&&<button className="primary" type="button" disabled={!selected.length} onClick={()=>add(selected)}>
        Add {selected.length||''} {selected.length===1?'exercise':'exercises'}
      </button>}
    </section>
  )
}
