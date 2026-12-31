import type { Exercise, Log, Workout } from './model.ts'

export const muscleGroups = ['Chest', 'Shoulders', 'Lats', 'Upper back', 'Lower back', 'Biceps', 'Triceps', 'Forearms', 'Quadriceps', 'Hamstrings', 'Glutes', 'Calves', 'Core', 'Full body', 'Cardio', 'Other'] as const
export const equipmentGroups = ['Barbell', 'Dumbbell', 'Cable', 'Machine', 'Bodyweight', 'Pull-up bar', 'Resistance band', 'Suspension trainer', 'Kettlebell', 'Cardio machine', 'Other'] as const
type Muscle = typeof muscleGroups[number]
type Equipment = typeof equipmentGroups[number]
export type LibraryExercise = {
  name: string; muscle: Muscle; equipment: Equipment; secondary?: Muscle[]
  perSide?: boolean; seconds?: number; instructions?: string; custom?: boolean
}
export type RoutineFolder = { id: string; name: string }
export type RoutineMetadata = {
  routineFolders?: RoutineFolder[]
  routineAssignments?: Record<string, string>
  customExercises?: LibraryExercise[]
}
const entry = (name: string, muscle: Muscle, equipment: Equipment, options: Partial<LibraryExercise> = {}): LibraryExercise => ({ name, muscle, equipment, ...options })
export const exerciseCatalog: LibraryExercise[] = [
  entry('Bench Press','Chest','Barbell',{secondary:['Triceps','Shoulders']}),
  entry('Incline press','Chest','Barbell',{secondary:['Shoulders','Triceps']}),
  entry('Incline Dumbbell Press','Chest','Dumbbell',{secondary:['Shoulders','Triceps']}),
  entry('Chest Fly','Chest','Dumbbell',{secondary:['Shoulders']}),
  entry('Dumbbell floor press','Chest','Dumbbell',{secondary:['Triceps','Shoulders'],instructions:'Lie on the floor with feet planted. Press the dumbbells above your chest, then lower until your upper arms touch the floor.'}),
  entry('Seated cable fly','Chest','Cable',{secondary:['Shoulders']}),
  entry('Push-up','Chest','Bodyweight',{secondary:['Triceps','Shoulders','Core']}),
  entry('Band chest press','Chest','Resistance band',{secondary:['Triceps','Shoulders'],instructions:'Secure the band behind you at chest height. Brace your trunk and press forward with control. Return slowly.'}),
  entry('Suspension chest press','Chest','Suspension trainer',{secondary:['Triceps','Core','Shoulders'],instructions:'Hold the handles facing away from the anchor, brace your body, bend your elbows, and press away. Adjust your stance for control.'}),
  entry('Shoulder Press','Shoulders','Dumbbell',{secondary:['Triceps']}),
  entry('Overhead Press','Shoulders','Barbell',{secondary:['Triceps','Core']}),
  entry('Standing dumbbell press','Shoulders','Dumbbell',{secondary:['Triceps','Core']}),
  entry('Lateral Raise','Shoulders','Dumbbell'),
  entry('Cable lateral raise','Shoulders','Cable',{perSide:true}),
  entry('Reverse pec deck','Shoulders','Machine',{secondary:['Upper back']}),
  entry('Face Pull','Shoulders','Cable',{secondary:['Upper back']}),
  entry('Pike push-up','Shoulders','Bodyweight',{secondary:['Triceps','Core'],instructions:'Form an inverted V with hands on the floor. Bend your elbows and lower your head toward the ground, then press back up.'}),
  entry('Band overhead press','Shoulders','Resistance band',{secondary:['Triceps','Core'],instructions:'Stand securely on the band, hold its ends by your shoulders, and press overhead without leaning back.'}),
  entry('Suspension Y raise','Shoulders','Suspension trainer',{secondary:['Upper back','Core'],instructions:'Face the anchor with arms forward. Keep your body straight and raise your arms into a Y, then lower slowly.'}),
  entry('Lat pulldown','Lats','Cable',{secondary:['Biceps','Upper back']}),
  entry('Pull-up','Lats','Pull-up bar',{secondary:['Biceps','Upper back']}),
  entry('Chin-up','Lats','Pull-up bar',{secondary:['Biceps','Upper back'],instructions:'Hang using an underhand grip. Draw your elbows down until your chin passes the bar, then lower under control.'}),
  entry('Chest-supported row','Upper back','Dumbbell',{secondary:['Lats','Biceps']}),
  entry('Dumbbell Row','Upper back','Dumbbell',{secondary:['Lats','Biceps'],perSide:true}),
  entry('Unsupported dumbbell row','Upper back','Dumbbell',{secondary:['Lats','Biceps','Core'],perSide:true}),
  entry('Seated Cable Row','Upper back','Cable',{secondary:['Lats','Biceps']}),
  entry('Barbell row','Upper back','Barbell',{secondary:['Lats','Biceps','Lower back'],instructions:'Hinge at your hips with soft knees. Keep your back neutral and pull the bar toward your lower ribs, then lower slowly.'}),
  entry('Band row','Upper back','Resistance band',{secondary:['Lats','Biceps']}),
  entry('Seated band row','Upper back','Resistance band',{secondary:['Lats','Biceps']}),
  entry('Band pull-apart','Upper back','Resistance band',{secondary:['Shoulders'],instructions:'Hold a light band in front of your chest. Keep your shoulders down and draw your hands apart, then return slowly.'}),
  entry('Prone W raise','Upper back','Bodyweight',{secondary:['Shoulders'],instructions:'Lie face down with elbows bent in a W shape. Gently draw your shoulder blades together and lift your arms, then lower.'}),
  entry('Suspension row','Upper back','Suspension trainer',{secondary:['Lats','Biceps','Core'],instructions:'Face the secure anchor, lean back with your body straight, and pull the handles toward your ribs. Extend your arms slowly.'}),
  entry('Bicep Curl','Biceps','Cable',{secondary:['Forearms']}),
  entry('Dumbbell curl','Biceps','Dumbbell',{secondary:['Forearms']}),
  entry('Barbell curl','Biceps','Barbell',{secondary:['Forearms']}),
  entry('Hammer Curl','Biceps','Dumbbell',{secondary:['Forearms']}),
  entry('Bayesian cable curl','Biceps','Cable',{perSide:true,secondary:['Forearms']}),
  entry('Band curl','Biceps','Resistance band',{secondary:['Forearms']}),
  entry('Tricep Pushdown','Triceps','Cable'),
  entry('Tricep Extension','Triceps','Cable'),
  entry('Overhead cable triceps extension','Triceps','Cable'),
  entry('Cable triceps kickback','Triceps','Cable',{perSide:true}),
  entry('Dumbbell triceps extension','Triceps','Dumbbell'),
  entry('Close-grip push-up','Triceps','Bodyweight',{secondary:['Chest','Shoulders']}),
  entry('Wrist curl','Forearms','Dumbbell'),
  entry('Farmer carry','Forearms','Dumbbell',{secondary:['Core','Upper back'],seconds:30}),
  entry('Squat','Quadriceps','Barbell',{secondary:['Glutes','Core']}),
  entry('Smith machine squat','Quadriceps','Machine',{secondary:['Glutes']}),
  entry('Goblet Squat','Quadriceps','Dumbbell',{secondary:['Glutes','Core']}),
  entry('Leg Press','Quadriceps','Machine',{secondary:['Glutes']}),
  entry('Leg extension','Quadriceps','Machine', {instructions:'Align your knee with the machine pivot, sit back, and straighten your knees with control before slowly lowering.'}),
  entry('Bodyweight squat','Quadriceps','Bodyweight',{secondary:['Glutes']}),
  entry('Chair squat','Quadriceps','Bodyweight',{secondary:['Glutes']}),
  entry('Band squat','Quadriceps','Resistance band',{secondary:['Glutes']}),
  entry('Suspension-assisted squat','Quadriceps','Suspension trainer',{secondary:['Glutes']}),
  entry('Reverse lunge','Quadriceps','Bodyweight',{perSide:true,secondary:['Glutes']}),
  entry('Dumbbell split squat','Quadriceps','Dumbbell',{perSide:true,secondary:['Glutes']}),
  entry('Step-up','Quadriceps','Bodyweight',{perSide:true,secondary:['Glutes']}),
  entry('Romanian deadlift','Hamstrings','Barbell',{secondary:['Glutes','Lower back']}),
  entry('Dumbbell Romanian deadlift','Hamstrings','Dumbbell',{secondary:['Glutes','Lower back']}),
  entry('Seated hamstring curl','Hamstrings','Machine'),
  entry('Leg Curl','Hamstrings','Machine'),
  entry('Band good morning','Hamstrings','Resistance band',{secondary:['Glutes','Lower back']}),
  entry('Glute Bridge','Glutes','Bodyweight',{secondary:['Hamstrings']}),
  entry('Hip thrust','Glutes','Barbell',{secondary:['Hamstrings']}),
  entry('Cable glute kickback','Glutes','Cable',{perSide:true,secondary:['Hamstrings']}),
  entry('Back extension','Lower back','Machine',{secondary:['Glutes','Hamstrings']}),
  entry('Conventional deadlift','Glutes','Barbell',{secondary:['Hamstrings','Lower back','Upper back','Quadriceps']}),
  entry('Standing calf raise','Calves','Bodyweight'),
  entry('Calf Raise','Calves','Bodyweight'),
  entry('Seated calf raise','Calves','Machine'),
  entry('Dead bug','Core','Bodyweight',{perSide:true}),
  entry('Bicycle Crunch','Core','Bodyweight',{perSide:true}),
  entry('Reverse Crunch','Core','Bodyweight'),
  entry('Plank','Core','Bodyweight',{seconds:30,instructions:'Rest on your forearms with elbows under shoulders. Brace your trunk and keep a straight line from head to heels. Breathe steadily.'}),
  entry('Side plank','Core','Bodyweight',{perSide:true,seconds:20}),
  entry('Bird dog','Core','Bodyweight',{perSide:true,secondary:['Lower back','Glutes']}),
  entry('Cable crunch','Core','Cable'),
  entry('Hanging knee raise','Core','Pull-up bar'),
  entry('March in place','Cardio','Bodyweight',{seconds:30}),
  entry('Mountain climber','Core','Bodyweight',{seconds:20,secondary:['Shoulders','Cardio']}),
  entry('Step jack','Cardio','Bodyweight',{seconds:30}),
  entry('High knees','Cardio','Bodyweight',{seconds:20}),
  entry('Treadmill walk','Cardio','Cardio machine',{seconds:60}),
  entry('Stationary cycling','Cardio','Cardio machine',{seconds:60}),
  entry('Rowing machine','Cardio','Cardio machine',{seconds:60,secondary:['Upper back','Quadriceps']}),
  entry('Kettlebell swing','Full body','Kettlebell',{secondary:['Glutes','Hamstrings','Core']}),
  entry('Burpee','Full body','Bodyweight',{secondary:['Chest','Quadriceps','Cardio']}),
]
export const exerciseKey = (name: string) => name.trim().toLowerCase().replace(/[-\s]+/g, ' ')
export function catalogWithCustom(custom: LibraryExercise[] = []) {
  const known = new Set(exerciseCatalog.map(e => exerciseKey(e.name)))
  return [...exerciseCatalog,...custom.filter(e => {
    const key=exerciseKey(e.name)
    if(known.has(key))return false
    known.add(key)
    return true
  })]
}
export function filterExercises(catalog: LibraryExercise[], query: string, equipment = '', muscle = '') {
  const term=exerciseKey(query)
  return catalog.filter(e=>(!equipment||e.equipment===equipment)&&(!muscle||e.muscle===muscle||e.secondary?.includes(muscle as Muscle))&&
    exerciseKey([e.name,e.muscle,e.equipment,...e.secondary??[]].join(' ')).includes(term))
}
export function makeCustomExercise(catalog: LibraryExercise[], name: string, muscle: Muscle, equipment: Equipment, instructions: string, timed: boolean): LibraryExercise {
  const cleaned=name.trim()
  if(!cleaned||cleaned.length>40||/[\x00-\x1f\x7f]/.test(cleaned))throw Error('Enter an exercise name up to 40 characters.')
  if(catalog.some(e=>exerciseKey(e.name)===exerciseKey(cleaned)))throw Error('That exercise already exists.')
  if(!muscleGroups.includes(muscle)||!equipmentGroups.includes(equipment))throw Error('Choose a muscle group and equipment.')
  if(instructions.length>500)throw Error('Keep instructions under 500 characters.')
  return {name:cleaned,muscle,equipment,custom:true,...(instructions.trim()&&{instructions:instructions.trim()}),...(timed&&{seconds:30})}
}
export function libraryMove(e: LibraryExercise): Exercise {
  return {name:e.name,sets:3,reps:e.seconds?1:10,...(e.perSide&&{perSide:true}),...(e.seconds&&{seconds:e.seconds})}
}
export type HistoryEntry = {
  id: string; day: string; workout: string; completed: number
  records: { reps?: number; kg?: number; targetSeconds?: number; seconds?: number; distanceKm?: number; rpe?:number; type?:string }[]
}
export function exerciseHistory(logs: Log[], name: string): HistoryEntry[] {
  const key=exerciseKey(name)
  return logs.flatMap(log=>{
    const indices=log.workout.moves.map((m,i)=>exerciseKey(m.name)===key?i:-1).filter(i=>i!==-1)
    const records=indices.flatMap(index=>Array.from({length:log.workout.moves[index].sets},(_,set)=>{
      const id=index+'-'+set
      if(!log.done.includes(id))return undefined
      return {...log.sets?.[id],...(log.workout.moves[index].seconds!=null&&{targetSeconds:log.workout.moves[index].seconds})}
    }).filter(r=>r!==undefined))
    return records.length?[{id:log.id,day:log.day,workout:log.workout.name,completed:records.length,records}]:[]
  }).sort((a,b)=>b.day.localeCompare(a.day))
}
function validateName(value: unknown, max: number, label: string) {
  if(typeof value!=='string'||!value.trim()||value.trim().length>max||/[\x00-\x1f\x7f]/.test(value))throw Error('Invalid '+label+'.')
  return value.trim()
}
const int = (value: unknown,min:number,max:number,label:string) =>{
  if(typeof value!=='number'||!Number.isInteger(value)||value<min||value>max)throw Error('Invalid '+label+'.')
  return value
}
function object(value:unknown):Record<string,unknown>{
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid routine file.')
  return value as Record<string,unknown>
}
function reps(value:unknown):number|string{
  if(typeof value==='number')return int(value,1,999,'reps')
  if(typeof value==='string'){
    const m=/^([1-9][0-9]{0,2})\s*[-–]\s*([1-9][0-9]{0,2})$/.exec(value)
    if(m&&Number(m[1])<=Number(m[2]))return m[1]+'–'+m[2]
  }
  throw Error('Invalid rep target.')
}
export type RoutineMove = Exercise & { tracking?: 'strength'|'duration'|'distance'; superset?: string; restSeconds?: number }
export function exportRoutine(workout: Workout) {
  return JSON.stringify({format:'gymquest-routine',version:1,routine:{name:workout.name,minutes:workout.minutes,moves:workout.moves.map((m:RoutineMove)=>({
    name:m.name,sets:m.sets,reps:m.reps,perSide:m.perSide,seconds:m.seconds,
    tracking:m.tracking,superset:m.superset,restSeconds:m.restSeconds
  }))}},null,2)
}
export const MAX_ROUTINE_IMPORT_BYTES=100_000
export function importRoutine(text:string, id:()=>string):Workout{
  if(new TextEncoder().encode(text).length>MAX_ROUTINE_IMPORT_BYTES)throw Error('Routine file is too large.')
  let raw:unknown
  try{raw=JSON.parse(text)}catch{throw Error('Paste a valid GymQuest routine file.')}
  const envelope=object(raw)
  if(envelope.format!=='gymquest-routine'||envelope.version!==1)throw Error('Unsupported routine format or version.')
  const routine=object(envelope.routine)
  if(!Array.isArray(routine.moves)||routine.moves.length<1||routine.moves.length>50)throw Error('A routine needs between 1 and 50 exercises.')
  const moves=routine.moves.map((item): RoutineMove=>{
    const m=object(item)
    if(m.perSide!==undefined&&typeof m.perSide!=='boolean')throw Error('Invalid per-side setting.')
    const seconds=m.seconds!==undefined?int(m.seconds,1,600,'seconds'):undefined
    const tracking=m.tracking
    if(tracking!==undefined&&tracking!=='strength'&&tracking!=='duration'&&tracking!=='distance')throw Error('Invalid tracking type.')
    const superset=m.superset!==undefined?validateName(m.superset,40,'superset'):undefined
    const restSeconds=m.restSeconds!==undefined?int(m.restSeconds,0,600,'rest time'):undefined
    return { name:validateName(m.name,40,'exercise name'),sets:int(m.sets,1,12,'sets'),reps:seconds?1:reps(m.reps),
      ...(m.perSide===true&&{perSide:true}),...(seconds&&{seconds}),...(tracking&&{tracking}),...(superset&&{superset}),...(restSeconds!==undefined&&{restSeconds}) }
  })
  // Never trust imported IDs or other fields (logs, account data, schedules, etc.).
  return {id:id(),name:validateName(routine.name,32,'routine name'),minutes:int(routine.minutes,1,600,'duration'),moves}
}
export function duplicateRoutine(workout:Workout, id:()=>string):Workout{
  const suffix=' (copy)'
  return {...structuredClone(workout),id:id(),name:workout.name.slice(0,32-suffix.length)+suffix}
}
export function createFolder(folders:RoutineFolder[],name:string,id:()=>string):RoutineFolder{
  const cleaned=validateName(name,32,'folder name')
  if(folders.some(f=>f.name.toLowerCase()===cleaned.toLowerCase()))throw Error('A folder with that name already exists.')
  return {id:id(),name:cleaned}
}
export function removeFolder(folders:RoutineFolder[],assignments:Record<string,string>,id:string){
  return {routineFolders:folders.filter(f=>f.id!==id),routineAssignments:Object.fromEntries(Object.entries(assignments).filter(([,folder])=>folder!==id))}
}
