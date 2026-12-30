import { useState } from 'react'
import { Check, ChevronRight, Pencil, Plus, Target, Trash2 } from 'lucide-react'
import { focusStats, shift, showDate, uid, type FocusHabit } from './model'
import './focus.css'

type Props = { habits: FocusHabit[]; today: string }
const daysLabel = (count: number) => count + (count === 1 ? ' day' : ' days')

export function FocusButton({ habits, today, onClick }: Props & { onClick: () => void }) {
  const current = habits.find((habit) => !habit.finished)
  return (
    <button className="focusButton" onClick={onClick}>
      <Target />
      <span>
        <b>{current?.name ?? 'Break a habit'}</b>
        <small>{current
          ? focusStats(current, today).avoided + ' of ' + daysLabel(current.goal) + ' · ' +
            (current.days[today] === undefined ? 'Check in today' : 'Checked in')
          : habits.length ? habits.length + ' completed · Choose your next habit' : 'Focus on one at a time'}</small>
      </span>
      <ChevronRight />
    </button>
  )
}

export function FocusPanel({ habits, today, save }: Props & { save: (habits: FocusHabit[]) => void }) {
  const [editing, setEditing] = useState<string>()
  const [removing, setRemoving] = useState<string>()
  const [history, setHistory] = useState(false)
  const [date, setDate] = useState(today)
  const current = habits.find((habit) => !habit.finished)
  const queued = habits.filter((habit) => !habit.finished && habit.id !== current?.id)
  const completed = habits.filter((habit) => habit.finished)
  const draft = habits.find((habit) => habit.id === editing)
  const remove = habits.find((habit) => habit.id === removing)
  const change = (next: FocusHabit) => save(habits.map((habit) => habit.id === next.id ? next : habit))

  if (remove) return (
    <>
      <h3>Remove {remove.name}?</h3>
      <p>This deletes the habit and its check-ins from your account.</p>
      <div className="actions">
        <button className="secondary" onClick={() => setRemoving(undefined)}>Cancel</button>
        <button className="danger" onClick={() => {
          save(habits.filter((habit) => habit.id !== remove.id))
          setRemoving(undefined)
          setDate(today)
          setHistory(false)
        }}>Remove</button>
      </div>
    </>
  )

  if (editing || !habits.length) return (
    <form className="focusForm" onSubmit={(event) => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      const details = {
        name: String(form.get('name')).trim(),
        alternative: String(form.get('alternative')).trim(),
        goal: Number(form.get('goal')),
      }
      if (draft) change({ ...draft, ...details })
      else save([...habits, {
        ...details, id: uid(), created: Date.now(), days: {},
      }])
      setEditing(undefined)
    }}>
      <label>Habit to break
        <input name="name" placeholder="Scrolling before bed" required maxLength={60}
          pattern=".*\S.*" defaultValue={draft?.name} />
      </label>
      <label>What will you do instead? (optional)
        <input name="alternative" placeholder="Read a few pages" maxLength={100}
          defaultValue={draft?.alternative} />
      </label>
      <label>Days to aim for
        <input name="goal" type="number" min={1} max={365} required defaultValue={draft?.goal ?? 7} />
      </label>
      <p>Every day you avoid the habit counts. A slip resets your streak, but you keep your days.</p>
      <button className="primary">{draft ? 'Save changes' : current ? 'Add to queue' : 'Start habit'}</button>
      {habits.length > 0 && <button type="button" className="textBtn" onClick={() => setEditing(undefined)}>Cancel</button>}
    </form>
  )

  const day = date === shift(today, -1) ? date : today
  const progress = current && focusStats(current, today)
  const record = (avoided: boolean) => {
    if (!current) return
    const days = { ...current.days }
    if (days[day] === avoided) delete days[day]
    else days[day] = avoided
    change({ ...current, days })
  }
  const editButtons = (habit: FocusHabit) => (
    <div className="focusTools">
      {!habit.finished && <button aria-label={'Edit ' + habit.name} onClick={() => setEditing(habit.id)}><Pencil /></button>}
      <button aria-label={'Remove ' + habit.name} onClick={() => setRemoving(habit.id)}><Trash2 /></button>
    </div>
  )
  return (
    <div className="focusPanel">
      {current && progress ? (
        <>
          <div className="row">
            <h3>{current.name}</h3>
            {editButtons(current)}
          </div>
          {current.alternative && <p>Try instead · {current.alternative}</p>}
          <div className="row">
            <span>{progress.avoided} of {daysLabel(current.goal)}</span>
            <small>{progress.streak}-day streak</small>
          </div>
          <progress aria-label="Days avoided" value={progress.avoided} max={current.goal} />
          <div className="focusDates">
            <button aria-pressed={day !== today} onClick={() => setDate(shift(today, -1))}>Yesterday</button>
            <button aria-pressed={day === today} onClick={() => setDate(today)}>Today</button>
          </div>
          <p>Did you avoid this habit {day === today ? 'today' : 'yesterday'}?</p>
          <div className="actions">
            <button className="secondary" aria-pressed={current.days[day] === true} onClick={() => record(true)}>
              <Check /> I avoided it
            </button>
            <button className="secondary" aria-pressed={current.days[day] === false} onClick={() => record(false)}>
              I slipped
            </button>
          </div>
          <p role="status">{current.days[day] === false ? 'You can try again. Your progress is saved.' :
            current.days[day] === true ? 'Day saved. Tap again to undo.' : 'Check in once a day.'}</p>
          {progress.avoided >= current.goal && (
            <button className="primary" onClick={() => {
              change({ ...current, finished: today })
              setDate(today)
              setHistory(false)
            }}>{queued.length ? 'Complete and start next' : 'Complete habit'}</button>
          )}
          {Object.keys(current.days).length > 0 && (
            <button className="textBtn" aria-expanded={history} onClick={() => setHistory(!history)}>
              {history ? 'Hide check-ins' : 'View check-ins'}
            </button>
          )}
          {history && Object.keys(current.days).sort().reverse().map((key) => (
            <div className="row" key={key}>
              {showDate(key, { dateStyle: 'medium' })}
              <small>{current.days[key] ? 'Avoided' : 'Slipped'}</small>
            </div>
          ))}
        </>
      ) : <p>Choose another habit when you’re ready.</p>}
      {queued.length > 0 && <h3>Up next</h3>}
      {queued.map((habit) => <div className="row" key={habit.id}>
        <span>{habit.name} <small>{daysLabel(habit.goal)}</small></span>
        {editButtons(habit)}
      </div>)}
      <button className="secondary" onClick={() => setEditing('new')}>
        <Plus /> {current ? 'Add another habit' : 'Start a new habit'}
      </button>
      {completed.length > 0 && <h3>Completed</h3>}
      {completed.map((habit) => <div className="row" key={habit.id}>
        <span>{habit.name}<small>{daysLabel(focusStats(habit, today).avoided)} · {showDate(habit.finished!)}</small></span>
        {editButtons(habit)}
      </div>)}
    </div>
  )
}
