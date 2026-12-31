import type { Data, Workout } from './model.ts'
import { exerciseKey, muscleGroups, equipmentGroups, type LibraryExercise, type RoutineFolder } from './routineLibrary.ts'

export type Assignment = { folderId: string }
export type LibraryPayload = Workout | RoutineFolder | LibraryExercise | Assignment
const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(id)
const text = (v: unknown, max: number): v is string => typeof v === 'string' && !!v.trim() && v.length <= max
const integer = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
const object = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const keyForExercise = (name: string) => 'libexercise:' + Array.from(new TextEncoder().encode(exerciseKey(name)), b => b.toString(16).padStart(2,'0')).join('')
export const isLibraryKey = (key: string) => /^(libroutine|libfolder|libassign|libexercise):/.test(key)

function workout(v: unknown, id: string): v is Workout {
  return object(v) && v.id === id && validId(id) && text(v.name, 120) && integer(v.minutes,1,600)
    && Array.isArray(v.moves) && v.moves.length > 0 && v.moves.length <= 100 && v.moves.every(m => object(m)
      && text(m.name,120) && integer(m.sets,1,12)
      && (integer(m.reps,1,999) || (typeof m.reps === 'string' && /^\d{1,3}\s*[-–]\s*\d{1,3}$/.test(m.reps)))
      && (m.seconds === undefined || integer(m.seconds,1,600))
      && (m.perSide === undefined || typeof m.perSide === 'boolean')
      && (m.tracking === undefined || ['strength','duration','distance'].includes(String(m.tracking)))
      && (m.superset === undefined || text(m.superset,120))
      && (m.restSeconds === undefined || integer(m.restSeconds,0,600)))
}
function folder(v: unknown, id: string): v is RoutineFolder {
  return object(v) && validId(id) && v.id === id && text(v.name,32)
}
function exercise(v: unknown, key: string): v is LibraryExercise {
  return object(v) && text(v.name,40) && keyForExercise(v.name) === key && v.custom === true
    && muscleGroups.includes(v.muscle as typeof muscleGroups[number]) && equipmentGroups.includes(v.equipment as typeof equipmentGroups[number])
    && (v.instructions === undefined || (typeof v.instructions === 'string' && v.instructions.length <= 500))
    && (v.seconds === undefined || integer(v.seconds,1,600))
    && (v.perSide === undefined || typeof v.perSide === 'boolean')
    && (v.secondary === undefined || (Array.isArray(v.secondary) && v.secondary.every(m => muscleGroups.includes(m))))
}
function assignment(v: unknown): v is Assignment {
  return object(v) && validId(v.folderId)
}

export function libraryEntries(data: Data): Map<string, LibraryPayload> {
  const rows = new Map<string, LibraryPayload>()
  for (const w of data.workouts) if (workout(w,w.id)) rows.set('libroutine:'+w.id,w)
  for (const f of data.routineFolders ?? []) if (folder(f,f.id)) rows.set('libfolder:'+f.id,f)
  for (const [id, folderId] of Object.entries(data.routineAssignments ?? {}))
    if (validId(id) && validId(folderId)) rows.set('libassign:'+id,{folderId})
  for (const e of data.customExercises ?? []) {
    if (!text(e.name,40)) continue
    const key = keyForExercise(e.name)
    if (exercise(e,key)) rows.set(key,e)
  }
  return rows
}

// A malformed local edit is not a deletion. Keep its previous cloud
// record rather than accidentally tombstoning it during validation.
export function hasLibraryIdentity(data: Data, key: string) {
  const id=key.slice(key.indexOf(':')+1)
  if(key.startsWith('libroutine:')) return data.workouts.some(w=>w.id===id)
  if(key.startsWith('libfolder:')) return (data.routineFolders??[]).some(f=>f.id===id)
  if(key.startsWith('libassign:')) return Object.hasOwn(data.routineAssignments??{},id)
  if(key.startsWith('libexercise:')) return (data.customExercises??[]).some(e=>typeof e.name==='string'&&keyForExercise(e.name)===key)
  return false
}

// Only explicit tombstones remove local records. Unknown or malformed remote
// payloads never replace a valid local record. Maps retain existing local order.
export function mergeLibrary(data: Data, rows: ReadonlyMap<string, unknown>): Partial<Data> {
  if (![...rows.keys()].some(isLibraryKey)) return {}
  const routines = new Map(data.workouts.map(w=>[w.id,w]))
  const folders = new Map((data.routineFolders??[]).map(f=>[f.id,f]))
  const custom = new Map((data.customExercises??[]).map(e=>[keyForExercise(e.name),e]))
  const assignments = new Map(Object.entries(data.routineAssignments??{}))
  const removed = new Set<string>()
  for(const [key,value] of rows) {
    const id=key.slice(key.indexOf(':')+1)
    if (key.startsWith('libroutine:') && validId(id)) {
      if (value===null) { routines.delete(id); removed.add(id) }
      else if (workout(value,id)) routines.set(id,value)
    } else if(key.startsWith('libfolder:') && validId(id)) {
      if(value===null) folders.delete(id)
      else if(folder(value,id)) folders.set(id,value)
    } else if(key.startsWith('libassign:') && validId(id)) {
      if(value===null) assignments.delete(id)
      else if(assignment(value)) assignments.set(id,value.folderId)
    } else if(key.startsWith('libexercise:')) {
      if(value===null) custom.delete(key)
      else if(exercise(value,key)) custom.set(key,value)
    }
  }
  return {
    workouts:[...routines.values()], routineFolders:[...folders.values()], customExercises:[...custom.values()],
    routineAssignments: Object.fromEntries([...assignments].filter(([id,f])=>routines.has(id)&&folders.has(f))),
    // Never replace an active workout or a saved log snapshot. A removed
    // routine cannot remain scheduled; other days and swaps stay unchanged.
    ...(removed.size && {plan:data.plan.map(id=>removed.has(id)?'':id),swaps:Object.fromEntries(Object.entries(data.swaps).filter(([,id])=>!removed.has(id)))})
  }
}
