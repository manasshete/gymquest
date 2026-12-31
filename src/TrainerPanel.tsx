import { useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { CoachInsights } from './CoachInsights'
import { dayNames, repLabel, type Data } from './model'
import { saveRoutines } from './programs'
import { buildTrainingPlan, trainerEquipment, trainerGoals, trainerLevels, type TrainerOptions, type TrainingPlan } from './trainer'

const defaultOptions: TrainerOptions = {
  goal: 'Build muscle',
  experience: 'Beginner',
  equipment: 'Bodyweight only',
  days: 3,
}

export const trainerLink = '#workouts/trainer'

export function Trainer({ data, update }: { data: Data; update: (change: Partial<Data>) => void }) {
  const [options, setOptions] = useState<TrainerOptions>({
    ...defaultOptions,
    days: Number.isInteger(data.goal) && data.goal >= 1 && data.goal <= 7 ? data.goal : defaultOptions.days,
  })
  const [plan, setPlan] = useState<TrainingPlan>()
  const [confirm, setConfirm] = useState(false)
  const [notice, setNotice] = useState('')
  const saved = plan && plan.workouts.every((routine) => data.workouts.some((item) => item.id === routine.id))
  const applied = saved && data.goal === plan.options.days && plan.week.every((id, index) => id === data.plan[index])
  function revise(change: Partial<TrainerOptions>) {
    setOptions({ ...options, ...change })
    setPlan(undefined)
    setConfirm(false)
    setNotice('')
  }

  function save(schedule: boolean) {
    if (!plan) return
    update({ workouts: saveRoutines(data.workouts, plan.workouts),
      ...(schedule && { plan: plan.week, goal: plan.options.days }) })
    setConfirm(false)
    setNotice(schedule ? 'Your trainer plan is now on your weekly schedule.' : 'Trainer workouts saved to your library.')
  }

  return <div className="trainer">
    <form onSubmit={(event) => {
      event.preventDefault()
      setPlan(buildTrainingPlan(options))
      setConfirm(false)
      setNotice('Your plan is ready.')
    }}>
      <div className="exploreFilters">
        <label>Goal<select value={options.goal} onChange={(event) => revise({ goal: event.target.value as TrainerOptions['goal'] })}>
          {trainerGoals.map((goal) => <option key={goal}>{goal}</option>)}
        </select></label>
        <label>Experience<select value={options.experience}
          onChange={(event) => revise({ experience: event.target.value as TrainerOptions['experience'] })}>
          {trainerLevels.map((level) => <option key={level}>{level}</option>)}
        </select></label>
        <label>Equipment<select value={options.equipment}
          onChange={(event) => revise({ equipment: event.target.value as TrainerOptions['equipment'] })}>
          {trainerEquipment.map((equipment) => <option key={equipment}>{equipment}</option>)}
        </select></label>
        <label>Days per week<select value={options.days} onChange={(event) => revise({ days: Number(event.target.value) })}>
          {dayNames.map((_, index) => <option key={index} value={index + 1}>{index + 1}</option>)}
        </select></label>
      </div>
      <button className="primary">Generate Plan</button>
    </form>
    {notice && <p role="status">{notice}</p>}
    {plan && <section className="trainerPlan" aria-label="Generated workout plan">
      <h3><CalendarDays /> Your {plan.options.days}-day plan</h3>
      <p>{plan.guidance}</p>
      <ol className="trainerWeek">
        {plan.week.map((id, index) => {
          const workout = plan.workouts.find((item) => item.id === id)
          return <li key={dayNames[index]}><span>{dayNames[index]}</span>
            <b>{workout ? workout.name.replace('Trainer ', '') : 'Rest'}</b>
          </li>
        })}
      </ol>
      {plan.workouts.map((workout) => <details key={workout.id}>
        <summary>{workout.name.replace('Trainer ', '')} · {workout.minutes} min</summary>
        <ul>{workout.moves.map((move) =>
          <li key={move.name}>{move.name} · {move.sets} × {repLabel(move)}</li>)}</ul>
      </details>)}
      <div className="actions">
        <button className="secondary" disabled={saved} onClick={() => save(false)}>{saved ? 'Workouts saved' : 'Save Workouts'}</button>
        <button className="primary" disabled={applied || confirm} onClick={() => setConfirm(true)}>Use as Weekly Plan</button>
      </div>
      {confirm && <div className="actions">
        <p>This replaces your repeating workout schedule. Your saved workouts, history, and one-day swaps stay available.</p>
        <button className="primary" onClick={() => save(true)}>Apply Trainer Plan</button>
        <button className="textBtn" onClick={() => setConfirm(false)}>Cancel</button>
      </div>}
    </section>}
    <CoachInsights logs={data.logs} />
  </div>
}
