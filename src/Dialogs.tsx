import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeftRight,
  Check,
  CircleCheck,
  Clock3,
  ChevronLeft, ChevronRight, Trophy, Sparkles,
  Dumbbell,
  Moon,
  Pause,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import type { Active, Data, Habit, Log, SetKind, SetRecord, TrackingKind, Workout } from './model'
import { confirmSetFeedback } from './interactionFeedback'
import { addWorkoutSet, dayNames, duration, elapsedMs, MAX_EXERCISE_SETS, planned, previousExercise, removeWorkoutSet, repLabel, showDate, totalSets, trainingVolume, uid } from './model'
import { prepareSplit, splits } from './splits'
import { HabitIcon } from './Icons'
import { ProfilePicture } from './ProfilePicture'
import { ExerciseMedia } from './ExerciseMedia'
import { ExercisePicker } from './ExercisePicker'
import type { LibraryExercise, RoutineMove } from './routineLibrary'
import { ShareWorkout } from './Athletes'
import { TrainingTogether } from './Friends'
import { privateName } from './privateCache'
import type { Social } from './useSocial'
import { FocusPanel } from './FocusHabit'
import { ChallengeButton, ChallengePanel, type Challenges } from './Challenges'
import { changeTrackingKind, compactPreviousSet, completedSet, describeSet, exerciseHasCompleted, exerciseHasDraft,
  hasSetData, MAX_DISTANCE_KM, MAX_SET_SECONDS, reorderExercise, replaceExercise, sessionLog,
  quickStrengthSet, logQuickStrengthSet, undoQuickStrengthSet, type QuickSetUndo, type QuickStrengthSet,
  SET_TYPES, setKindLabel, supersetNext, toggleSuperset, trackingKind, validRest } from './tracking'
