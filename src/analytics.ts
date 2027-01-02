// Calculations use completed, valid set IDs from saved logs. Templates, planned
// repetitions and incomplete sets do not constitute recorded training data.
import type { Exercise, Log, SetRecord } from './model.ts'
import { dateKey, dateOf, shift } from './model.ts'

import { catalogWithCustom, exerciseKey, exerciseCatalog, type LibraryExercise } from './routineLibrary.ts'
export { exerciseKey } from './routineLibrary.ts'

export type MuscleGroup = Exclude<LibraryExercise['muscle'], 'Other'> | 'Unclassified'
// Map explicit catalog / user-selected primary muscle metadata only.
// No inference from an unfamiliar exercise name; this is a set distribution,
// not a physiological measure of muscle activation.
const defaultMuscleIndex = new Map(exerciseCatalog.map((item) => [exerciseKey(item.name), item.muscle]))
export function primaryMuscle(name: string): MuscleGroup {
  const group = defaultMuscleIndex.get(exerciseKey(name))
  return !group || group === 'Other' ? 'Unclassified' : group
}

export function isDay(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(dateOf(value).getTime()) && dateKey(dateOf(value)) === value
}

function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}
function nonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}
type AnalyticsExercise = Exercise & { tracking?: 'strength' | 'duration' | 'distance' }
type AnalyticsSetRecord = SetRecord & { type?: 'normal' | 'warmup' | 'failure' | 'drop'; seconds?: number; distanceKm?: number }
export type CompletedSet = { id: string; exercise: AnalyticsExercise; index: number; setIndex: number; record?: AnalyticsSetRecord }
function isStrength(exercise: AnalyticsExercise) {
  return exercise.tracking ? exercise.tracking === 'strength' : !exercise.seconds
}
export function completedSets(log: Log): CompletedSet[] {
  const entries: CompletedSet[] = []
  for (const id of new Set(log.done)) {
    if (typeof id !== 'string' || !/^\d+-\d+$/.test(id)) continue
    const [index, setIndex] = id.split('-').map(Number)
    // Disallow alternate identifiers such as 00-0 counting twice.
    if (id !== index + '-' + setIndex) continue
    const exercise = log.workout.moves[index]
    if (!exercise || !Number.isInteger(exercise.sets) || setIndex >= exercise.sets) continue
    entries.push({ id, exercise, index, setIndex, record: log.sets?.[id] })
  }
  return entries.sort((a, b) => a.index - b.index || a.setIndex - b.setIndex)
}

export function recordedSetVolume(set: CompletedSet): number | null {
  const { exercise, record } = set
  if (!isStrength(exercise) || !positive(record?.reps) || !nonNegative(record?.kg)) return null
  const volume = record.reps * record.kg * (exercise.perSide ? 2 : 1)
  return Number.isFinite(volume) ? volume : null
}

// Epley estimates for 2-10 reps; a completed one-rep set is the actual weight.
// Higher repetitions or absent/zero external loads do not receive an estimate.
export function estimateOneRepMax(kg: unknown, reps: unknown): number | null {
  if (!positive(kg) || !positive(reps) || !Number.isInteger(reps) || reps > 10) return null
  const estimate = reps === 1 ? kg : kg * (1 + reps / 30)
  return Number.isFinite(estimate) ? estimate : null
}

export type TrainingSummary = {
  workouts: number; days: number; seconds: number; sets: number; volume: number; volumeSets: number; totalVolume: number; totalVolumeSets: number; timedSeconds: number; distanceKm: number
}
export function trainingSummary(logs: Log[]): TrainingSummary {
  const days = new Set<string>()
  const summary: TrainingSummary = { workouts: logs.length, days: 0, seconds: 0, sets: 0, volume: 0, volumeSets: 0, totalVolume: 0, totalVolumeSets: 0, timedSeconds: 0, distanceKm: 0 }
  for (const log of logs) {
    if (isDay(log.day)) days.add(log.day)
    if (nonNegative(log.seconds)) summary.seconds += log.seconds
    const sets = completedSets(log)
    summary.sets += sets.length
    for (const set of sets) {
      if (!isStrength(set.exercise) && nonNegative(set.record?.seconds)) summary.timedSeconds += set.record.seconds
      if (set.exercise.tracking === 'distance' && nonNegative(set.record?.distanceKm)) summary.distanceKm += set.record.distanceKm
      const value = recordedSetVolume(set)
      if (value !== null) {
        summary.totalVolume += value; summary.totalVolumeSets++
        if (set.record?.type !== 'warmup') { summary.volume += value; summary.volumeSets++ }
      }
    }
  }
  summary.days = days.size
  return summary
}

export type Metric = 'workouts' | 'sets' | 'minutes' | 'volume'
export const metricLabels: Record<Metric, string> = { workouts: 'Workouts', sets: 'Sets', minutes: 'Minutes', volume: 'Work volume (kg)' }
export function metricValue(summary: TrainingSummary, metric: Metric): number {
  return metric === 'minutes' ? summary.seconds / 60 : summary[metric]
}

export type ChartPoint = { label: string; value: number; detail: string }
export function logsInRange(logs: Log[], from: string, through: string) {
  return logs.filter((log) => isDay(log.day) && log.day >= from && log.day <= through)
}

