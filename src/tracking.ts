import { formatDistance, formatWeight, kgToDisplay, kmToDisplay, roundedDisplay, normalizePreferences, type Preferences } from './preferences.ts'
import type { Active, Exercise, Log, SetKind, SetRecord, TrackingKind } from './model.ts'
import { elapsedMs, toggle, previousExercise } from './model.ts'

export const SET_TYPES: { kind: SetKind; label: string }[] = [
  { kind: 'normal', label: 'Working' }, { kind: 'warmup', label: 'Warm-up' },
  { kind: 'failure', label: 'Failure' }, { kind: 'drop', label: 'Drop' },
]
export const setKindLabel = (kind: SetKind | undefined) =>
  SET_TYPES.find((item) => item.kind === kind)?.label ?? 'Working'
export const trackingKind = (move: Exercise): TrackingKind =>
  move.tracking ?? (move.seconds ? 'duration' : 'strength')
export const DEFAULT_REST = 90
export const MAX_SET_SECONDS = 86400
export const MAX_DISTANCE_KM = 1000

export function validRest(value: number) {
  return Number.isInteger(value) && value >= 0 && value <= 600
}
export function hasSetData(set: SetRecord | undefined) {
  return !!set && (set.kg != null || set.reps != null || set.seconds != null ||
    set.distanceKm != null || set.rpe != null || (set.type != null && set.type !== 'normal'))
}
function validExerciseIndex(active: Active, index: number) {
  return Number.isInteger(index) && index >= 0 && index < active.workout.moves.length
}
export function exerciseHasCompleted(active: Active, index: number) {
  return active.done.some((id) => id.startsWith(index + '-'))
}
export function exerciseHasDraft(active: Active, index: number) {
  return !!active.notes?.[index] || Object.entries(active.sets ?? {}).some(([id, set]) =>
    id.startsWith(index + '-') && hasSetData(set)) || !!active.interval?.id.startsWith(index + '-')
}
function replaceMoves(active: Active, moves: Exercise[]): Active {
  return { ...active, workout: { ...active.workout, moves } }
}
function cleanGroups(moves: Exercise[]) {
  return moves.map((move) => move.superset && !moves.some((other) => other !== move && other.superset === move.superset)
    ? { ...move, superset: undefined } : move)
}
export function reorderExercise(active: Active, from: number, to: number): Active {
  if (active.shared || !validExerciseIndex(active, from) || !validExerciseIndex(active, to) || from === to) return active
  const order = active.workout.moves.map((_, i) => i)
  order.splice(to, 0, order.splice(from, 1)[0])
  const remapIndex = (index: number) => {
    const next = order.indexOf(index)
    return next < 0 ? index : next
  }
  const remapId = (id: string) => {
    const dash = id.indexOf('-')
    return dash < 0 ? id : remapIndex(Number(id.slice(0, dash))) + id.slice(dash)
  }
  const moves = order.map((index) => active.workout.moves[index])
  return {
    ...replaceMoves(active, moves),
    done: active.done.map(remapId),
    sets: active.sets && Object.fromEntries(Object.entries(active.sets).map(([id, set]) => [remapId(id), set])),
    notes: active.notes && Object.fromEntries(Object.entries(active.notes).map(([index, note]) =>
      [remapIndex(Number(index)), note])),
    interval: active.interval && { ...active.interval, id: remapId(active.interval.id) },
  }
}
export function replaceExercise(active: Active, index: number, exercise: Exercise): Active {
  if (active.shared || !validExerciseIndex(active, index) || exerciseHasCompleted(active, index)) return active
  const prefix = index + '-'
  const old = active.workout.moves[index]
  const moves = active.workout.moves.map((move, i) => i === index
    ? { ...exercise, superset: old.superset, restSeconds: old.restSeconds } : move)
  const notes = { ...active.notes }
  delete notes[index]
  return {
    ...replaceMoves(active, moves), notes,
    sets: active.sets && Object.fromEntries(Object.entries(active.sets).filter(([id]) => !id.startsWith(prefix))),
    interval: active.interval?.id.startsWith(prefix) ? undefined : active.interval,
  }
}
export function changeTrackingKind(active: Active, index: number, kind: TrackingKind): Active {
  if (active.shared || !validExerciseIndex(active, index) || exerciseHasCompleted(active, index)) return active
  const move = active.workout.moves[index]
  if (trackingKind(move) === kind) return active
  const prefix = index + '-'
  // Changing the measurement type clears incompatible draft values and intervals.
  const sets = active.sets && Object.fromEntries(Object.entries(active.sets).map(([id, set]) =>
    id.startsWith(prefix) ? [id, { type: set.type, rpe: set.rpe }] : [id, set]))
  const moves = active.workout.moves.map((m, i) => i === index
    ? { ...m, tracking: kind, seconds: kind === 'strength' ? undefined : m.seconds } : m)
  return { ...replaceMoves(active, moves), sets,
    interval: active.interval?.id.startsWith(prefix) ? undefined : active.interval }
}
export function toggleSuperset(active: Active, index: number, id: string): Active {
  if (active.shared || !validExerciseIndex(active, index)) return active
  const moves = active.workout.moves
  const group = moves[index].superset
  if (group) return replaceMoves(active, cleanGroups(moves.map((m, i) => i === index ? { ...m, superset: undefined } : m)))
  const next = moves[index + 1]
  if (!next || next.superset || !id) return active
  return replaceMoves(active, moves.map((m, i) => i === index || i === index + 1 ? { ...m, superset: id } : m))
}
export function supersetNext(active: Active, id: string, done = active.done): string | undefined {
  const [i, j] = id.split('-').map(Number)
  const group = active.workout.moves[i]?.superset
  if (!group) return
  // Rest starts only after the corresponding set in the paired exercise is complete.
  const partner = active.workout.moves.findIndex((m, index) =>
    index !== i && m.superset === group && m.sets > j && !done.includes(index + '-' + j))
  return partner < 0 ? undefined : active.workout.moves[partner].name
}
export function completedSet(active: Active, id: string, now: number): Active {
  const [index, setIndex] = id.split('-').map(Number)
  if (!validExerciseIndex(active, index) || !Number.isInteger(setIndex) || setIndex < 0 ||
    setIndex >= active.workout.moves[index].sets || id !== index + '-' + setIndex) return active
  const wasDone = active.done.includes(id)
  const done = toggle(active.done, id)
  const next: Active = { ...active, done }
  if (active.interval?.id === id) {
    const existing = active.sets?.[id]
    if (!wasDone && existing?.seconds == null) {
      const elapsed = Math.floor((Math.min(now, active.interval.until) - active.interval.started) / 1000)
      if (elapsed > 0 && elapsed <= MAX_SET_SECONDS)
        next.sets = { ...active.sets, [id]: { ...existing, seconds: elapsed } }
    }
    next.interval = undefined
  }
  if (!wasDone) {
    const rest = active.workout.moves[index].restSeconds ?? active.restSeconds ?? DEFAULT_REST
    next.restUntil = validRest(rest) && rest > 0 && !supersetNext(active, id, done) ? now + rest * 1000 : undefined
  }
  return next
}
/** A repeat is an explicit confirmation of actual metrics, never a logged
 * routine target. Only ordinary strength sets are repeatable: do not copy
 * timers, effort, warm-ups, failures or drop sets into a working set. */