import './tracking.css'
import { usePreferences } from './PreferencesPanel'
import { kgToDisplay, displayToKg, kmToDisplay, displayToKm, roundedDisplay, formatWeight } from './preferences'
import { newPersonalRecords } from './analytics'
import { duplicateRoutine } from './routineLibrary'
import { findPractice, needsCoach } from './calisthenics'
import { PracticeGuide } from './SkillTraining'
import { MobilityGuide } from './MobilityGuide'
import { completedWorkout } from './mobility'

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
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileError, setProfileError] = useState(false)
  const [goal, setGoal] = useState(data.goal)
  const [draft, setDraft] = useState({ plan: data.plan, workouts: data.workouts, goal: data.goal })
  const [split, setSplit] = useState('')
  const save = (change: Partial<Data>) => {
    update(change)
    close()
  }
  const day = 'day' in p ? p.day : today
  const w = p.kind === 'preview' ? p.workout : planned(data, day)
  const practice = w && findPractice(w.id)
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
            onSubmit={async (e) => {
              e.preventDefault()
              if (!name.trim() || readingPhoto || savingProfile) return
              const safe = privateName(name, props.email)
              setProfileError(false)
              setSavingProfile(true)
              try {
                if (props.social.userId) await props.social.saveProfile(safe, avatar, photo)
                save({ name: safe, avatar, photo })
              } catch {
                setProfileError(true)
              } finally {
                setSavingProfile(false)
              }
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
            {props.email && <p>Saving shares your display name and photo with accepted friends. An email username is replaced with Athlete.</p>}
            {props.email && <p className="accountEmail">{props.email}</p>}
            <p>
              {props.email
                ? 'Workout history and habits sync with your account. Active workouts and plans stay on this device.'
                : 'Your workouts and progress are saved on this device.'}
            </p>
            {profileError && <p role="alert">Could not save your profile. Check your connection and try again.</p>}
            <button className="primary" disabled={!name.trim() || readingPhoto || savingProfile}>
              {savingProfile ? 'Saving…' : 'Save Profile'}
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
            <button className="primary" onClick={() => {
              // The dialog's draft may predate a cloud refresh. Preserve
              // remote additions/edits, adding only the selected split templates.
              const workouts = split ? prepareSplit(splits[Number(split)], data.workouts).workouts : data.workouts
              save({ workouts, plan: draft.plan.map(id => workouts.some(w=>w.id===id)?id:''), goal: draft.goal })
            }}>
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
            logs={data.logs}
            customExercises={data.customExercises}
            saveCustom={customExercises=>update({customExercises})}
            save={(workout) => {
              const exists = data.workouts.some(item=>item.id===workout.id)
              // If another device removed this routine while the editor was
              // open, an explicit save keeps the edit under a new ID.
              const saved = p.existing && !exists ? {...workout,id:uid()} : workout
              const workouts = exists
                ? data.workouts.map(item=>item.id===saved.id?saved:item)
                : [saved,...data.workouts]
              update({ workouts })
              open({ kind: 'preview', workout:saved })
            }}
            remove={(id) =>
              save({
                workouts: data.workouts.filter((w) => w.id !== id),
                routineAssignments:Object.fromEntries(Object.entries(data.routineAssignments??{}).filter(([workoutId])=>workoutId!==id)),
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
                {!data.active && (p.kind === 'preview' || today === day) && <MobilityGuide key={w.id} workout={w} phase="warmup" custom={data.customExercises}/>}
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
                {practice ? <>
                  <p>Warm up first. Stop if anything hurts or your form breaks down.</p>
                  {practice.skill && needsCoach(practice.skill, practice.stages[0]) &&
                    <p>Use a qualified coach and appropriate spotting. Review the readiness checklist before practising.</p>}
                  {practice.stages.map(stage => <div key={stage.id}>
                    <PracticeGuide stage={stage} />
                  </div>)}
                </> : <Moves workout={w} />}
              </>
            ) : (
              <p>No workout planned.</p>
            )}
            {p.kind === 'preview' && !practice && (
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
            log={data.logs.find(l=>l.id===p.log.id)??p.log}
            recordsBefore={data.logs.slice(Math.max(0,data.logs.findIndex(l=>l.id===p.log.id)+1))}
            saveNote={(note)=>update({logs:data.logs.map(l=>l.id===p.log.id?{...l,workoutNote:note}:l)})}
            saveRoutine={()=>update({workouts:[duplicateRoutine(p.log.workout,uid),...data.workouts]})}
            custom={data.customExercises}
            signedIn={!!props.social.userId}
            close={close}
            remove={() => save({ logs: data.logs.filter((l) => l.id !== p.log.id) })}
          />
        )}
      </div>
    </dialog>
  )
}
function ExerciseHeading({ name, reps }: { name: string; reps: string }) {
  return <ExerciseMedia name={name} title={<div><b>{name}</b><small>{reps}</small></div>}/>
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
function Summary({ log, close, remove, signedIn, recordsBefore, saveNote, saveRoutine, custom }: { custom?: LibraryExercise[]; log: Log; close: () => void; remove: () => void; signedIn: boolean; recordsBefore:Log[]; saveNote:(note:string)=>void; saveRoutine:()=>void }) {
  const preferences = usePreferences()
  const [confirm, setConfirm] = useState(false)
  const [editing,setEditing]=useState(false)
  const [note,setNote]=useState(log.workoutNote??'')
  const [savedRoutine,setSavedRoutine]=useState(false)
  const records=newPersonalRecords(log,recordsBefore)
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
      {log.done.length>0 && <MobilityGuide key={log.id} workout={completedWorkout(log)} phase="cooldown" custom={custom}/>}
      {trainingVolume(log) > 0 && <p>Volume · {formatWeight(trainingVolume(log), preferences.weightUnit)}</p>}
      {records.length>0&&<section className="recordCelebration" aria-label="Workout achievements">
        <div className="recordCelebrationHeading"><div className="recordMedal"><Trophy aria-hidden="true"/><Sparkles aria-hidden="true"/></div><div><small>MILESTONE</small><h3>{records.length===1?'New personal record':'New personal records'}</h3><p>{records.length} recorded best{records.length===1?'':'s'} in this workout.</p></div></div>
        {records.map(r=><div className="recordAchievement" key={r.name+r.type}><b>{r.name}</b><span>{r.type==='weight'?'Best recorded load':'Estimated 1RM'} · {formatWeight(r.value,preferences.weightUnit)}</span></div>)}</section>}
      {log.workoutNote && <p className="workoutNote"><b>Workout note:</b> {log.workoutNote}</p>}
      {editing?<div><label>Workout note<textarea value={note} maxLength={500} rows={3} onChange={e=>setNote(e.target.value)}/></label><div className="actions"><button className="secondary" onClick={()=>setEditing(false)}>Cancel</button><button className="primary" onClick={()=>{saveNote(note.trim());setEditing(false)}}>Save note</button></div></div>:<button className="textBtn" onClick={()=>{setNote(log.workoutNote??'');setEditing(true)}}>{log.workoutNote?'Edit workout note':'Add workout note'}</button>}
      {!findPractice(log.workout.id) && <button className="secondary" disabled={savedRoutine||log.workout.moves.length===0} onClick={()=>{saveRoutine();setSavedRoutine(true)}}>{savedRoutine?'Routine saved':'Save as new routine'}</button>}
      <Moves workout={log.workout} done={log.done} />
      {log.workout.moves.map((move, i) => {
        const entries = log.done.filter((id) => id.startsWith(i + '-') && log.sets?.[id])
        const note = log.notes?.[i]
        if (!entries.length && !note) return null
        return <section key={i}><h3>{move.name}</h3>
          {note && <p>{note}</p>}
          {entries.map((id) => {
            const set = log.sets![id]
            return <p key={id}>Set {Number(id.split('-')[1]) + 1}
              {describeSet(set, preferences) && ' · ' + describeSet(set, preferences)}
            </p>
          })}
        </section>
      })}
      {signedIn && <ShareWorkout key={log.id} id={log.id} />}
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

// Keep canonical sibling values visible after editing a suggested set, without
// remounting the field under the user's thumb or resetting an in-progress number.
function SetMetricInput({value, ...props}: Omit<React.InputHTMLAttributes<HTMLInputElement>,'value'|'defaultValue'> & {value?: number}) {
  const ref=useRef<HTMLInputElement>(null)
  useEffect(()=>{
    const field=ref.current
    if(field&&document.activeElement!==field) field.value=value==null?'':String(value)
  },[value])
  return <input {...props} ref={ref} defaultValue={value}/>
}

function Session({ active: s, update, data, today, open, close, social }: Props & { active: Active }) {
  const [now, setNow] = useState(Date.now)
  const [quickUndo, setQuickUndo] = useState<QuickSetUndo>()
  const lastQuickTap = useRef(0)
  const [mode, setMode] = useState<'track' | 'finish' | 'discard'>('track')
  const [picker, setPicker] = useState(!s.workout.moves.length)
  const [replaceIndex, setReplaceIndex] = useState<number>()
  const [setRevision, setSetRevision] = useState<Record<number, number>>({})
  const [moveRevision, setMoveRevision] = useState(0)
  const [allExercises,setAllExercises]=useState(false)
  const [focusIndex,setFocusIndex]=useState(()=>{
    const i=s.workout.moves.findIndex((move,index)=>Array.from({length:move.sets},(_,j)=>index+'-'+j).some(id=>!s.done.includes(id)))
    return i<0?0:i
  })
  const currentIndex=Math.min(focusIndex,Math.max(0,s.workout.moves.length-1))
  const [dragging, setDragging] = useState<number>()
  const [dragTarget, setDragTarget] = useState<number>()
  const dropIndex = (x: number, y: number) => {
    const element = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-tracking-exercise]')
    const value = element?.dataset.trackingExercise
    return value === undefined ? undefined : Number(value)
  }
  const revise = (index: number) => setSetRevision((before) => ({ ...before, [index]: (before[index] ?? 0) + 1 }))
  const preferences = usePreferences()
  const restSeconds = s.restSeconds ?? preferences.restSeconds
  const interval = s.interval
  function removeSet(exerciseIndex: number, setIndex: number) {
    const id = exerciseIndex + '-' + setIndex
    const next = removeWorkoutSet(s, exerciseIndex, setIndex)
    if (next === s) return
    if ((hasSetData(s.sets?.[id]) || interval?.id === id) && !window.confirm('Remove this unfinished set and its entered values?')) return
    setQuickUndo(undefined)
    revise(exerciseIndex)
    update({ active: next })
  }
  function reorder(from: number, to: number) {
    const reordered = reorderExercise(s, from, to)
    if (reordered === s) return
    setQuickUndo(undefined)
    setReplaceIndex(undefined)
    setMoveRevision((revision) => revision + 1)
    if(!allExercises)setFocusIndex(to)
    update({ active: reordered })
  }
  function measure(index: number, kind: TrackingKind) {
    if (trackingKind(s.workout.moves[index]) === kind) return
    if (exerciseHasDraft(s, index) && !window.confirm('Change measurement? Draft set values for this exercise will be cleared; exercise notes and effort ratings are preserved.')) return
    const next = changeTrackingKind(s, index, kind)
    if (next !== s) {
      revise(index)
      update({ active: next })
    }
  }
  function editSet(id: string, patch: Partial<SetRecord>) {
    update({ active: { ...s, sets: { ...s.sets, [id]: { ...s.sets?.[id], ...patch } } } })
  }
  useEffect(() => {
    if (s.start === null && !s.restUntil && !interval) return
    const id = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [s.start, s.restUntil, interval])
  const seconds = Math.floor(elapsedMs(s, now) / 1000)
  const rest = Math.max(0, Math.ceil(((s.restUntil ?? 0) - now) / 1000))
  const intervalLeft = interval ? Math.max(0, Math.ceil((interval.until - now) / 1000)) : 0
  function pause() {
    update({ active: { ...s, elapsed: elapsedMs(s), start: null } })
  }
  function finish() {
    const log = sessionLog(s, today, uid())
    update({
      active: undefined, logs: [log, ...data.logs],
      ...(s.shared && { sessionUpdate: { ...s.shared, done: s.done, status: 'finished' } }),
    })
    open({ kind: 'log', log })
  }
  const total = totalSets(s.workout)
  const practice = findPractice(s.workout.id)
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
  const restChoices = [0, 15, 30, 45, 60, 90, 120, 150, 180, 240, 300, 600]
  const quick = !allExercises ? quickStrengthSet(s, currentIndex, data.logs) : undefined
  function quickLog(candidate: QuickStrengthSet) {
    const at = Date.now()
    if (at - lastQuickTap.current < 650) return
    const row = document.querySelector('[data-set-id="' + candidate.id + '"]')
    const invalid = row && [...row.querySelectorAll('input')].find(input => !input.validity.valid)
    if (invalid) {
      const details = invalid.closest('details')
      if (details) details.open = true
      invalid.reportValidity()
      return
    }
    const base = {...s, restSeconds}
    const next = logQuickStrengthSet(base, candidate, data.logs, at)
    if (next === base) return
    lastQuickTap.current = at
    setNow(at)
    setQuickUndo({id:candidate.id, prior:s.sets?.[candidate.id], recorded:next.sets![candidate.id],
      restBefore:s.restUntil, restAfter:next.restUntil})
    revise(Number(candidate.id.split('-')[0]))
    update({active:next})
    confirmSetFeedback(preferences.haptics)
  }
  const nextInSuperset = s.done.length ? supersetNext(s, s.done.at(-1)!) : undefined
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
      <details className="session-options">
        <summary>Workout options</summary>
        {!s.done.length && <MobilityGuide workout={s.workout} phase="warmup" custom={data.customExercises}/>}
        {!!s.workout.moves.length&&<label>Default rest between sets
          <select value={restSeconds} onChange={(event) => {
            const value = Number(event.target.value)
            if (validRest(value)) update({ active: { ...s, restSeconds: value } })
          }}>
            {restChoices.map((value) => <option key={value} value={value}>{value ? value + ' sec' : 'Off'}</option>)}
          </select>
        </label>}
        <label>Workout note (optional)
        <textarea maxLength={500} rows={2} value={s.workoutNote ?? ''}
          onChange={(event) => update({ active: { ...s, workoutNote: event.target.value } })} />
      </label>
      </details>
      <p>Tap each set when you finish it. {s.done.length} of {total} complete.</p>
      {s.shared && <small>Exercise order and set counts are fixed in a shared workout so friends stay in sync.</small>}
      {s.workout.moves.length>0&&<section className="session-navigation" aria-label="Workout exercise navigation">
        <div className="session-navigation-top"><b>{allExercises?s.workout.moves.length+' exercises':'Exercise '+(currentIndex+1)+' of '+s.workout.moves.length}</b><button type="button" className="textBtn" onClick={()=>setAllExercises(v=>!v)}>{allExercises?'Focus view':'Show all exercises'}</button></div>
        {!allExercises&&<>
          <label><span className="focusOnlySr">Jump to exercise</span><select aria-label="Jump to exercise" value={currentIndex} onChange={event=>{setFocusIndex(Number(event.target.value));setReplaceIndex(undefined)}}>
            {s.workout.moves.map((move,i)=><option key={i} value={i}>{i+1}. {move.name} ({s.done.filter(id=>id.startsWith(i+'-')).length}/{move.sets})</option>)}
          </select></label>

        </>}
      </section>}
      <div key={moveRevision}>
      {s.workout.moves.map((m, i) => {
        if(!allExercises&&i!==currentIndex)return null
        const previous = previousExercise(data.logs, m.name)
        const kind = trackingKind(m)
        const canReplace = !s.shared && !exerciseHasCompleted(s, i)
        const supersetNames = m.superset ? s.workout.moves.filter((move, index) => index !== i && move.superset === m.superset).map((move) => move.name) : []
        const setFields: { field: 'kg'|'reps'|'seconds'|'distanceKm'; label: string; min: number; max: number; step: string|number }[] =
          kind === 'strength' ? [{field:'kg',label:'Weight ('+preferences.weightUnit+')',min:0,max:kgToDisplay(999,preferences.weightUnit),step:'any'}, {field:'reps',label:'Reps',min:1,max:999,step:1}]
          : kind === 'duration' ? [{field:'seconds',label:'Actual seconds',min:1,max:MAX_SET_SECONDS,step:1}]
          : [{field:'distanceKm',label:'Distance ('+preferences.distanceUnit+')',min:0,max:kmToDisplay(MAX_DISTANCE_KM,preferences.distanceUnit),step:'any'}, {field:'seconds',label:'Actual seconds',min:1,max:MAX_SET_SECONDS,step:1}]
        return (
        <div key={i} data-tracking-exercise={i} className={'move trackingMove' +
          (dragging === i ? ' isDragging' : '') + (dragTarget === i && dragging !== i ? ' isDragTarget' : '')}>
          <div className="trackingExerciseHeading">
            <ExerciseHeading name={m.name} reps={repLabel(m) + (m.perSide ? '' : ' per set')} />
            {allExercises && !s.shared && s.workout.moves.length > 1 && <button className="secondary dragExercise" type="button"
              aria-label={'Drag ' + m.name + ' to reorder, or use arrow keys'}
              title="Drag to reorder"
              onPointerDown={(event) => {
                if (event.button !== 0) return
                event.currentTarget.setPointerCapture(event.pointerId)
                setDragging(i); setDragTarget(i)
              }}
              onPointerMove={(event) => {
                if (dragging !== i) return
                setDragTarget(dropIndex(event.clientX, event.clientY))
              }}
              onPointerUp={(event) => {
                if (dragging !== i) return
                const target = dropIndex(event.clientX, event.clientY)
                setDragging(undefined); setDragTarget(undefined)
                if (target !== undefined) reorder(i, target)
              }}
              onPointerCancel={() => { setDragging(undefined); setDragTarget(undefined) }}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
                event.preventDefault()
                reorder(i, i + (event.key === 'ArrowUp' ? -1 : 1))
              }}><span aria-hidden="true">↕</span></button>}
          </div>
          {supersetNames.length > 0 && <small className="trainingHint">Superset with {supersetNames.join(', ')}</small>}
          {practice && <small>{kind === 'duration' ? 'Enter your actual hold time or use the timer.' :
            'Record actual reps. Leave weight blank for bodyweight, or enter added load only.'}</small>}
          <div className={"setRows workoutSetTable "+kind} aria-label={m.name+" set table"} key={(setRevision[i] ?? 0)+':'+preferences.weightUnit+':'+preferences.distanceUnit}>
            <div className="setTableHeader" aria-hidden="true">
              <span>Set</span><span>Previous</span>
              {setFields.map(({field})=><span key={field}>{field==='kg'?preferences.weightUnit:field==='distanceKm'?preferences.distanceUnit:field==='seconds'?'Sec':'Reps'}</span>)}
              <span>Done</span>
            </div>
            {Array.from({ length: m.sets }, (_, j) => {
              const id = i + '-' + j
              const done = s.done.includes(id)
              const previousId = previous && previous.index + '-' + j
              const last = previousId && previous?.log.done.includes(previousId) ? previous.log.sets?.[previousId] : undefined
              const set = s.sets?.[id]
              const suggestion = quick?.id === id && quick.source !== 'entered' ? quick.metrics : undefined
              return (
                <div className="setRow trackingSetRow" key={id} data-complete={done} data-set-id={id}>
                  <span className="setIndex" title={'Set '+(j+1)}>{j+1}</span>
                  <span className="previousCell" title={last?describeSet(last,preferences):'No previous recorded values'}><span className="focusOnlySr">Previous set: </span>{compactPreviousSet(last,kind,preferences)}</span>
                  {setFields.map(({field,label,min,max,step}) => <label key={field} className="setValue">
                    <span className="focusOnlySr">{label}</span>
                    <SetMetricInput type="number" min={min} max={max} step={step} value={set?.[field] === undefined ? undefined : field === 'kg' ? roundedDisplay(kgToDisplay(set[field]!, preferences.weightUnit)) : field === 'distanceKm' ? roundedDisplay(kmToDisplay(set[field]!, preferences.distanceUnit)) : set[field]}
                      placeholder={field === 'kg' && suggestion?.kg != null ? String(roundedDisplay(kgToDisplay(suggestion.kg,preferences.weightUnit))) : field === 'reps' && suggestion?.reps != null ? String(suggestion.reps) : undefined}
                      aria-label={m.name + ' set ' + (j + 1) + ' ' + label}
                      onChange={(event) => {
                        const input = event.currentTarget
                        if (input.validity.badInput || !input.validity.valid) return
                        editSet(id, { ...(suggestion ?? {}), [field]: input.value === '' ? undefined : field === 'kg' ? displayToKg(input.valueAsNumber,preferences.weightUnit) : field === 'distanceKm' ? displayToKm(input.valueAsNumber,preferences.distanceUnit) : input.valueAsNumber })
                      }} />
                  </label>)}
                  <button
                    className="secondary completeSet"
                    aria-label={m.name + ' set ' + (j + 1)}
                    aria-pressed={done}
                    onClick={(event) => {
                      const inputs = event.currentTarget.parentElement?.querySelectorAll('input')
                      if (!done && inputs) {
                        const invalid = [...inputs].find((input) => !input.validity.valid)
                        if (invalid) {
                          const details = invalid.closest('details')
                          if (details) details.open = true
                          invalid.reportValidity()
                          return
                        }
                      }
                      if (!done && quick?.id === id && quick.source !== 'entered') { quickLog(quick); return }
                      setQuickUndo(undefined)
                      if (interval?.id === id) revise(i)
                      const at = Date.now()
                      setNow(at)
                      update({active: completedSet({...s, restSeconds}, id, at)})
                      if(!done)confirmSetFeedback(preferences.haptics)
                    }}
                  >
                    <Check aria-hidden="true"/>
                  </button>
                  {kind !== 'strength' && !!m.seconds && !done && <button type="button" className="secondary setInterval"
                    aria-label={'Start or repeat ' + m.name + ' set ' + (j + 1) + ' timer'}
                    onClick={() => {
                      const start = Date.now()
                      setNow(start)
                      update({ active: { ...s, interval: { id, started: start, until: start + Math.min(600, m.seconds!) * 1000 } } })
                    }}>
                    {interval?.id === id ? intervalLeft ? duration(intervalLeft) + ' · Restart' : 'Repeat interval' : 'Start ' + m.seconds + ' sec'}
                  </button>}
                  <details className="setExtras">
                    <summary>{setKindLabel(set?.type)}{set?.rpe != null ? ' · RPE ' + set.rpe : ''} · Set details</summary>
                    <div className="setDetailFields">
                      <label>Set type<select value={set?.type ?? 'normal'} onChange={(event) =>
                        editSet(id, { type: event.target.value as SetKind })}>
                        {SET_TYPES.map((type) => <option key={type.kind} value={type.kind}>{type.label}</option>)}
                      </select></label>
                      <label>RPE (1–10)
                        <input type="number" min={1} max={10} step={0.5} defaultValue={set?.rpe}
                          onChange={(event) => {
                            const input = event.currentTarget
                            if (input.validity.badInput || !input.validity.valid) return
                            editSet(id, { rpe: input.value === '' ? undefined : input.valueAsNumber })
                          }} />
                      </label>
                    </div>
                    {!s.shared&&m.sets>1&&!done&&<button type="button" className="textBtn removeSetAction" aria-label={'Remove '+m.name+' set '+(j+1)} onClick={()=>removeSet(i,j)}><Trash2/> Remove set</button>}
                    {last&&describeSet(last,preferences)&&<small className="previousSet">Last time · {describeSet(last,preferences)}</small>}
                  </details>
                </div>
              )
            })}
          </div>
          {!s.shared && <button type="button" className="textBtn" style={{ maxWidth: 'none', minHeight: 44 }}
            aria-label={'Add set to ' + m.name} disabled={m.sets >= MAX_EXERCISE_SETS}
            onClick={() => update({ active: addWorkoutSet(s, i) })}>
            <Plus /> {m.sets >= MAX_EXERCISE_SETS ? '12-set limit reached' : 'Add set'}
          </button>}
          {!s.shared && <details className="exerciseSettings">
            <summary>Exercise options</summary>
            <div className="exerciseActions">
              <button type="button" className="secondary" disabled={i === 0} aria-label={'Move ' + m.name + ' up'} onClick={() => reorder(i, i - 1)}>↑ Move up</button>
              <button type="button" className="secondary" disabled={i === s.workout.moves.length - 1} aria-label={'Move ' + m.name + ' down'} onClick={() => reorder(i, i + 1)}>↓ Move down</button>
              <button type="button" className="secondary" disabled={!canReplace} onClick={() => setReplaceIndex(replaceIndex === i ? undefined : i)}>Replace exercise</button>
              <button type="button" className="secondary" disabled={!m.superset && (!s.workout.moves[i+1] || !!s.workout.moves[i+1].superset)}
                onClick={() => update({ active: toggleSuperset(s, i, uid()) })}>{m.superset ? 'Remove superset' : 'Superset with next'}</button>
            </div>
            {!canReplace && <small>Completed sets protect this exercise from replacement or measurement changes.</small>}
            <label>Measurement
              <select value={kind} disabled={!canReplace} onChange={(event) => measure(i, event.target.value as TrackingKind)}>
                <option value="strength">Weight &amp; repetitions</option>
                <option value="duration">Duration</option>
                <option value="distance">Distance &amp; duration</option>
              </select>
            </label>
            <label>Exercise rest
              <select value={m.restSeconds ?? ''} onChange={(event) => {
                const value = event.target.value === '' ? undefined : Number(event.target.value)
                if (value !== undefined && !validRest(value)) return
                update({ active: { ...s, workout: { ...s.workout, moves: s.workout.moves.map((move, index) =>
                  index === i ? { ...move, restSeconds: value } : move) } } })
              }}>
                <option value="">Use default</option>
                {restChoices.map((value) => <option key={value} value={value}>{value ? value + ' sec' : 'Off'}</option>)}
              </select>
            </label>
          </details>}
          {replaceIndex === i && canReplace && <ExercisePicker room={1} close={() => setReplaceIndex(undefined)}
        logs={data.logs} customExercises={data.customExercises} saveCustom={customExercises=>update({customExercises})}
            guide={(name, description) => <ExerciseHeading name={name} reps={description} />}
            add={(moves) => {
              if (moves.length !== 1) return
              if (exerciseHasDraft(s, i) && !window.confirm('Replace this exercise and discard its unfinished values and notes?')) return
              const next = replaceExercise(s, i, moves[0])
              if (next !== s) { revise(i); update({ active: next }) }
              setReplaceIndex(undefined)
            }} />}
          <details className="session-options"><summary>{practice?'Assistance / exercise note':'Exercise note'}{s.notes?.[i]?' · saved':''}</summary><label>{practice ? 'Assistance, resistance or exercise note' : 'Exercise note'}
            <input maxLength={240} value={s.notes?.[i] ?? ''}
              onChange={(event) => update({ active: { ...s, notes: { ...s.notes, [i]: event.target.value } } })} />
          </label></details>
        </div>
      )})}
      </div>
      {!s.shared && (picker ? <ExercisePicker room={50 - s.workout.moves.length} close={() => setPicker(false)}
        logs={data.logs} customExercises={data.customExercises} saveCustom={customExercises=>update({customExercises})}
        guide={(name, description) => <ExerciseHeading name={name} reps={description} />}
        add={(moves) => {
          setFocusIndex(s.workout.moves.length)
          update({ active: { ...s, workout: { ...s.workout, moves: [...s.workout.moves, ...moves] } } })
          setPicker(false)
        }} /> : <button className="secondary" disabled={s.workout.moves.length >= 50} onClick={() => setPicker(true)}>
          <Plus /> Add exercises
        </button>)}
      <button className="subtle" onClick={()=>{pause();setMode('discard')}}>Discard workout</button>
      <section className="workoutDock" aria-label="Workout controls">
        {rest>0&&<div className="dockRest">
          <div><small>REST TIMER</small><span role="timer" aria-label="Rest remaining">{duration(rest)}</span></div>
          <button type="button" className="secondary" aria-label="Add 15 seconds to rest" onClick={()=>update({active:{...s,restUntil:Math.min(Date.now()+600000,(s.restUntil??Date.now())+15000)}})}>+15s</button>
          <button type="button" className="textBtn" onClick={()=>update({active:{...s,restUntil:undefined}})}>Skip</button>
        </div>}
        {nextInSuperset&&<p className="trainingHint">Superset: next, {nextInSuperset} before resting.</p>}
        {quick&&<button type="button" className="primary quickLogSet" onClick={()=>quickLog(quick)}>
          <span><Check aria-hidden="true"/> {quick.source==='last-set'?'Same as last set':quick.source==='last-session'?'Same as last workout':'Log set'} · Set {Number(quick.id.split('-')[1])+1}</span>
          <strong>{quick.metrics.kg!=null?formatWeight(quick.metrics.kg,preferences.weightUnit)+' × ':''}{quick.metrics.reps} reps</strong>
        </button>}
        {quickUndo&&<div className="quickLogUndo"><span role="status">Set logged</span><button type="button" className="textBtn" onClick={()=>{
          const next=undoQuickStrengthSet(s,quickUndo)
          if(next!==s){revise(Number(quickUndo.id.split('-')[0]));update({active:next});setNow(Date.now())}
          setQuickUndo(undefined)
        }}>Undo</button></div>}
        <div className="dockActions">
          {!allExercises&&s.workout.moves.length>1&&<button type="button" className="secondary dockPrevious" aria-label="Previous exercise" disabled={currentIndex===0} onClick={()=>{setFocusIndex(currentIndex-1);setReplaceIndex(undefined);document.querySelector('.session-navigation')?.scrollIntoView({block:'start'})}}><ChevronLeft/></button>}
          {!allExercises&&currentIndex<s.workout.moves.length-1&&<button type="button" className="primary dockNext" onClick={()=>{setFocusIndex(currentIndex+1);setReplaceIndex(undefined);document.querySelector('.session-navigation')?.scrollIntoView({block:'start'})}} aria-label="Next exercise">Next <ChevronRight/></button>}
          <button className={!allExercises&&currentIndex<s.workout.moves.length-1?'secondary dockFinish':'primary dockFinish'} aria-label="Finish Workout" disabled={!s.done.length} onClick={()=>{
            if(s.done.length===total)finish()
            else{pause();setMode('finish')}
          }}>{!allExercises&&currentIndex<s.workout.moves.length-1?'Finish':'Finish Workout'}</button>
        </div>
      </section>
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
  logs,
  customExercises,
  saveCustom,
}: {
  existing?: Workout
  logs: Log[]
  customExercises?: LibraryExercise[]
  saveCustom: (exercises: LibraryExercise[]) => void
  save: (w: Workout) => void
  remove: (id: string) => void
}) {
  const [moves, setMoves] = useState<(RoutineMove & {id: string})[]>(
    () =>
      existing?.moves.map((m) => ({ ...m, id: uid() })) ?? [],
  )
  const [confirm, setConfirm] = useState(false)
  const [picker, setPicker] = useState(false)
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
          moves: moves.map(({ id, seconds, tracking, superset, restSeconds }) => ({
            name: field(id),
            sets: Number(field(id + 'sets')),
            reps: seconds ? 1 : field(id + 'reps').includes('-')
              ? field(id + 'reps').replace('-', '–')
              : Number(field(id + 'reps')),
            perSide: form.has(id + 'side'),
            ...(seconds && { seconds: Number(field(id + 'seconds')) }),
            ...(tracking&&{tracking}),...(superset&&{superset}),...(restSeconds!==undefined&&{restSeconds}),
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
      {moves.map(({ id, name, sets, reps, perSide, seconds }) => (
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
            {seconds ? <label>Seconds
              <input name={id + 'seconds'} type="number" min="1" max="600" defaultValue={seconds} required />
            </label> : <label>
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
            </label>}
            <button
              type="button"
              aria-label="Remove exercise"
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
        disabled={moves.length >= 50}
        onClick={() => setPicker(!picker)}
      >
        <Plus />
        {picker ? 'Hide exercise library' : 'Add exercises'}
      </button>
      {picker && <ExercisePicker room={50 - moves.length} close={() => setPicker(false)}
        logs={logs} customExercises={customExercises} saveCustom={saveCustom}
        guide={(name, description) => <ExerciseHeading name={name} reps={description} />}
        add={(added) => {
          setMoves([...moves, ...added.map((item) => ({ ...item, id: uid() }))])
          setPicker(false)
        }} />}
      <button className="primary" disabled={!moves.length}>Save Workout</button>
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
