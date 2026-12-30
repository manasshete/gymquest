import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeftRight,
  BookOpen,
  Check,
  CircleCheck,
  Clock3,
  Dumbbell,
  Moon,
  Pause,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import type { Active, Data, Habit, Log, Workout } from './model'
import { dayNames, duration, elapsedMs, planned, repLabel, showDate, toggle, totalSets, uid } from './model'
import { prepareSplit, splits } from './splits'
import { HabitIcon } from './Icons'
import { ProfilePicture } from './ProfilePicture'
import { exerciseGuide } from './exerciseGuides'
import { TrainingTogether } from './Friends'
import { privateName } from './privateCache'
import type { Social } from './useSocial'
import { FocusPanel } from './FocusHabit'
import { ChallengeButton, ChallengePanel, type Challenges } from './Challenges'

export type Panel =
  | { kind: 'profile' | 'goal' | 'schedule' | 'habits' | 'session' | 'focus' | 'challenges' }
  | { kind: 'create'; existing?: Workout }
  | { kind: 'swap' | 'day'; day: string }
  | { kind: 'preview'; workout: Workout }
  | { kind: 'log'; log: Log }
type Props = {
  social: Social
  challenges: Challenges
  email?: string
  signOut?: () => Promise<void>
  data: Data
  today: string
  open: (p: Panel) => void
  close: () => void
  panel: Panel
  update: (v: Partial<Data>) => void
}
const titles = {
  profile: 'Player profile',
  goal: 'Weekly goal',
  schedule: 'Weekly plan',
  habits: 'Daily habits',
  focus: 'Break a habit',
  challenges: 'Compete with friends',
  create: 'New workout',
  session: 'Workout',
  swap: 'Change workout',
  day: 'Schedule',
  preview: 'Workout',
  log: 'Workout summary',
}
export function Dialogs(props: Props) {
  const { panel: p, close, open, data, today, update } = props
  const ref = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState(data.name)
  const [signOutError, setSignOutError] = useState(false)
  const [avatar, setAvatar] = useState(data.avatar)
  const [photo, setPhoto] = useState(data.photo)
  const [readingPhoto, setReadingPhoto] = useState(false)
  const [goal, setGoal] = useState(data.goal)
  const [draft, setDraft] = useState({ plan: data.plan, workouts: data.workouts, goal: data.goal })
  const [split, setSplit] = useState('')
  const save = (change: Partial<Data>) => {
    update(change)
    close()
  }
  const day = 'day' in p ? p.day : today
  const w = p.kind === 'preview' ? p.workout : planned(data, day)
  const title =
    p.kind === 'day'
      ? showDate(day, { weekday: 'long', month: 'short', day: 'numeric' })
      : p.kind === 'preview'
        ? p.workout.name
        : p.kind === 'session'
          ? data.active?.workout.name
          : p.kind === 'create' && p.existing
            ? 'Edit workout'
            : titles[p.kind]
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    ref.current?.scrollTo(0, 0)
  }, [p.kind])
  return (
    <dialog
      ref={ref}
      aria-labelledby="panelTitle"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="modal">
        <div className="sectionHead">
          <h2 id="panelTitle">{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {p.kind === 'profile' && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!name.trim() || readingPhoto) return
              const safe = privateName(name, props.email)
              if (safe !== data.name && props.social.userId && props.social.directory)
                void props.social.act('profile', { name: safe, explicit: true })
              save({ name: safe, avatar, photo })
            }}
          >
            <ProfilePicture
              name={name}
              avatar={avatar}
              photo={photo}
              setAvatar={setAvatar}
              setPhoto={setPhoto}
              busy={readingPhoto}
              setBusy={setReadingPhoto}
            />
            <label>
              Display name
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} required />
            </label>
            {props.email && <p>Friends see your display name. An email username is replaced with Athlete.</p>}
            {props.email && <p className="accountEmail">{props.email}</p>}
            <p>
              {props.email
                ? 'Workout history and habits sync with your account. Active workouts and plans stay on this device.'
                : 'Your workouts and progress are saved on this device.'}
            </p>
            <button className="primary" disabled={!name.trim() || readingPhoto}>
              Save Profile
            </button>
            {props.signOut && (
              <button
                className="subtle"
                type="button"
                onClick={() => {
                  props.signOut?.().catch(() => setSignOutError(true))
                }}
              >
                Sign out
              </button>
            )}
            {signOutError && <p role="alert">Could not sign out. Please try again.</p>}
          </form>
        )}
        {p.kind === 'goal' && (
          <>
            <p>How many days do you want to train each week?</p>
            <div className="numbers">
              {dayNames.map((d, i) => (
                <button key={d} aria-pressed={i + 1 === goal} onClick={() => setGoal(i + 1)}>
                  {i + 1}
                </button>
              ))}
            </div>
            <p>
              Each day with a saved workout counts once. To change your training days, edit your weekly
              plan.
            </p>
            <button className="primary" onClick={() => save({ goal })}>
              Save Goal
            </button>
          </>
        )}
        {p.kind === 'schedule' && (
          <>
            <label className="splitPicker">
              Workout split
              <select
                value={split}
                onChange={(event) => {
                  const value = event.target.value
                  setSplit(value)
                  setDraft(
                    value
                      ? prepareSplit(splits[Number(value)], data.workouts)
                      : { plan: data.plan, workouts: data.workouts, goal: data.goal },
                  )
                }}
              >
                <option value="">Current schedule</option>
                {splits.map((item, i) => (
                  <option key={item.label} value={i}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <p>
              {split
                ? 'Saving replaces your weekly schedule and sets your goal to ' + draft.goal + ' days. '
                : ''}
              You can change any day below. Date swaps still take priority.
            </p>
            {dayNames.map((d, i) => (
              <label className="row" key={d}>
                {d}
                <select
                  value={draft.plan[i]}
                  onChange={(e) => {
                    const plan = draft.plan.map((id, j) => (i === j ? e.target.value : id))
                    setDraft({
                      ...draft,
                      plan,
                      goal: split ? Math.max(1, plan.filter(Boolean).length) : draft.goal,
                    })
                  }}
                >
                  <option value="">Rest day</option>
                  {draft.workouts.map((w) => (
                    <option value={w.id} key={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <button className="primary" onClick={() => save(draft)}>
              Save Plan
            </button>
          </>
        )}
        {p.kind === 'habits' && <EditHabits initial={data.habits} save={(habits) => save({ habits })} />}
        {p.kind === 'focus' && (
          <>
            <ChallengeButton challenges={props.challenges} open={() => open({ kind: 'challenges' })} />
            <FocusPanel habits={data.focus ?? []} today={today} save={(focus) => update({ focus })} />
          </>
        )}
        {p.kind === 'challenges' && (
          <ChallengePanel challenges={props.challenges} close={close} checkIn={() => open({ kind: 'focus' })} />
        )}
        {p.kind === 'create' && (
          <WorkoutEditor
            existing={p.existing}
            save={(workout) => {
              const workouts = p.existing
                ? data.workouts.map((item) => (item.id === workout.id ? workout : item))
                : [workout, ...data.workouts]
              update({ workouts })
              open({ kind: 'preview', workout })
            }}
            remove={(id) =>
              save({
                workouts: data.workouts.filter((w) => w.id !== id),
                plan: data.plan.map((value) => (value === id ? '' : value)),
                swaps: Object.fromEntries(
                  Object.entries(data.swaps).filter(([, value]) => value !== id),
                ),
              })
            }
          />
        )}
        {p.kind === 'swap' && (
          <>
            <p>
              Choose a routine just for{' '}
              {showDate(day, { weekday: 'long', month: 'long', day: 'numeric' })}.
            </p>
            {[...data.workouts, undefined].map((item) => (
              <button
                className="row option"
                key={item?.id ?? 'rest'}
                onClick={() => save({ swaps: { ...data.swaps, [day]: item?.id ?? '' } })}
              >
                {item ? <Dumbbell /> : <Moon />}
                <div>
                  {item?.name ?? 'Rest day'}
                  {item && (
                    <small>
                      {item.minutes} min · {item.moves.length} exercise
                      {item.moves.length === 1 ? '' : 's'}
                    </small>
                  )}
                </div>
                {w === item && <Check />}
              </button>
            ))}
            {day in data.swaps && (
              <button
                className="secondary"
                onClick={() => {
                  const swaps = { ...data.swaps }
                  delete swaps[day]
                  save({ swaps })
                }}
              >
                Restore weekly plan
              </button>
            )}
          </>
        )}
        {(p.kind === 'day' || p.kind === 'preview') && (
          <>
            {p.kind === 'day' && <h3>{w?.name ?? 'Rest day'}</h3>}
            {w ? (
              <>
                <p>
                  {w.minutes} min · {totalSets(w)} sets · <span className="gold">+100 XP</span>
                </p>
                <Moves workout={w} />
                {(p.kind === 'preview' || today === day) &&
                  (data.active ? (
                    <button className="primary" onClick={() => open({ kind: 'session' })}>
                      Resume {data.active.workout.name}
                    </button>
                  ) : (
                    <button
                      className="primary"
                      onClick={() => {
                        update({ active: { start: Date.now(), elapsed: 0, done: [], workout: w } })
                        open({ kind: 'session' })
                      }}
                    >
                      <Play fill="currentColor" />
                      Begin Workout
                    </button>
                  ))}
              </>
            ) : (
              <p>No workout planned.</p>
            )}
            {p.kind === 'preview' && (
              <button
                className="secondary"
                onClick={() => open({ kind: 'create', existing: p.workout })}
              >
                Edit workout
              </button>
            )}
            {p.kind === 'day' && day >= today && (
              <button className="secondary" onClick={() => open({ kind: 'swap', day })}>
                <ArrowLeftRight />
                Change workout
              </button>
            )}
          </>
        )}
        {p.kind === 'session' && data.active && <Session {...props} active={data.active} />}
        {p.kind === 'log' && (
          <Summary
            log={p.log}
            close={close}
            remove={() => save({ logs: data.logs.filter((l) => l.id !== p.log.id) })}
          />
        )}
      </div>
    </dialog>
  )
}
function ExerciseHeading({ name, reps }: { name: string; reps: string }) {
  const guide = exerciseGuide(name)
  const title = (
    <div>
      <b>{name}</b>
      <small>{reps}</small>
    </div>
  )
  if (!guide) return title
  return (
    <details className="exerciseGuide" name="exercise-guides">
      <summary>
        {title}
        <span><BookOpen /> How to</span>
      </summary>
      <div
        className="exerciseImages"
        role="img"
        aria-label={name + ' starting position on the left and finishing position on the right'}
        style={{
          backgroundPosition: (guide.index % 4) * (100 / 3) + '% ' + Math.floor(guide.index / 4) * 12.5 + '%',
        }}
      />
      <div className="exerciseLabels" aria-hidden="true">
        <span>Start</span>
        <span>Finish</span>
      </div>
      <p>{guide.instructions}</p>
    </details>
  )
}

function Moves({ workout, done }: { workout: Workout; done?: string[] }) {
  return (
    <>
      {workout.moves.map((m, i) => (
        <div className="move" key={i}>
          <ExerciseHeading
            name={m.name}
            reps={(done ? done.filter((id) => id.startsWith(i + '-')).length + '/' : '') +
              m.sets + ' × ' + repLabel(m)}
          />
        </div>
      ))}
    </>
  )
}
function Summary({ log, close, remove }: { log: Log; close: () => void; remove: () => void }) {
  const [confirm, setConfirm] = useState(false)
  return (
    <>
      <div className="success">
        <CircleCheck />
        {log.workout.name}
        <span className="gold">+100 XP</span>
      </div>
      <p>
        {showDate(log.day, { dateStyle: 'medium' })} · {duration(log.seconds)} · {log.done.length} of{' '}
        {totalSets(log.workout)} sets
      </p>
      <Moves workout={log.workout} done={log.done} />
      <button className="primary" onClick={close}>
        Done
      </button>
      {confirm ? (
        <>
          <p>Remove this workout and its XP from your history?</p>
          <div className="actions">
            <button className="secondary" onClick={() => setConfirm(false)}>
              Cancel
            </button>
            <button className="danger" onClick={remove}>
              Delete workout
            </button>
          </div>
        </>
      ) : (
        <button className="subtle" onClick={() => setConfirm(true)}>
          Delete entry
        </button>
      )}
    </>
  )
}

function Session({ active: s, update, data, today, open, close, social }: Props & { active: Active }) {
  const [now, setNow] = useState(Date.now)
  const [mode, setMode] = useState<'track' | 'finish' | 'discard'>('track')
  useEffect(() => {
    if (s.start === null) return
    const id = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [s.start])
  const seconds = Math.floor(elapsedMs(s, now) / 1000)
  function pause() {
    update({ active: { ...s, elapsed: elapsedMs(s), start: null } })
  }
  function finish() {
    const log = { day: today, id: uid(), seconds, done: s.done, workout: s.workout }
    update({
      active: undefined, logs: [log, ...data.logs],
      ...(s.shared && { sessionUpdate: { ...s.shared, done: s.done, status: 'finished' } }),
    })
    open({ kind: 'log', log })
  }
  const total = totalSets(s.workout)
  if (mode !== 'track')
    return (
      <>
        <p>
          {mode === 'discard'
            ? 'Discard this session? Your sets and time will be lost.'
            : 'Save ' + s.done.length + ' of ' + total + ' sets and finish this workout?'}
        </p>
        <div className="actions">
          <button className="secondary" onClick={() => setMode('track')}>
            Go back
          </button>
          {mode === 'finish' ? (
            <button className="primary" onClick={finish}>
              Save Workout
            </button>
          ) : (
            <button
              className="danger"
              onClick={() => {
                update({
                  active: undefined,
                  ...(s.shared && { sessionUpdate: { ...s.shared, done: s.done, status: 'left' } }),
                })
                close()
              }}
            >
              Discard
            </button>
          )}
        </div>
      </>
    )
  return (
    <>
      <div className="clock">
        <Clock3 />
        {duration(seconds)}
        <button
          className="textBtn"
          onClick={() => (s.start === null ? update({ active: { ...s, start: Date.now() } }) : pause())}
        >
          {s.start === null ? (
            <>
              <Play />
              Resume
            </>
          ) : (
            <>
              <Pause />
              Pause
            </>
          )}
        </button>
      </div>
      {s.shared && <TrainingTogether social={social} shared={s.shared} close={close} />}
      <p>
        Tap each set when you finish it. {s.done.length} of {total} complete.
      </p>
      {s.workout.moves.map((m, i) => (
        <div key={i} className="move">
          <ExerciseHeading name={m.name} reps={repLabel(m) + (m.perSide ? '' : ' per set')} />
          <div className="numbers">
            {Array.from({ length: m.sets }, (_, j) => {
              const id = i + '-' + j
              return (
                <button
                  key={j}
                  aria-label={m.name + ' set ' + (j + 1)}
                  aria-pressed={s.done.includes(id)}
                  onClick={() => update({ active: { ...s, done: toggle(s.done, id) } })}
                >
                  {s.done.includes(id) ? <Check /> : j + 1}
                </button>
              )
            })}
          </div>
        </div>
      ))}
      <button
        className="primary"
        disabled={!s.done.length}
        onClick={() => {
          if (s.done.length === total) finish()
          else {
            pause()
            setMode('finish')
          }
        }}
      >
        Finish Workout
      </button>
      <button
        className="subtle"
        onClick={() => {
          pause()
          setMode('discard')
        }}
      >
        Discard workout
      </button>
    </>
  )
}
function EditHabits({ initial, save }: { initial: Habit[]; save: (h: Habit[]) => void }) {
  const [items, setItems] = useState(initial)
  const edit = (index: number, values: Partial<Habit>) =>
    setItems(items.map((h, i) => (i === index ? { ...h, ...values } : h)))
  const icons = ['water', 'protein', 'moon', 'star', 'flame', 'target']
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        save(items.map((h) => ({ ...h, name: h.name.trim() })))
      }}
    >
      <p>Tap an icon to change it. Each habit is worth 10 XP a day.</p>
      {items.map((h, i) => (
        <div className="row inputs" key={h.id}>
          <button
            type="button"
            aria-label="Change icon"
            onClick={() => edit(i, { icon: icons[(icons.indexOf(h.icon) + 1) % icons.length] })}
          >
            <HabitIcon id={h.icon} />
          </button>
          <input
            aria-label={'Habit ' + (i + 1)}
            placeholder="Habit name"
            maxLength={48}
            value={h.name}
            onChange={(e) => edit(i, { name: e.target.value })}
            required
          />
          <button
            type="button"
            aria-label={'Remove ' + h.name}
            onClick={() => setItems(items.filter((t) => t !== h))}
          >
            <Trash2 />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="textBtn add"
        onClick={() => setItems([...items, { id: uid(), name: '', icon: 'star' }])}
      >
        <Plus />
        Add habit
      </button>
      <button className="primary" disabled={items.some((h) => !h.name.trim())}>
        Save Habits
      </button>
    </form>
  )
}
function WorkoutEditor({
  existing,
  save,
  remove,
}: {
  existing?: Workout
  save: (w: Workout) => void
  remove: (id: string) => void
}) {
  const [moves, setMoves] = useState(
    () =>
      existing?.moves.map((m) => ({ ...m, id: uid() })) ?? [{ id: uid(), name: '', sets: 3, reps: 10 }],
  )
  const [confirm, setConfirm] = useState(false)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        const field = (id: string) => String(form.get(id)).trim()
        save({
          id: existing?.id ?? uid(),
          name: field('name'),
          minutes: Number(field('minutes')),
          moves: moves.map(({ id }) => ({
            name: field(id),
            sets: Number(field(id + 'sets')),
            reps: field(id + 'reps').includes('-')
              ? field(id + 'reps').replace('-', '–')
              : Number(field(id + 'reps')),
            perSide: form.has(id + 'side'),
          })),
        })
      }}
    >
      <div className="inputs">
        <label>
          Workout name
          <input name="name" defaultValue={existing?.name} maxLength={32} pattern=".*\S.*" required />
        </label>
        <label>
          Minutes
          <input
            type="number"
            name="minutes"
            min="1"
            max="600"
            defaultValue={existing?.minutes ?? 30}
            required
          />
        </label>
      </div>
      {moves.map(({ id, name, sets, reps, perSide }) => (
        <div className="exerciseFields" key={id}>
          <div className="inputs fields">
            <label>
              Exercise
              <input name={id} defaultValue={name} maxLength={40} pattern=".*\S.*" required />
            </label>
            <label>
              Sets
              <input name={id + 'sets'} type="number" min="1" max="12" defaultValue={sets} required />
            </label>
            <label>
              Reps
              <input
                name={id + 'reps'}
                pattern="[1-9][0-9]{0,2}(-[1-9][0-9]{0,2})?"
                title="Enter a number or a range like 8-12"
                defaultValue={String(reps).replace('–', '-')}
                required
                onChange={(event) => {
                  const [min, max] = event.target.value.split('-').map(Number)
                  event.target.setCustomValidity(
                    max && max < min ? 'The upper limit must be at least the lower limit.' : '',
                  )
                }}
              />
            </label>
            <button
              type="button"
              aria-label="Remove exercise"
              disabled={moves.length === 1}
              onClick={() => setMoves(moves.filter((m) => m.id !== id))}
            >
              <Trash2 />
            </button>
          </div>
          <label className="sideOption">
            <input type="checkbox" name={id + 'side'} defaultChecked={perSide} />
            Per side
          </label>
        </div>
      ))}
      <button
        className="textBtn add"
        type="button"
        onClick={() => setMoves([...moves, { id: uid(), name: '', sets: 3, reps: 10 }])}
      >
        <Plus />
        Add exercise
      </button>
      <button className="primary">Save Workout</button>
      {existing &&
        (confirm ? (
          <>
            <p>
              Remove this routine from the library and schedule? Your past and active sessions will stay
              intact.
            </p>
            <div className="actions">
              <button className="secondary" type="button" onClick={() => setConfirm(false)}>
                Cancel
              </button>
              <button className="danger" type="button" onClick={() => remove(existing.id)}>
                Remove
              </button>
            </div>
          </>
        ) : (
          <button className="subtle" type="button" onClick={() => setConfirm(true)}>
            Remove workout
          </button>
        ))}
    </form>
  )
}