export type QuickStrengthSet = {
  id: string
  metrics: Pick<SetRecord, 'kg' | 'reps'>
  source: 'entered' | 'last-set' | 'last-session'
}

function strengthMetrics(record: SetRecord | undefined) {
  if (!record || !Number.isInteger(record.reps) || record.reps! < 1 || record.reps! > 999 ||
    (record.kg != null && (!Number.isFinite(record.kg) || record.kg < 0 || record.kg > 999))) return
  return record.kg == null ? { reps: record.reps! } : { kg: record.kg, reps: record.reps! }
}

export function quickStrengthSet(active: Active, exerciseIndex: number, logs: Log[]): QuickStrengthSet | undefined {
  const move = active.workout.moves[exerciseIndex]
  if (!move || trackingKind(move) !== 'strength') return
  const setIndex = Array.from({length: move.sets}, (_, index) => index)
    .find(index => !active.done.includes(exerciseIndex + '-' + index))
  if (setIndex == null) return
  const id = exerciseIndex + '-' + setIndex
  const entered = active.sets?.[id]
  // A present draft (even if cleared) always takes precedence over suggestions.
  if (entered) {
    const metrics = strengthMetrics(entered)
    return metrics ? { id, metrics, source: 'entered' } : undefined
  }
  for (let j = setIndex - 1; j >= 0; j--) {
    const previousId = exerciseIndex + '-' + j
    if (!active.done.includes(previousId)) continue
    const record = active.sets?.[previousId]
    if (record?.type && record.type !== 'normal') continue
    const metrics = strengthMetrics(record)
    if (metrics) return { id, metrics, source: 'last-set' }
    // Don't reach past a manually logged working set with unknown metrics.
    break
  }
  const previous = previousExercise(logs, move.name)
  if (!previous) return
  if (trackingKind(previous.log.workout.moves[previous.index]) !== 'strength') return
  const previousId = previous.index + '-' + setIndex
  const record = previous.log.done.includes(previousId) ? previous.log.sets?.[previousId] : undefined
  if (record?.type && record.type !== 'normal') return
  const metrics = strengthMetrics(record)
  if (metrics) return { id, metrics, source: 'last-session' }
}

