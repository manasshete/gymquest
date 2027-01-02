import { useEffect, useState } from 'react'
import { ArrowLeft, Search, Share2 } from 'lucide-react'
import { dayNames, repLabel, type Data, type Workout } from './model'
import { categories, programs, routines, saveRoutines } from './programs'
import { Trainer, trainerLink } from './TrainerPanel'

const goals = ['Build muscle', 'Get stronger', 'Improve conditioning']
const fromLink = () => location.hash.match(/^#workouts\/program\/([a-z-]+)$/)?.[1]

function RoutineDetails({ workout }: { workout: Workout }) {
  return <ul>{workout.moves.map((move, index) =>
    <li key={index}>{move.name} · {move.sets} × {repLabel(move)}</li>)}</ul>
}

export function Explore({ data, update, standalone=false }: { data: Data; update: (change: Partial<Data>) => void; standalone?:boolean }) {
  const [open, setOpen] = useState(() => standalone || !!fromLink() || location.hash === trainerLink)
  const [training, setTraining] = useState(() => location.hash === trainerLink)
  const [id, select] = useState(fromLink)
  const [level, setLevel] = useState('')
  const [equipment, setEquipment] = useState('')
  const [goal, setGoal] = useState('')
  const [category, setCategory] = useState('')
  const [notice, setNotice] = useState('')
  const [replace, setReplace] = useState(false)
  const [shareUrl, setShareUrl] = useState('')
  useEffect(() => {
    const read = () => {
      const linked = fromLink()
      select(linked)
      const trainer = location.hash === trainerLink
      setTraining(trainer)
      if (linked || trainer) setOpen(true)
    }
    window.addEventListener('hashchange', read)
    return () => window.removeEventListener('hashchange', read)
  }, [])
  const program = programs.find((item) => item.id === id)
  const matches = programs.filter((item) => (!level || item.level === level) &&
    (!equipment || item.equipment === equipment) && (!goal || item.goal === goal))
  const alreadySaved = (workout: Workout) => data.workouts.some((item) => item.id === workout.id)
  function save(workouts: Workout[], plan?: string[]) {
    update({ workouts: saveRoutines(data.workouts, workouts), ...(plan && {
      plan, goal: plan.filter(Boolean).length,
    }) })
    setNotice(plan ? 'Weekly plan applied.' : 'Saved to your workouts.')
    setReplace(false)
  }
  if (!open) return <button className="secondary" onClick={() => setOpen(true)}><Search /> Explore Routines</button>
  return <section className="card explore">
    <div className="sectionHead">
      <h2>{training ? 'Personalized Trainer' : program ? program.name : 'Explore Workouts'}</h2>
      <button className="textBtn" onClick={() => {
        if (training) {
          setTraining(false)
          if (location.hash === trainerLink) location.hash = standalone?'#workouts/explore':'#workouts'
        } else if (id) {
          select(undefined)
          if (fromLink()) location.hash = standalone?'#workouts/explore':'#workouts'
        } else if(standalone) location.hash='#workouts'
        else setOpen(false)
        setReplace(false)
        setNotice('')
        setShareUrl('')
      }}><ArrowLeft /> {id || training ? 'Back to explore' : 'Close'}</button>
    </div>
    {notice && <p role="status">{notice}</p>}
    {training ? <Trainer data={data} update={update} /> : program ? <>
      <p>{program.level} · {program.goal} · {program.equipment}</p>
      <p>{program.description}</p>
      <div className="actions">
        <button className="primary" disabled={program.workouts.every(alreadySaved)}
          onClick={() => save(program.workouts)}>{program.workouts.every(alreadySaved) ? 'Routines saved' : 'Save Program'}</button>
        <button className="secondary" onClick={() => setReplace(!replace)}>Use as weekly plan</button>
        <button className="secondary" onClick={async () => {
          const url = 'https://gymquest-woad.vercel.app/#workouts/program/' + program.id
          try {
            if (navigator.share) await navigator.share({ title: program.name, url })
            else { await navigator.clipboard.writeText(url); setNotice('Program link copied.') }
          } catch { setShareUrl(url) }
        }}><Share2 /> Share Program</button>
      </div>
      {shareUrl && <label>Program link<input readOnly value={shareUrl} onFocus={(event) => event.target.select()} /></label>}
      {replace && <div className="actions">
        <p>Replace your repeating weekly schedule with this program?</p>
        <button className="primary" onClick={() => save(program.workouts, program.week)}>Apply schedule</button>
      </div>}
      <ol>
        {program.week.map((routine, i) => <li key={dayNames[i]}>
          {dayNames[i]} · {program.workouts.find((item) => item.id === routine)?.name ?? 'Rest'}
        </li>)}
      </ol>
      {program.workouts.map((workout) => <details key={workout.id}>
        <summary>{workout.name} · {workout.minutes} min</summary>
        <RoutineDetails workout={workout} />
      </details>)}
    </> : <>
      <a className="secondary" href={trainerLink}>Personalized Trainer</a>
      <h3>Find a program</h3>
      <div className="exploreFilters">
        <label>Experience<select value={level} onChange={(event) => setLevel(event.target.value)}>
          <option value="">All levels</option><option>Beginner</option><option>Intermediate</option>
        </select></label>
        <label>Goal<select value={goal} onChange={(event) => setGoal(event.target.value)}>
          <option value="">All goals</option>{goals.map((item) => <option key={item}>{item}</option>)}
        </select></label>
        <label>Equipment or setting<select value={equipment} onChange={(event) => setEquipment(event.target.value)}>
          <option value="">Any setup</option>{categories.map((item) => <option key={item}>{item}</option>)}
        </select></label>
      </div>
      {!matches.length && <p>No programs match these choices. Try changing one filter.</p>}
      <div className="exploreResults">
        {matches.map((item) => <button className="row option" key={item.id} onClick={() => {
          if(standalone)location.hash='#workouts/program/'+item.id;else select(item.id); setNotice('')
        }}><span>{item.name}<small>{item.level} · {item.equipment} · {item.workouts.length} {item.workouts.length === 1 ? 'routine' : 'routines'}</small></span></button>)}
      </div>
      <h3>Routine categories</h3>
      <div className="exploreCategories">{categories.map((item) => <button key={item} className="secondary"
        aria-pressed={category === item} onClick={() => { setCategory(item); setNotice('') }}>{item}</button>)}</div>
      {routines.filter((item) => item.category === category).map(({ workout, description }) => <div key={workout.id}>
        <h3>{workout.name}</h3><p>{description}</p><RoutineDetails workout={workout} />
        <button className="primary" disabled={alreadySaved(workout)} onClick={() => save([workout])}>
          {alreadySaved(workout) ? 'Routine saved' : 'Save Routine'}</button>
      </div>)}
    </>}
  </section>
}
