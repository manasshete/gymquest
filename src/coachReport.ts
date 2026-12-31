// Local, deterministic suggestions. These are based on saved workout records,
// not an AI model, recovery measurement, or a medical assessment.
import type { Exercise, Log, SetRecord } from './model.ts'

// These optional fields match the additive tracking model; old records retain
// their legacy shape and are never silently converted into completed strength sets.
type LoggedExercise = Exercise & { tracking?: 'strength' | 'duration' | 'distance' }
type LoggedSet = SetRecord & { type?: 'normal' | 'warmup' | 'failure' | 'drop'; rpe?: number; seconds?: number; distanceKm?: number }
const DAY = 86400000
const MAX_HISTORY_AGE = 28
export type RepRange = { min: number; max: number }

export function repRange(reps: Exercise['reps']): RepRange | undefined {
  const match = String(reps).trim().match(/^(\d+)\s*(?:[-–—]\s*(\d+))?$/)
  if (!match) return
  const min = Number(match[1]), max = Number(match[2] ?? match[1])
  // Do not make strength recommendations from atypical or malformed targets.
  return min >= 1 && max >= min && max <= 30 ? { min, max } : undefined
}

function dayNumber(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN
  const ms = Date.parse(value + 'T00:00:00Z')
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value ? ms / DAY : NaN
}
const exerciseKey = (name: string) => name.trim().toLocaleLowerCase('en-US').replace(/\s+/g, ' ')
const trackingKind = (move: LoggedExercise) => move.tracking ?? (move.seconds ? 'duration' : 'strength')
const validPositive = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0
const validWeight = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 2000
const validReps = (n: unknown): n is number => validPositive(n) && Number.isInteger(n) && n <= 999
const validCount = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= 150

function recentLogs(logs: Log[], today: string) {
  const todayNo = dayNumber(today)
  if (!Number.isFinite(todayNo)) return []
  const seen = new Set<string>()
  return logs.filter(log => {
    const date = dayNumber(log.day)
    return Number.isFinite(date) && date <= todayNo
  }).sort((a,b) => dayNumber(b.day) - dayNumber(a.day)).filter(log => {
    if (seen.has(log.id)) return false
    seen.add(log.id)
    return true
  })
}

type Completed = { move: LoggedExercise; record: LoggedSet | undefined }
function completedSets(log: Log) {
  const result: Completed[] = []
  for (const id of new Set(log.done)) {
    const key = /^(0|[1-9]\d*)-(0|[1-9]\d*)$/.exec(id)
    if (!key) continue
    const move = log.workout.moves[Number(key[1])]
    if (!move || !validCount(move.sets) || Number(key[2]) >= move.sets) continue
    result.push({ move, record: log.sets?.[id] })
  }
  return result
}

export type TrainingWindow = {
  sessions: number; days: number; checkedSets: number; workingSets: number; weightedSets: number;
  volumeKg: number; minutes: number; loggedReps: number; timedSets: number; durationSeconds: number;
  distanceSets: number; distanceKm: number
}
function summarize(logs: Log[]): TrainingWindow {
  const days = new Set<string>()
  const metrics: TrainingWindow = {
    sessions: 0, days: 0, checkedSets: 0, workingSets: 0, weightedSets: 0, volumeKg: 0,
    minutes: 0, loggedReps: 0, timedSets: 0, durationSeconds: 0, distanceSets: 0, distanceKm: 0,
  }
  let seconds = 0
  for (const log of logs) {
    const completed = completedSets(log)
    if (!completed.length) continue
    metrics.sessions++
    days.add(log.day)
    if (validPositive(log.seconds)) seconds += log.seconds
    for (const {move, record} of completed) {
      metrics.checkedSets++
      if (record?.type === 'warmup') continue
      metrics.workingSets++
      const kind = trackingKind(move)
      if (kind === 'strength' && validReps(record?.reps)) {
        const multiplier = move.perSide ? 2 : 1
        metrics.loggedReps += record.reps * multiplier
        if (validWeight(record.kg) && record.kg > 0) {
          metrics.weightedSets++
          metrics.volumeKg += record.kg * record.reps * multiplier
        }
      } else if ((kind === 'duration' || kind === 'distance') && record) {
        if (validPositive(record.seconds) && record.seconds <= 86400) {
          metrics.timedSets++
          metrics.durationSeconds += record.seconds
        }
        if (kind === 'distance' && validPositive(record.distanceKm) && record.distanceKm <= 1000) {
          metrics.distanceSets++
          metrics.distanceKm += record.distanceKm
        }
      }
    }
  }
  metrics.days = days.size
  metrics.minutes = Math.round(seconds / 60)
  return metrics
}

