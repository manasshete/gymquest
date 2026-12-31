import test from 'node:test'
import assert from 'node:assert/strict'
import {catalogWithCustom,exerciseCatalog,filterExercises,makeCustomExercise,libraryMove,exerciseHistory,exportRoutine,importRoutine,duplicateRoutine,createFolder,removeFolder} from '../src/routineLibrary.ts'

const routine={id:'original',name:'Strength',minutes:45,moves:[
 {name:'Bench Press',sets:3,reps:'6–10',restSeconds:90,tracking:'strength'},
 {name:'Plank',sets:2,reps:1,seconds:30,tracking:'duration',perSide:true},
]}
test('routine export/import creates fresh id and preserves valid exercise fields without private data',()=>{
 const json=exportRoutine({...routine,logs:['private'],photo:'secret'})
 assert.equal(json.includes('private'),false)
 assert.equal(json.includes('secret'),false)
 const imported=importRoutine(json,()=> 'new')
 assert.deepEqual(imported,{...routine,id:'new'})
 assert.notEqual(imported.moves,routine.moves)
})
test('routine import rejects wrong version, oversize payload, invalid ranges/fields, empty and malformed files',()=>{
 for(const bad of ['{}','bad',' '.repeat(100001),JSON.stringify({format:'gymquest-routine',version:2,routine})]){
   assert.throws(()=>importRoutine(bad,()=> 'new'))
 }
 for(const changes of [{sets:13},{reps:'10-2'},{name:''},{restSeconds:-1},{seconds:601},{tracking:'invalid'},{perSide:'true'}]){
  const value={...routine,moves:[{...routine.moves[0],...changes}]}
  assert.throws(()=>importRoutine(exportRoutine(value),()=> 'new'))
 }
 assert.throws(()=>importRoutine(exportRoutine({...routine,moves:[]}),()=> 'new'))
 const invalid=JSON.parse(exportRoutine(routine));invalid.routine.minutes=601
 assert.throws(()=>importRoutine(JSON.stringify(invalid),()=> 'new'))
})
test('routine duplication is independent; folder deletion keeps routines and unrelated folder assignments',()=>{
 const duplicated=duplicateRoutine(routine,()=> 'copy')
 assert.equal(duplicated.id,'copy');assert.equal(duplicated.name,'Strength (copy)')
 duplicated.moves[0].name='Changed'
 assert.equal(routine.moves[0].name,'Bench Press')
 const f1=createFolder([],'  Strength ',()=> 'f1')
 const f2=createFolder([f1],'Cardio',()=> 'f2')
 assert.deepEqual(f1,{id:'f1',name:'Strength'})
 assert.throws(()=>createFolder([f1],'strength',()=> 'f3'))
 assert.deepEqual(removeFolder([f1,f2],{a:'f1',b:'f2',c:'f1'},'f1'),{routineFolders:[f2],routineAssignments:{b:'f2'}})
})
test('exercise catalog is extensive, normalized filters include secondary muscle; timed defaults are valid',()=>{
 assert.ok(exerciseCatalog.length>=80)
 assert.ok(filterExercises(exerciseCatalog,'bench','Barbell','Triceps').some(e=>e.name==='Bench Press'))
 assert.ok(filterExercises(exerciseCatalog,'','Cardio machine','Cardio').length>=3)
 const plank=exerciseCatalog.find(e=>e.name==='Plank')
 assert.deepEqual(libraryMove(plank),{name:'Plank',sets:3,reps:1,seconds:30})
})
test('custom exercises validate names, avoid normalized duplicates and retain metadata',()=>{
 const custom=makeCustomExercise(exerciseCatalog,'  My lift ','Core','Other','Use low resistance.',true)
 assert.equal(custom.name,'My lift');assert.equal(custom.seconds,30)
 const merged=catalogWithCustom([custom,custom])
 assert.equal(merged.length,exerciseCatalog.length+1)
 assert.throws(()=>makeCustomExercise(merged,'my lift','Other','Other','',false))
 assert.throws(()=>makeCustomExercise(merged,'Bench Press','Other','Other','',false))
 assert.deepEqual(filterExercises(merged,'my lift','Other','Core'),[custom])
})
test('exercise history counts only completed sets and distinguishes planned duration from actual',()=>{
 const logs=[{id:'1',day:'2026-12-30',workout:routine,seconds:200,done:['0-0','0-2','1-0'],sets:{'0-0':{reps:8,kg:60},'0-1':{reps:9,kg:90}}}]
 assert.deepEqual(exerciseHistory(logs,'bench press')[0].records,[{reps:8,kg:60},{}])
 assert.equal(exerciseHistory(logs,'bench press')[0].completed,2)
 assert.deepEqual(exerciseHistory(logs,'plank')[0].records,[{targetSeconds:30}])
 assert.deepEqual(exerciseHistory(logs,'Squat'),[])
})
