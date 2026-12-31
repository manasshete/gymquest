import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial } from '../src/model.ts'
import { combineProgress } from '../src/progress.ts'
import { appendImportedWorkoutLogs, exportWorkoutCsv, exportWorkoutJson, MAX_WORKOUT_IMPORT_BYTES,
  parseWorkoutJson, previewWorkoutImport, workoutDateRange } from '../src/dataPortability.ts'

const day = '2026-12-31'
const log = {
  id:'one', day, seconds:180, workoutNote:'shared with nobody',
  workout:{id:'upper',name:'Workout "A"',minutes:30,moves:[
    {name:'Row',sets:2,reps:'8–10',perSide:true,tracking:'strength',superset:'pair',restSeconds:45},
    {name:'Walk',sets:2,reps:1,tracking:'distance',superset:'pair',seconds:30},
  ]},
  done:['0-0','1-1'],
  sets:{'0-0':{type:'warmup',kg:17.5,reps:8,rpe:6.5},'1-1':{type:'drop',distanceKm:.5,seconds:120,rpe:7}},
  notes:{0:'First line\nAnother "detail"',1:'Walk note'},
}
const file = (logs,extra={}) => JSON.stringify({format:'gymquest-workout-history',version:1,logs,...extra})
const copy = () => structuredClone(log)

