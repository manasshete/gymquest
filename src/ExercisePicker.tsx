import { useState, type ReactNode } from 'react'
import type { Exercise } from './model'

const catalog: [string, string, string, boolean?][] = [
  ['Bench Press', 'Chest', 'Barbell'],
  ['Squat', 'Quadriceps', 'Barbell'],
  ['Romanian deadlift', 'Hamstrings', 'Barbell'],
  ['Incline Dumbbell Press', 'Chest', 'Dumbbell'],
  ['Chest Fly', 'Chest', 'Dumbbell'],
  ['Shoulder Press', 'Shoulders', 'Dumbbell'],
  ['Lateral Raise', 'Shoulders', 'Dumbbell'],
  ['Chest-supported row', 'Upper back', 'Dumbbell'],
  ['Dumbbell Row', 'Upper back', 'Dumbbell', true],
  ['Hammer Curl', 'Biceps', 'Dumbbell'],
  ['Goblet Squat', 'Quadriceps', 'Dumbbell'],
  ['Lat pulldown', 'Lats', 'Cable'],
  ['Seated Cable Row', 'Upper back', 'Cable'],
  ['Seated cable fly', 'Chest', 'Cable'],
  ['Bayesian cable curl', 'Biceps', 'Cable', true],
  ['Tricep Pushdown', 'Triceps', 'Cable'],
  ['Overhead cable triceps extension', 'Triceps', 'Cable'],
  ['Face Pull', 'Shoulders', 'Cable'],
  ['Cable lateral raise', 'Shoulders', 'Cable', true],
  ['Reverse pec deck', 'Shoulders', 'Machine'],
  ['Smith machine squat', 'Quadriceps', 'Machine'],
  ['Leg Press', 'Quadriceps', 'Machine'],
  ['Seated hamstring curl', 'Hamstrings', 'Machine'],
  ['Push-up', 'Chest', 'Bodyweight'],
  ['Pull-up', 'Lats', 'Pull-up bar'],
  ['Glute Bridge', 'Glutes', 'Bodyweight'],
  ['Standing calf raise', 'Calves', 'Bodyweight'],
  ['Dead bug', 'Core', 'Bodyweight', true],
  ['Bicycle Crunch', 'Core', 'Bodyweight', true],
  ['Reverse Crunch', 'Core', 'Bodyweight'],
]
const equipmentOptions = [...new Set(catalog.map((item) => item[2]))].sort()
const muscleOptions = [...new Set(catalog.map((item) => item[1]))].sort()

export function ExercisePicker({ add, close, room, guide }: {
  add: (moves: Exercise[]) => void
  close: () => void
  room: number
  guide: (name: string, description: string) => ReactNode
}) {
  const [query, setQuery] = useState('')
  const [equipment, setEquipment] = useState('')
  const [muscle, setMuscle] = useState('')
  const [selected, setSelected] = useState<Exercise[]>([])
  const [custom, setCustom] = useState(false)
  const [name, setName] = useState('')
  const matches = catalog.filter(([label, target, gear]) =>
    (!equipment || equipment === gear) && (!muscle || muscle === target) &&
    (label + ' ' + target + ' ' + gear).toLowerCase().includes(query.trim().toLowerCase()))
  const move = (label: string, perSide?: boolean): Exercise => ({ name: label, sets: 3, reps: 10, perSide })
  const customName = name.trim()
  return (
    <section className="exercisePicker" aria-label="Exercise library">
      <div className="sectionHead"><h3>Add exercises</h3>
        <button type="button" className="textBtn" onClick={close}>Close</button>
      </div>
      <label>Search exercises
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div className="actions">
        <label>Equipment<select value={equipment} onChange={(event) => setEquipment(event.target.value)}>
          <option value="">All equipment</option>
          {equipmentOptions.map((item) => <option key={item}>{item}</option>)}
        </select></label>
        <label>Muscle group<select value={muscle} onChange={(event) => setMuscle(event.target.value)}>
          <option value="">All muscles</option>
          {muscleOptions.map((item) => <option key={item}>{item}</option>)}
        </select></label>
      </div>
      <div className="exerciseResults">
        {!matches.length && <p>No matching exercises.</p>}
        {matches.map(([label, target, gear, perSide]) => {
          const checked = selected.some((item) => item.name === label)
          return <div className="exerciseResult" key={label}>
            <button type="button" className="secondary" aria-pressed={checked}
              aria-label={(checked ? 'Remove ' : 'Select ') + label}
              disabled={!checked && selected.length >= room}
              onClick={() => setSelected(checked ? selected.filter((item) => item.name !== label) : [...selected, move(label, perSide)])}>
              {checked ? 'Remove' : 'Select'}
            </button>
            {guide(label, target + ' · ' + gear)}
          </div>
        })}
      </div>
      <button type="button" className="textBtn" onClick={() => setCustom(!custom)}>Create custom exercise</button>
      {custom && <div className="actions">
        <label>Exercise name<input maxLength={40} value={name} onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault() }} /></label>
        <button type="button" className="secondary" disabled={!customName || selected.length >= room}
          onClick={() => { setSelected([...selected, move(customName)]); setName(''); setCustom(false) }}>
          Select custom exercise
        </button>
      </div>}
      <button className="primary" type="button" disabled={!selected.length} onClick={() => add(selected)}>
        Add {selected.length || ''} {selected.length === 1 ? 'exercise' : 'exercises'}
      </button>
    </section>
  )
}