const shortDay = (day: string) => dateOf(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
export function periodTimeline(logs: Log[], through: string, days: number, metric: Metric): ChartPoint[] {
  if (!isDay(through) || !Number.isInteger(days) || days < 1 || days > 366) return []
  const size = days <= 7 ? 1 : Math.ceil(days / 7)
  const from = shift(through, 1 - days)
  const buckets: ChartPoint[] = []
  // Anchor the final bucket on the chosen end date; include each day exactly once.
  for (let end = through; end >= from; end = shift(end, -size)) {
    const start = [from, shift(end, 1 - size)].sort()[1]
    buckets.push({ label: shortDay(start), value: metricValue(trainingSummary(logsInRange(logs, start, end)), metric),
      detail: start === end ? shortDay(start) : shortDay(start) + ' – ' + shortDay(end) })
  }
  return buckets.reverse()
}

export function muscleDistribution(logs: Log[], custom: LibraryExercise[] = []) {
  const index = new Map(catalogWithCustom(custom).map((item) => [exerciseKey(item.name), item.muscle]))
  const counts = new Map<MuscleGroup, number>()
  for (const log of logs) {
    for (const set of completedSets(log)) {
      const group = index.get(exerciseKey(set.exercise.name))
      const muscle = group && group !== 'Other' ? group : 'Unclassified'
      counts.set(muscle, (counts.get(muscle) ?? 0) + 1)
    }
  }
  const total = [...counts.values()].reduce((sum, n) => sum + n, 0)
  return {
    total, known: total - (counts.get('Unclassified') ?? 0),
    groups: [...counts.entries()].map(([group, count]) => ({ group, count }))
      .sort((a, b) => b.count - a.count || a.group.localeCompare(b.group)),
  }
}

export type StrengthPoint = {
  day: string; sets: number; heaviest: number | null; estimated: number | null; volume: number | null
}
type StrengthRecord = { value: number; day: string }
export type ExerciseRecord = {
  name: string; key: string; weight: StrengthRecord | null; oneRepMax: StrengthRecord | null; volume: StrengthRecord | null;
}
function maxValue(before: number | null, next: number | null): number | null {
  return next === null ? before : before === null ? next : Math.max(before, next)
}
export function exerciseNames(logs: Log[]): { key: string; name: string }[] {
  const names = new Map<string, string>()
  for (const log of logs) {
    for (const set of completedSets(log)) {
      const key = exerciseKey(set.exercise.name)
      if (key && !names.has(key)) names.set(key, set.exercise.name.trim())
    }
  }
  return [...names.entries()].map(([key, name]) => ({ key, name })).sort((a, b) => a.name.localeCompare(b.name))
}

export function strengthHistory(logs: Log[], name: string): StrengthPoint[] {
  const key = exerciseKey(name)
  const points = new Map<string, StrengthPoint>()
  for (const log of logs) {
    if (!isDay(log.day)) continue
    for (const set of completedSets(log)) {
      if (exerciseKey(set.exercise.name) !== key) continue
      const point = points.get(log.day) ?? { day: log.day, sets: 0, heaviest: null, estimated: null, volume: null }
      point.sets++
      // Weight is the input per set (per side for a unilateral exercise).
      if (isStrength(set.exercise) && set.record?.type !== 'warmup' && positive(set.record?.reps) && positive(set.record?.kg)) {
        point.heaviest = maxValue(point.heaviest, set.record.kg)
        point.estimated = maxValue(point.estimated, estimateOneRepMax(set.record.kg, set.record.reps))
      }
      const volume = recordedSetVolume(set)
      if (volume !== null && set.record?.type !== 'warmup') point.volume = (point.volume ?? 0) + volume
      points.set(log.day, point)
    }
  }
  return [...points.values()].sort((a, b) => a.day.localeCompare(b.day))
}

export function personalRecords(logs: Log[]): ExerciseRecord[] {
  return exerciseNames(logs).flatMap(({ key, name }) => {
    let weight: StrengthRecord | null = null, oneRepMax: StrengthRecord | null = null, volume: StrengthRecord | null = null
    for (const point of strengthHistory(logs, key)) {
      if (positive(point.heaviest) && (!weight || point.heaviest > weight.value)) weight = { day: point.day, value: point.heaviest }
      if (positive(point.estimated) && (!oneRepMax || point.estimated > oneRepMax.value)) oneRepMax = { day: point.day, value: point.estimated }
      if (positive(point.volume) && (!volume || point.volume > volume.value)) volume = { day: point.day, value: point.volume }
    }
    return weight || oneRepMax || volume ? [{ name, key, weight, oneRepMax, volume }] : []
  })
}

// Compare a newly saved workout against all other saved logs up to its date.
// Day volume combines multiple workouts on that date, so only expose newly
// beaten heaviest-weight / e1RM records here; ties are not new records.
export function newPersonalRecords(log: Log, previousLogs: Log[]) {
  const prior = personalRecords(previousLogs.filter((item) => item.id !== log.id && item.day <= log.day))
  return personalRecords([log]).flatMap((record) => {
    const last = prior.find((item) => item.key === record.key)
    return ([
      { type: 'weight', next: record.weight, previous: last?.weight },
      { type: 'oneRepMax', next: record.oneRepMax, previous: last?.oneRepMax },
    ] as const).flatMap(({ type, next, previous }) =>
      next && (!previous || next.value > previous.value) ? [{ name: record.name, type, ...next }] : [])
  })
}

/** Display range for real chart points. Bars keep a true zero baseline. Line
 * charts use a labelled padded range so changes in measurements remain legible. */
export function chartRange(points:readonly ChartPoint[], style:'bar'|'line'='bar') {
  const values=points.map(p=>p.value).filter(v=>Number.isFinite(v)&&v>=0)
  const high=Math.max(0,...values),low=values.length?Math.min(...values):0
  if(style==='bar'||high===0)return {min:0,max:Math.max(1,high)}
  const padding=Math.max((high-low)*.12,high*.03,.1)
  return {min:Math.max(0,low-padding),max:high+padding}
}