/** Atomically write the explicitly confirmed metrics and start the existing
 * rest/superset state machine. Recompute the candidate before accepting it. */
export function logQuickStrengthSet(active: Active, candidate: QuickStrengthSet, logs: Log[], now: number): Active {
  const exerciseIndex = Number(candidate.id.split('-')[0])
  const current = quickStrengthSet(active, exerciseIndex, logs)
  if (!current || current.id !== candidate.id || current.source !== candidate.source ||
    current.metrics.kg !== candidate.metrics.kg || current.metrics.reps !== candidate.metrics.reps) return active
  const withMetrics = { ...active, sets: { ...active.sets, [current.id]: {
    ...active.sets?.[current.id], ...current.metrics,
  } } }
  return completedSet(withMetrics, current.id, now)
}

export type QuickSetUndo = { id: string; prior?: SetRecord; recorded: SetRecord; restBefore?: number; restAfter?: number }
export function undoQuickStrengthSet(active: Active, undo: QuickSetUndo): Active {
  const current = active.sets?.[undo.id]
  if (!active.done.includes(undo.id) || !current ||
    JSON.stringify(current) !== JSON.stringify(undo.recorded)) return active
  const sets = { ...active.sets }
  if (undo.prior) sets[undo.id] = undo.prior
  else delete sets[undo.id]
  return { ...active, done: active.done.filter(id => id !== undo.id), sets,
    restUntil: active.restUntil === undo.restAfter ? undo.restBefore : active.restUntil }
}

export function sessionLog(active: Active, day: string, id: string, now = Date.now()): Log {
  return {
    id, day, workout: active.workout, done: active.done,
    seconds: Math.floor(elapsedMs(active, now) / 1000), notes: active.notes, workoutNote: active.workoutNote,
    sets: Object.fromEntries(Object.entries(active.sets ?? {}).filter(([id, set]) =>
      active.done.includes(id) && hasSetData(set))),
  }
}
export function describeSet(set: SetRecord, preferences: Preferences = normalizePreferences(undefined)) {
  return [
    set.type && set.type !== 'normal' ? setKindLabel(set.type) : '',
    set.kg != null ? formatWeight(set.kg, preferences.weightUnit) : '',
    set.reps != null ? set.reps + ' reps' : '',
    set.seconds != null ? set.seconds + ' sec' : '',
    set.distanceKm != null ? formatDistance(set.distanceKm, preferences.distanceUnit) : '',
    set.rpe != null ? 'RPE ' + set.rpe : '',
  ].filter(Boolean).join(' · ')
}


/** Compact previous-set cell; only display values actually recorded for the
 * current tracking kind. Unit labels are in the table header. */
export function compactPreviousSet(set: SetRecord | undefined, kind: TrackingKind, preferences: Preferences = normalizePreferences(undefined)) {
  if(!set)return '—'
  if(kind==='strength'){
    const weight=set.kg==null?'':String(roundedDisplay(kgToDisplay(set.kg,preferences.weightUnit)))
    const reps=set.reps==null?'':String(set.reps)
    return weight&&reps?weight+' × '+reps:weight?weight+' '+preferences.weightUnit:reps?reps+' reps':'—'
  }
  const time=set.seconds==null?'':set.seconds+'s'
  if(kind==='duration')return time||'—'
  const distance=set.distanceKm==null?'':String(roundedDisplay(kmToDisplay(set.distanceKm,preferences.distanceUnit)))+' '+preferences.distanceUnit
  return [distance,time].filter(Boolean).join(' / ')||'—'
}