test('round-trip preserves workout content, measurement metadata, notes, set types and IDs',()=>{
  assert.deepEqual(parseWorkoutJson(exportWorkoutJson([log])),[log])
  const old = {id:'old',day:'2025-01-02',seconds:1,workout:{id:'legacy',name:'Legacy',minutes:30,moves:[{name:'Squat',sets:1,reps:8}]},done:['0-0']}
  assert.deepEqual(parseWorkoutJson(exportWorkoutJson([old])),[old])
  assert.deepEqual(parseWorkoutJson('\uFEFF'+exportWorkoutJson([log])),[log])
})
test('exports are schema-whitelisted and never include whole data, hidden properties or unfinished draft values',()=>{
  const altered=copy()
  altered.userEmail='private@example.invalid'
  altered.authToken='private-credential'
  altered.workout.contact='another-person'
  altered.workout.moves[0].secret='private-data'
  altered.sets['0-0'].cache='private-cache'
  altered.sets['0-1']={kg:999,reps:100}
  const result=exportWorkoutJson([altered])
  assert.doesNotMatch(result,/private@example|private-credential|another-person|private-data|private-cache|999/)
  assert.deepEqual(parseWorkoutJson(result),[log])
})
test('reject malformed records, unknown fields, invalid dates, out-of-range values and unsupported formats',()=>{
  const cases=[
    '{}','null','{',file([log],{password:'secret'}),file([log],{version:2}),
    file([{...log,id:'abc:unsafe'}]),file([{...log,id:'x'.repeat(121)}]),file([{...log,day:'2026-02-29'}]),
    file([{...log,day:'2026-13-01'}]),file([{...log,seconds:-1}]),file([{...log,done:[]}]),
    file([{...log,done:['0-4']}]),file([{...log,done:['0-0','0-0']}]),
    file([{...log,sets:{'0-1':{kg:15}}}]),file([{...log,sets:{'0-0':{kg:1e15}}}]),
    file([{...log,sets:{'0-0':{rpe:20}}}]),file([{...log,sets:{'0-0':{type:'other'}}}]),
    file([{...log,sets:{'0-0':{seconds:86401}}}]),file([{...log,sets:{'0-0':{distanceKm:-.5}}}]),
    file([{...log,notes:{3:'outside the exercise list'}}]),file([{...log,workoutNote:'x'.repeat(501)}]),
    file([{...log,workout:{...log.workout,moves:Array(51).fill(log.workout.moves[0])}}]),
    file([{...log,workout:{...log.workout,moves:[{...log.workout.moves[0],sets:13}]}}]),
    file([{...log,workout:{...log.workout,moves:[{...log.workout.moves[0],tracking:'unknown'}]}}]),
    file([{...log,workout:{...log.workout,moves:[{...log.workout.moves[0],reps:'15–8'}]}}]),
    file([{...log,token:'unexpected'}]),
    '{"format":"gymquest-workout-history","version":1,"logs":[],"__proto__":{"polluted":true}}',
  ]
  for(const raw of cases) assert.throws(()=>parseWorkoutJson(raw),Error,raw.slice(0,100))
  assert.equal({}.polluted,undefined)
  assert.throws(()=>parseWorkoutJson(' '.repeat(MAX_WORKOUT_IMPORT_BYTES+1)),/size limit/)
  assert.throws(()=>parseWorkoutJson('🦄'.repeat(Math.floor(MAX_WORKOUT_IMPORT_BYTES/3))),/size limit/)
})
test('existing and pending IDs win, duplicates in input are skipped without changing old records',()=>{
  const data=initial(day)
  const existing={...log,workoutNote:'current edit'}
  const newer={...log,id:'two',day:'2027-01-01'}
  const deleted={...log,id:'three'}
  const pending={'log:three':{entry:{entry_key:'log:three',payload:null},importOnly:false}}
  const preview=previewWorkoutImport([log,newer,newer,deleted],[existing],pending)
  assert.equal(preview.duplicates,3)
  assert.deepEqual(preview.additions,[newer])
  const imported=appendImportedWorkoutLogs({...data,logs:[existing]},pending,[log,newer,newer,deleted],true)
  assert.equal(imported.count,1)
  assert.deepEqual(imported.data.logs,[newer,existing])
  assert.deepEqual(imported.pending['log:two'],{entry:{entry_key:'log:two',payload:newer},importOnly:true})
  assert.deepEqual(imported.pending['log:three'],pending['log:three'])
  assert.deepEqual(data.logs,[])
})
test('append-only sync retains unseen remote updates and tombstones rather than reviving deleted rows',()=>{
  const data=initial(day)
  const incoming=[log,{...log,id:'two'},{...log,id:'three'}]
  const imported=appendImportedWorkoutLogs(data,{},incoming,true)
  const remote=[
    {entry_key:'log:one',payload:{...log,workoutNote:'server record'}},
    {entry_key:'log:two',payload:null},
  ]
  const merged=combineProgress(imported.data,remote,imported.pending)
  assert.equal(merged.logs.length,2)
  assert.equal(merged.logs.find((row)=>row.id==='one').workoutNote,'server record')
  assert.equal(merged.logs.find((row)=>row.id==='two'),undefined)
  assert.equal(merged.logs.find((row)=>row.id==='three').id,'three')
  const guest=appendImportedWorkoutLogs(data,{},incoming,false)
  assert.deepEqual(guest.pending,{})
  assert.equal(guest.data.logs.length,3)
})
test('date range is inclusive and invalid/reversed date ranges are rejected',()=>{
  const older={...log,id:'old',day:'2025-01-01'}
  assert.deepEqual(workoutDateRange([older,log],day,day),[log])
  assert.deepEqual(workoutDateRange([older,log],'',day),[older,log])
  assert.throws(()=>workoutDateRange([log],'2027-01-01',day),/Start date/)
  assert.throws(()=>workoutDateRange([log],'2026-02-29',''),/calendar date/)
})
test('CSV exports only completed sets with units, advanced metadata, escaped text and formula injection protection',()=>{
  const fixture=copy()
  fixture.workout.name='=SUM(A1:A2)'
  fixture.workout.moves[0].name='  +HYPERLINK("x")'
  fixture.notes[0]='\t@bad\n"quoted"'
  fixture.workoutNote='＠danger'
  fixture.sets['0-1']={kg:999,reps:100}
  const csv=exportWorkoutCsv([fixture])
  assert.ok(csv.startsWith('\uFEFF"log_id","date","workout","workout_seconds"'))
  assert.doesNotMatch(csv,/999/)
  assert.ok(csv.includes('"\'=SUM(A1:A2)"'))
  assert.ok(csv.includes('"\'  +HYPERLINK(""x"")"'))
  assert.ok(csv.includes('"\'\t@bad\n""quoted"""'))
  assert.ok(csv.includes('"\'＠danger"'))
  assert.ok(csv.includes('"warmup","true","17.5","8","","","6.5"'))
  assert.ok(csv.includes('"distance","drop","false","","","120","0.5","7"'))
})
