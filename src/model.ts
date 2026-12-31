import { prepareSplit, splits } from './splits.ts'
import type { RoutineMetadata } from './routineLibrary.ts'
import type { BodyMeasurement } from './bodyMeasurements.ts'
import type { Preferences } from './preferences.ts'
import type { PracticePlan } from './calisthenics.ts'
import type { FitnessProfile, FoodEntry } from './fitnessGoals.ts'

export type TrackingKind = 'strength' | 'duration' | 'distance'
export type SetKind = 'normal' | 'warmup' | 'failure' | 'drop'
export type Exercise = {
  name: string; sets: number; reps: number | string; perSide?: boolean; seconds?: number
  tracking?: TrackingKind; superset?: string; restSeconds?: number
}
export const repLabel = (move: Exercise) =>
  (move.tracking === 'distance' ? 'distance / time' : move.seconds ? move.seconds + ' sec' : move.tracking === 'duration' ? 'duration' : move.reps + ' reps') + (move.perSide ? ' per side' : '')
export type Workout = { id: string; name: string; minutes: number; moves: Exercise[] }
export type Shared = { room: string; session: string }
export type SetRecord = { reps?: number; kg?: number; type?: SetKind; rpe?: number; seconds?: number; distanceKm?: number }
export type SetInterval = { id: string; started: number; until: number }
type WorkoutDetails = { sets?: Record<string, SetRecord>; notes?: Record<number, string>; workoutNote?: string }
export type Active = WorkoutDetails & {
  workout: Workout; done: string[]; start: number | null; elapsed: number; shared?: Shared; restUntil?: number; restSeconds?: number; interval?: SetInterval
}
export type Log = WorkoutDetails & { id: string; day: string; workout: Workout; seconds: number; done: string[] }

export const MAX_EXERCISE_SETS = 12
export function remapSetIdAfterRemoval(id: string, exerciseIndex: number, setIndex: number) {
  const prefix = exerciseIndex + '-'
  if (!id.startsWith(prefix)) return id
  const index = Number(id.slice(prefix.length))
  if (!Number.isInteger(index) || index < setIndex) return id
  return index === setIndex ? undefined : prefix + (index - 1)
}

export function addWorkoutSet(active: Active, exerciseIndex: number): Active {
  const exercise = active.workout.moves[exerciseIndex]
  if (active.shared || !exercise || exercise.sets >= MAX_EXERCISE_SETS) return active
  const moves = active.workout.moves.map((move, index) => index === exerciseIndex
    ? { ...move, sets: move.sets + 1 } : move)
  return { ...active, workout: { ...active.workout, moves } }
}

export function removeWorkoutSet(active: Active, exerciseIndex: number, setIndex: number): Active {
  const exercise = active.workout.moves[exerciseIndex]
  if (active.shared || !exercise || exercise.sets <= 1 || !Number.isInteger(setIndex) ||
    setIndex < 0 || setIndex >= exercise.sets || active.done.includes(exerciseIndex + '-' + setIndex)) return active
  const moves = active.workout.moves.map((move, index) => index === exerciseIndex
    ? { ...move, sets: move.sets - 1 } : move)
  const remap = (id: string) => remapSetIdAfterRemoval(id, exerciseIndex, setIndex)
  const done = active.done.flatMap((id) => { const next = remap(id); return next === undefined ? [] : [next] })
  const sets = active.sets && Object.fromEntries(Object.entries(active.sets).flatMap(([id, record]) => {
    const next = remap(id)
    return next === undefined ? [] : [[next, record]]
  }))
  const timerId = active.interval && remap(active.interval.id)
  return { ...active, workout: { ...active.workout, moves }, done, sets,
    ...(active.interval && { interval: timerId === undefined ? undefined : { ...active.interval, id: timerId } }) }
}

export function trainingVolume(log: Log) {
  return log.workout.moves.reduce((total, move, i) =>
    total + Array.from({ length: move.sets }, (_, j) => i + '-' + j).reduce((sum, id) => {
      const set = log.sets?.[id]
      if (!set || !log.done.includes(id)) return sum
      return sum + (set.reps ?? 0) * (set.kg ?? 0) * (move.perSide ? 2 : 1)
    }, 0), 0)
}