export type CoachSuggestion = {
  exercise: string; date: string; decision: 'load' | 'reps' | 'hold' | 'log';
  title: string; explanation: string; comparison?: string; action: string;
}
type Exposure = {
  day: string; exercise: LoggedExercise; target: RepRange | undefined;
  working: { record: LoggedSet | undefined; complete: boolean }[];
}
function exposures(logs: Log[]) {
  const result = new Map<string, Exposure[]>()
  for (const log of logs) {
    log.workout.moves.forEach((move, index) => {
      if (!move.name.trim() || !validCount(move.sets) || trackingKind(move) !== 'strength') return
      const done = new Set(log.done)
      // Include incomplete/partially logged exposures so we don't cherry-pick
      // a previous better performance. A pure warm-up session provides no basis.
      if (!Array.from({length: move.sets}, (_, n) => index + '-' + n).some(id => done.has(id))) return
      const working = Array.from({length: move.sets}, (_, n) => {
        const id = index + '-' + n
        return { record: log.sets?.[id] as LoggedSet | undefined, complete: done.has(id) }
      }).filter(({ record }) => record?.type !== 'warmup')
      if (!working.length) return
      const key = exerciseKey(move.name) + ':' + !!move.perSide
      const history = result.get(key) ?? []
      history.push({ day: log.day, exercise: move, target: repRange(move.reps), working })
      result.set(key, history)
    })
  }
  return result
}

function normalComplete(exposure: Exposure) {
  return exposure.working.every(({record,complete}) =>
    complete && (record?.type === undefined || record.type === 'normal') &&
    validReps(record?.reps) && validWeight(record?.kg) &&
    (record.rpe === undefined || (validPositive(record.rpe) && record.rpe >= 1 && record.rpe < 9)))
}

function rangeText(target: RepRange) {
  return target.min === target.max ? String(target.min) : target.min + '–' + target.max
}
function loadLabel(kg: number) {
  return kg === 0 ? '0 kg added load' : kg.toLocaleString('en-US', {maximumFractionDigits: 3}) + ' kg'
}

