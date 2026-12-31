import type { Data, Exercise, Log, SetKind, SetRecord, TrackingKind } from './model.ts'
import type { Pending } from './progress.ts'

export const WORKOUT_EXPORT_FORMAT = 'gymquest-workout-history'
export const MAX_WORKOUT_IMPORT_BYTES = 5 * 1024 * 1024
export const MAX_WORKOUT_IMPORT_LOGS = 5000
export const MAX_CSV_ROWS = 100_000
const MAX_CSV_BYTES = 20 * 1024 * 1024
const encoder = new TextEncoder()
const SET_KINDS = new Set<SetKind>(['normal','warmup','failure','drop'])
const TRACKING_KINDS = new Set<TrackingKind>(['strength','duration','distance'])
type Row = Record<string, unknown>
export type WorkoutImportPreview = { incoming: Log[]; additions: Log[]; duplicates: number }

function fail(field: string): never { throw new Error('Invalid ' + field + ' in workout backup.') }
function object(value: unknown, field: string, keys?: readonly string[]): Row {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fail(field)
  const row = value as Row
  if (keys && Object.keys(row).some((key) => !keys.includes(key))) return fail(field + ' fields')
  return row
}
function text(value: unknown, field: string, limit: number, multiline = false, emptyAllowed = false): string {
  if (typeof value !== 'string' || value.length > limit || (!emptyAllowed && !value.trim()) ||
      (multiline ? /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/ : /[\x00-\x1F\x7F]/).test(value)) return fail(field)
  return value
}
function id(value: unknown, field: string): string {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,120}$/.test(value)) return fail(field)
  return value
}
function int(value: unknown, field: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) return fail(field)
  return value
}
function decimal(value: unknown, field: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) return fail(field)
  return value
}
function day(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) || value < '1900-01-01') return fail('date')
  const date = new Date(value + 'T00:00:00Z')
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== value) return fail('calendar date')
  return value
}
function reps(value: unknown): Exercise['reps'] {
  if (typeof value === 'number') return int(value,'target reps',1,999)
  if (typeof value === 'string') {
    const match = /^([1-9][0-9]{0,2})[-–]([1-9][0-9]{0,2})$/.exec(value)
    if (match && Number(match[1]) <= Number(match[2])) return value
  }
  return fail('target reps')
}
function exercise(input: unknown, strict: boolean): Exercise {
  const move = object(input,'exercise',strict ? ['name','sets','reps','perSide','seconds','tracking','superset','restSeconds'] : undefined)
  const result: Exercise = { name: text(move.name,'exercise name',120), sets:int(move.sets,'set count',1,12), reps:reps(move.reps) }
  if (move.perSide !== undefined) {
    if (typeof move.perSide !== 'boolean') return fail('per-side setting')
    result.perSide = move.perSide
  }
  if (move.seconds !== undefined) result.seconds = int(move.seconds,'target seconds',1,600)
  if (move.tracking !== undefined) {
    if (typeof move.tracking !== 'string' || !TRACKING_KINDS.has(move.tracking as TrackingKind)) return fail('measurement type')
    result.tracking = move.tracking as TrackingKind
  }
  if (move.superset !== undefined) result.superset = text(move.superset,'superset ID',120)
  if (move.restSeconds !== undefined) result.restSeconds = int(move.restSeconds,'rest seconds',0,600)
  return result
}
function setRecord(input: unknown, strict: boolean): SetRecord {
  const set = object(input,'set record',strict ? ['reps','kg','type','rpe','seconds','distanceKm'] : undefined)
  const result: SetRecord = {}
  if (set.reps !== undefined) result.reps = int(set.reps,'actual reps',1,999)
  if (set.kg !== undefined) result.kg = decimal(set.kg,'weight',0,999)
  if (set.type !== undefined) {
    if (typeof set.type !== 'string' || !SET_KINDS.has(set.type as SetKind)) return fail('set type')
    result.type = set.type as SetKind
  }
  if (set.rpe !== undefined) result.rpe = decimal(set.rpe,'effort rating',1,10)
  if (set.seconds !== undefined) result.seconds = int(set.seconds,'set duration',1,86400)
  if (set.distanceKm !== undefined) result.distanceKm = decimal(set.distanceKm,'distance',0,1000)
  return result
}
function normalizeLog(input: unknown, strict: boolean): Log {
  const log = object(input,'workout log',strict ? ['id','day','seconds','workout','done','sets','notes','workoutNote'] : undefined)
  const workout = object(log.workout,'workout', strict ? ['id','name','minutes','moves'] : undefined)
  if (!Array.isArray(workout.moves) || workout.moves.length < 1 || workout.moves.length > 50) return fail('exercise count')
  const moves = workout.moves.map((item) => exercise(item, strict))
  const validSetIds = new Set(moves.flatMap((move, i) =>
    Array.from({length:move.sets}, (_, j) => i + '-' + j)))
  if (!Array.isArray(log.done) || log.done.length < 1 || log.done.length > validSetIds.size ||
      log.done.some((value) => typeof value !== 'string' || !validSetIds.has(value)) ||
      new Set(log.done).size !== log.done.length) return fail('completed set IDs')
  const done = log.done as string[]
  const result: Log = {
    id:id(log.id,'log ID'), day:day(log.day), seconds:int(log.seconds,'workout duration',0,31_536_000),
    workout:{id:id(workout.id,'routine ID'),name:text(workout.name,'workout name',120),minutes:int(workout.minutes,'target minutes',1,600),moves},
    done:[...done],
  }
  if (log.sets !== undefined) {
    const source = object(log.sets,'set records')
    const keys = Object.keys(source)
    if (keys.length > validSetIds.size || keys.some((key) => !validSetIds.has(key))) return fail('set record IDs')
    const setEntries = keys.map((key) => [key, setRecord(source[key], strict)] as const)
    // History exports never include unfinished draft inputs.
    const completed = new Set(done)
    if (strict && keys.some((key) => !completed.has(key))) return fail('unfinished set in history')
    result.sets = Object.fromEntries(setEntries.filter(([key]) => completed.has(key)))
  }
  if (log.notes !== undefined) {
    const source = object(log.notes,'exercise notes')
    const keys = Object.keys(source)
    if (keys.length > moves.length || keys.some((key) => !/^(0|[1-9][0-9]*)$/.test(key) || Number(key) >= moves.length))
      return fail('exercise note indexes')
    result.notes = Object.fromEntries(keys.map((key) => [key, text(source[key],'exercise note',240,true,true)]))
  }
  if (log.workoutNote !== undefined) result.workoutNote = text(log.workoutNote,'workout note',500,true,true)
  return result
}
function boundedText(raw: string, max = MAX_WORKOUT_IMPORT_BYTES) {
  if (raw.length > max || encoder.encode(raw).length > max) throw new Error('Workout backup exceeds the file size limit.')
}
function normalizedLogs(logs: readonly Log[]) {
  if (logs.length > MAX_WORKOUT_IMPORT_LOGS) throw new Error('Too many workouts for one backup. Export a smaller date range.')
  return logs.map((log) => normalizeLog(log, false))
}
// Whitelist known workout fields. No profile, credentials, session, private cache,
// routine library, habits, contacts or unrelated account state are exported.
export function exportWorkoutJson(logs: readonly Log[]) {
  const value = JSON.stringify({format: WORKOUT_EXPORT_FORMAT,version:1,logs:normalizedLogs(logs)})
  try { boundedText(value) } catch { throw new Error('Backup is too large. Export a smaller date range.') }
  return value
}
export function parseWorkoutJson(raw: string): Log[] {
  boundedText(raw)
  let parsed: unknown
  try { parsed = JSON.parse(raw.replace(/^\uFEFF/,'')) } catch { throw new Error('Choose a valid GymQuest workout history JSON file.') }
  const file = object(parsed,'backup envelope',['format','version','logs'])
  if (file.format !== WORKOUT_EXPORT_FORMAT || file.version !== 1) throw new Error('Unsupported workout backup format or version.')
  if (!Array.isArray(file.logs) || file.logs.length > MAX_WORKOUT_IMPORT_LOGS)
    throw new Error('Invalid or too many workouts in this backup.')
  return file.logs.map((value, index) => {
    try { return normalizeLog(value,true) }
    catch (err) { throw new Error('Workout ' + (index+1) + ': ' + (err instanceof Error ? err.message : 'Invalid entry.')) }
  })
}
export function previewWorkoutImport(incoming: Log[], existing: readonly Log[], pending: Pending = {}): WorkoutImportPreview {
  const known = new Set(existing.map((log) => log.id))
  const additions: Log[] = []
  for (const entry of incoming) {
    const key = 'log:' + entry.id
    // Existing queued writes and deletes also win over imports.
    if (known.has(entry.id) || Object.prototype.hasOwnProperty.call(pending,key)) continue
    known.add(entry.id)
    additions.push(entry)
  }
  return { incoming, additions, duplicates: incoming.length - additions.length }
}
export function appendImportedWorkoutLogs(data: Data, pending: Pending, incoming: Log[], signedIn: boolean) {
  const { additions } = previewWorkoutImport(incoming,data.logs,pending)
  const logs = [...data.logs, ...additions].sort((a,b) => b.day.localeCompare(a.day))
  const nextPending = { ...pending }
  if (signedIn) for (const log of additions) {
    const entry_key = 'log:' + log.id
    nextPending[entry_key] = { entry:{entry_key,payload:log}, importOnly:true }
  }
  return { data:{...data,logs}, pending:nextPending, count:additions.length }
}
export function workoutDateRange(logs: readonly Log[], from: string, to: string) {
  if (from) day(from)
  if (to) day(to)
  if (from && to && from > to) throw new Error('Start date must not be after end date.')
  return logs.filter((log) => (!from || log.day >= from) && (!to || log.day <= to))
}
function csvCell(value: string | number | boolean | undefined) {
  // Prefix spreadsheet formula starters, including leading spaces and full-width
  // variants. Quote every value and escape embedded quotes/newlines.
  const safe = typeof value === 'string' && /^(?:[\s\uFEFF]*[=+\-@＝＋－＠]|[\t\r\n])/u.test(value) ? "'" + value : String(value ?? '')
  return '"' + safe.replace(/"/g,'""') + '"'
}
export function exportWorkoutCsv(logs: readonly Log[]) {
  const clean = normalizedLogs(logs)
  const header = ['log_id','date','workout','workout_seconds','exercise','exercise_index','set_number',
    'measurement','set_type','per_side','weight_kg','reps','duration_seconds','distance_km','rpe','exercise_note','workout_note']
  const rows = [header.map(csvCell).join(',')]
  let bytes = encoder.encode(rows[0]).length + 3
  for (const log of clean) for (const id of log.done) {
    if (rows.length > MAX_CSV_ROWS) throw new Error('Too many completed sets for one CSV. Export a smaller date range.')
    const [i,j] = id.split('-').map(Number)
    const move = log.workout.moves[i]
    const set = log.sets?.[id]
    const values = [log.id,log.day,log.workout.name,log.seconds,move.name,i+1,j+1,
      move.tracking ?? (move.seconds ? 'duration' : 'strength'),set?.type ?? 'normal',move.perSide ?? false,
      set?.kg,set?.reps,set?.seconds,set?.distanceKm,set?.rpe,log.notes?.[i],log.workoutNote]
    const row = values.map(csvCell).join(',')
    bytes += encoder.encode(row).length + 2
    if (bytes > MAX_CSV_BYTES) throw new Error('CSV is too large. Export a smaller date range.')
    rows.push(row)
  }
  return '\uFEFF' + rows.join('\r\n') + '\r\n'
}