export function previousExercise(logs: Log[], name: string) {
  const key = name.trim().toLowerCase()
  for (const log of logs) {
    const index = log.workout.moves.findIndex((move) => move.name.trim().toLowerCase() === key)
    if (index >= 0 && log.done.some((id) => id.startsWith(index + '-') && log.sets?.[id])) {
      return { log, index }
    }
  }
}
export type Habit = { id: string; name: string; icon: string }
export type FocusHabit = {
  id: string
  name: string
  alternative: string
  goal: number
  created: number
  finished?: string
  days: Record<string, boolean>
}
export type Data = RoutineMetadata & {
  librarySyncVersion?: 1
  practice?: PracticePlan
  fitness?: FitnessProfile
  foods?: FoodEntry[]
  name: string
  goal: number
  avatar: number
  photo?: string
  workouts: Workout[]
  plan: string[]
  swaps: Record<string, string>
  habits: Habit[]
  focus?: FocusHabit[]
  checks: Record<string, string[]>
  logs: Log[]
  measurements?: BodyMeasurement[]
  preferences?: Preferences
  onboardingSeen?: boolean
  active?: Active
  sessionUpdate?: Shared & { done: string[]; status: 'finished' | 'left' }
}
export const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export function dateKey(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
export const dateOf = (key: string) => new Date(key + 'T12:00:00')
export function shift(key: string, n: number) {
  const d = dateOf(key)
  d.setDate(d.getDate() + n)
  return dateKey(d)
}
export const weekday = (key: string) => (dateOf(key).getDay() + 6) % 7
export function focusStats(habit: FocusHabit, today: string) {
  const end = habit.finished ?? today
  const avoided = Object.keys(habit.days).filter((day) => day <= end && habit.days[day]).length
  let cursor = habit.days[end] === undefined ? shift(end, -1) : end
  let streak = 0
  while (habit.days[cursor]) {
    streak++
    cursor = shift(cursor, -1)
  }
  return { avoided, streak }
}
export const weekOf = (key: string) => Array.from({ length: 7 }, (_, i) => shift(key, i - weekday(key)))
export const showDate = (
  key: string,
  options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' },
) => dateOf(key).toLocaleDateString('en-US', options)
export function duration(seconds: number) {
  const mins = Math.floor(seconds / 60)
  return [...(mins >= 60 ? [Math.floor(mins / 60)] : []), mins % 60, seconds % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}
export const totalSets = (w: Workout) => w.moves.reduce((s, m) => s + m.sets, 0)
export const elapsedMs = (s: Active, now = Date.now()) =>
  s.elapsed + (s.start === null ? 0 : Math.max(0, now - s.start))
export const findWorkout = (data: Data, id: string) => data.workouts.find((w) => w.id === id)
export function planned(data: Data, key: string) {
  return findWorkout(data, data.swaps[key] ?? data.plan[weekday(key)])
}
// Android needs only dates and flags to decide whether to remind the user.
export function reminderPlan(data: Data, today: string) {
  const focus = data.focus?.find((habit) => !habit.finished)
  return {
    week: data.plan.map((id) => !!findWorkout(data, id)),
    swaps: Object.fromEntries(Object.keys(data.swaps)
      .filter((day) => day >= today)
      .map((day) => [day, !!planned(data, day)])),
    workoutDone: data.logs.some((log) => log.day === today) ? today : '',
    habitActive: !!focus,
    habitDone: focus?.days[today] !== undefined ? today : '',
  }
}
export function stats(data: Data, today: string) {
  const dates = new Set(data.logs.map((l) => l.day))
  const weekly = weekOf(today).filter((day) => dates.has(day)).length
  let streak = 0
  let cursor = dates.has(today) ? today : shift(today, -1)
  while (dates.has(cursor)) {
    streak++
    cursor = shift(cursor, -1)
  }
  const xp =
    data.logs.length * 100 + Object.values(data.checks).reduce((n, list) => n + list.length * 10, 0)
  return { weekly, streak, xp, level: Math.floor(xp / 500) + 1 }
}
export function toggle(list: string[], id: string) {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id]
}
export const storeKey = 'gymquest-v1'
export const uid = () =>
  crypto.randomUUID?.() ?? Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
function workout(id: string, name: string, minutes: number, moves: [string, number, number][]): Workout {
  return { id, name, minutes, moves: moves.map(([name, sets, reps]) => ({ name, sets, reps })) }
}
export function initial(today: string): Data {
  const starter = prepareSplit(splits[0], [])
  return {
    name: 'Athlete',
    avatar: 0,
    goal: starter.goal,
    workouts: [
      ...starter.workouts,
      workout('upper', 'Upper Body', 45, [
        ['Bench Press', 3, 10],
        ['Lat Pulldown', 3, 10],
        ['Shoulder Press', 3, 10],
        ['Seated Cable Row', 3, 12],
        ['Bicep Curl', 3, 12],
        ['Tricep Pushdown', 3, 12],
      ]),
      workout('lower', 'Lower Body', 40, [
        ['Squat', 3, 10],
        ['Romanian Deadlift', 3, 10],
        ['Leg Press', 3, 12],
        ['Leg Curl', 3, 12],
        ['Calf Raise', 3, 15],
      ]),
      workout('push', 'Push Day', 35, [
        ['Incline Dumbbell Press', 3, 10],
        ['Chest Fly', 3, 12],
        ['Overhead Press', 3, 10],
        ['Lateral Raise', 3, 12],
        ['Tricep Extension', 3, 12],
      ]),
      workout('pull', 'Pull Day', 35, [
        ['Pull-up', 3, 8],
        ['Dumbbell Row', 3, 10],
        ['Face Pull', 3, 12],
        ['Hammer Curl', 3, 12],
      ]),
      workout('full', 'Full Body', 30, [
        ['Goblet Squat', 3, 10],
        ['Push-up', 3, 10],
        ['Dumbbell Row', 3, 10],
        ['Glute Bridge', 3, 12],
      ]),
      workout('core', 'Core', 15, [
        ['Dead Bug', 2, 10],
        ['Bicycle Crunch', 2, 12],
        ['Reverse Crunch', 2, 10],
      ]),
    ],
    plan: dayNames.map((_, i) => starter.plan[(i - weekday(today) + 7) % 7]),
    swaps: {},
    habits: [
      { id: 'water', icon: 'water', name: 'Drink 2L of water' },
      { id: 'protein', icon: 'protein', name: 'Hit protein goal' },
      { id: 'sleep', icon: 'moon', name: 'Sleep 8 hours' },
    ],
    checks: {},
    logs: [],
  }
}