function suggestion(history: Exposure[], today: string): CoachSuggestion {
  const latest = history[0]
  const base = { exercise: latest.exercise.name + (latest.exercise.perSide ? ' (per side)' : ''), date: latest.day }
  const hold = (explanation: string, action='Repeat a manageable session; don’t raise the load until the planned working sets feel controlled.'): CoachSuggestion =>
    ({ ...base, decision: 'hold', title: 'Hold your current target', explanation, action })
  const log = (explanation: string): CoachSuggestion =>
    ({ ...base, decision: 'log', title: 'Build a reliable baseline', explanation, action: 'Record actual reps and load (0 kg for no added weight) on completed working sets. Don’t infer missing values from the plan.' })
  if (!latest.target) return log('The latest rep target is not a supported numeric rep range.')
  const daysSince = dayNumber(today) - dayNumber(latest.day)
  if (daysSince >= MAX_HISTORY_AGE) return hold('This exercise has no recorded session in the last 28 calendar days.', 'Restart at a manageable load. Use new sessions to establish a baseline.')
  if (!normalComplete(latest)) {
    if (latest.working.some(({record, complete}) => complete && (record?.type === 'failure' || record?.type === 'drop' ||
        (validPositive(record?.rpe) && record.rpe >= 9)))) {
      return hold('The latest working sets include failure/drop sets or a high recorded effort (RPE 9+).')
    }
    return log('The latest planned working sets are incomplete, lack actual reps/load, or contain unsupported data.')
  }
  const target = latest.target
  const min = Math.min(...latest.working.map(s => s.record!.reps!))
  if (min < target.min) return hold('At least one working set was below your planned minimum of ' + target.min + ' reps.',
    'Keep the same weight or choose a lighter one if needed to finish the working sets with comfortable form.')
  if (history.length < 2) return hold('One complete workout is not enough to establish consistent performance.', 'Repeat this load on another day before considering progression.')
  const prior = history.find(item => item.day !== latest.day)
  if (!prior || history.filter(item => item.day === latest.day).length !== 1 ||
      history.filter(item => item.day === prior.day).length !== 1) {
    return hold('Multiple entries on a single date cannot establish two independent, comparable sessions.')
  }
  if (dayNumber(today) - dayNumber(prior.day) >= MAX_HISTORY_AGE) {
    return hold('The earlier performance is more than four weeks old.')
  }
  if (!prior.target || prior.target.min !== target.min || prior.target.max !== target.max ||
      prior.working.length !== latest.working.length || !normalComplete(prior)) {
    return hold('The previous session has different targets, working-set counts, or incomplete/high-effort entries.')
  }
  // No load recommendation for ramps, mixed loading, or differing exercise load history.
  // This also avoids aggregating two differently loaded unilateral movements.
  const kg = latest.working[0].record!.kg!
  if (![...latest.working, ...prior.working].every(set => set.record!.kg === kg)) {
    return hold('The last two sessions used different loads within or between working sets.',
      'Repeat a consistent load for comparable working sets; review each set individually.')
  }
  const priorMin = Math.min(...prior.working.map(s => s.record!.reps!))
  if (priorMin < target.min) return hold('The earlier session missed the lower rep target. Repeat before progressing.')
  const targetLabel = rangeText(target)
  const comparison = latest.working.length + ' working sets at ' + loadLabel(kg) +
    ' · lowest completed reps: ' + priorMin + ' previous, ' + min + ' latest · target ' + targetLabel
  if (min >= target.max && priorMin >= target.max) {
    if (kg === 0) return {
      ...base, decision: 'hold', title: 'Rep target achieved', comparison,
      explanation: 'Every working set reached the upper rep target on two different days, with no added load recorded.',
      action: 'Maintain consistent form. If it still feels easy, you can try one extra controlled rep or deliberately select a slightly harder variation.'
    }
    return {
      ...base, decision: 'load', title: 'Consider a small load increase', comparison,
      explanation: 'Every working set reached the upper rep target twice at the same recorded load. Recorded RPE, if supplied, was below 9.',
      action: 'Only if the sets felt controlled, try the smallest available increase (no more than 5%) and aim for the low end of ' +
        targetLabel + ' reps. If the next available increase is too large, repeat the current load.'
    }
  }
  if (min < target.max && min >= priorMin && target.max > target.min) return {
    ...base, decision: 'reps', title: 'Try one more rep before adding weight', comparison,
    explanation: 'Two comparable sessions reached the lower rep target, and the lowest completed reps did not decline.',
    action: 'Keep the recorded load. If comfortable, try adding one controlled rep to sets below ' + target.max + ', without going beyond that target.'
  }
  return { ...hold('Upper rep target has not been consistently achieved. Repeat the same load before increasing it.'), comparison }
}

export function buildCoachReport(logs: Log[], today: string) {
  const todayNo = dayNumber(today)
  const sorted = recentLogs(logs, today)
  const thisWeek = sorted.filter(log => dayNumber(log.day) >= todayNo - 6)
  const previousWeek = sorted.filter(log => dayNumber(log.day) >= todayNo - 13 && dayNumber(log.day) < todayNo - 6)
  const current = summarize(thisWeek)
  const previous = summarize(previousWeek)
  const suggestions = [...exposures(sorted).values()].map(history => suggestion(history,today))
    .sort((a,b)=>b.date.localeCompare(a.date)||a.exercise.localeCompare(b.exercise))
  const trainedDates = new Set(thisWeek.filter(log => completedSets(log).length > 0).map(log => log.day))
  let consecutive = 0
  // Today need not already have a workout; report the most recent consecutive run.
  let cursor = trainedDates.has(today) ? todayNo : todayNo - 1
  while (Number.isFinite(cursor) && trainedDates.has(new Date(cursor * DAY).toISOString().slice(0, 10))) { consecutive++; cursor-- }
  const recoveryNote = consecutive >= 3
    ? 'You logged workouts on ' + consecutive + ' consecutive calendar days. Consider a lighter or rest day if you feel tired; logs alone cannot measure muscle recovery.'
    : 'Logged workout dates cannot establish readiness or recovery. Allow rest as needed and don’t increase intensity solely because a calendar target was met.'
  return { current, previous, suggestions, consecutive, recoveryNote }
}
