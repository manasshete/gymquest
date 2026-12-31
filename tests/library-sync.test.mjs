import {test} from 'node:test'
import assert from 'node:assert/strict'
import { initial } from '../src/model.ts'
import { recordChanges, combineProgress, upgradeLibraryQueue, importProgress } from '../src/progress.ts'
import { libraryEntries } from '../src/librarySync.ts'

const base=initial('2026-12-31')
const w=(id,name=id)=>({id,name,minutes:25,moves:[{name:'Pull-up',sets:3,reps:5}]})
const f={id:'my-folder',name:'Gym'}
const e={name:'Élévation latérale',muscle:'Shoulders',equipment:'Dumbbell',custom:true}
const rows=q=>Object.values(q).map(x=>x.entry)
const withLibrary={...base,workouts:[w('local'),...base.workouts],routineFolders:[f],routineAssignments:{local:f.id},customExercises:[e]}

test('legacy device imports only library additions and changed templates, without replacing explicit pending entries',()=>{
  assert.equal(Object.keys(upgradeLibraryQueue(base,{})).length,0)
  assert.ok(!Object.keys(importProgress(base)).some(k=>k.startsWith('lib')))
  const altered={...withLibrary,workouts:withLibrary.workouts.map(r=>r.id==='upper'?{...r,name:'My upper'}:r)}
  const deleted=recordChanges(withLibrary,{...withLibrary,workouts:base.workouts},{})
  const pending=upgradeLibraryQueue(altered,deleted)
  assert.equal(pending['libroutine:local'].entry.payload,null)
  assert.equal(pending['libroutine:local'].importOnly,false)
  assert.equal(pending['libroutine:upper'].entry.payload.name,'My upper')
  assert.equal(pending['libroutine:upper'].importOnly,true)
  assert.equal(pending['libfolder:my-folder'].entry.payload.name,'Gym')
  assert.equal(pending['libassign:local'].entry.payload.folderId,'my-folder')
  assert.equal(Object.keys(pending).filter(k=>k.startsWith('libexercise:')).length,1)
})

test('two devices combine independent routine, folder and Unicode custom exercise edits',()=>{
  const a=withLibrary
  const b={...base,workouts:[w('other'),...base.workouts],routineFolders:[{id:'other-folder',name:'Home'}]}
  const pending=recordChanges(base,b,{})
  const remote=rows(recordChanges(base,a,{}))
  const result=combineProgress(b,remote,pending)
  assert.ok(result.workouts.some(w=>w.id==='local'))
  assert.ok(result.workouts.some(w=>w.id==='other'))
  assert.deepEqual(result.routineFolders.map(f=>f.id).sort(),['my-folder','other-folder'])
  assert.equal(result.routineAssignments.local,'my-folder')
  assert.deepEqual(result.customExercises,[e])
  assert.deepEqual(result.plan,base.plan)
})

test('remote edits and tombstones win against stale initial import; deletion preserves log snapshots and active workout',()=>{
  const local={...withLibrary,plan:['local',...base.plan.slice(1)],swaps:{'2026-12-31':'local'},
    active:{workout:w('local'),done:['0-0'],start:null,elapsed:35},
    logs:[{id:'old-log',day:'2026-12-30',workout:w('local'),done:['0-0'],seconds:35}]}
  const remote=[
    {entry_key:'libroutine:local',payload:null},
    {entry_key:'libfolder:my-folder',payload:null},
    {entry_key:'libroutine:upper',payload:{...base.workouts.find(w=>w.id==='upper'),name:'Remote upper'}},
    {entry_key:'libassign:local',payload:null},
    {entry_key:'log:old-log',payload:local.logs[0]},
    {entry_key:[...libraryEntries(local).keys()].find(k=>k.startsWith('libexercise:')),payload:null},
  ]
  const result=combineProgress(local,remote,upgradeLibraryQueue(local,{}))
  assert.ok(!result.workouts.some(w=>w.id==='local'))
  assert.equal(result.workouts.find(w=>w.id==='upper').name,'Remote upper')
  assert.deepEqual(result.routineFolders,[])
  assert.deepEqual(result.routineAssignments,{})
  assert.deepEqual(result.customExercises,[])
  assert.equal(result.plan[0],'')
  assert.deepEqual(result.plan.slice(1),base.plan.slice(1))
  assert.deepEqual(result.swaps,{})
  assert.deepEqual(result.active,local.active)
  assert.deepEqual(result.logs,local.logs)
})

test('explicit offline changes override fetched older state without touching unrelated entries',()=>{
  const after={...withLibrary,workouts:withLibrary.workouts.map(r=>r.id==='local'?{...r,name:'Offline edit'}:r)}
  const remote=rows(upgradeLibraryQueue(withLibrary,{}))
  const pending=recordChanges(withLibrary,after,{})
  assert.deepEqual(Object.keys(pending),['libroutine:local'])
  assert.equal(combineProgress(after,remote,pending).workouts.find(w=>w.id==='local').name,'Offline edit')
})

test('folder deletion leaves its routines intact and removes orphan assignments across devices',()=>{
  const pending=recordChanges(withLibrary,{...withLibrary,routineFolders:[],routineAssignments:{}},{})
  assert.deepEqual(Object.keys(pending).sort(),['libassign:local','libfolder:my-folder'])
  const result=combineProgress(withLibrary,rows(upgradeLibraryQueue(withLibrary,{})),pending)
  assert.ok(result.workouts.some(w=>w.id==='local'))
  assert.deepEqual(result.routineAssignments,{})
  assert.deepEqual(result.routineFolders,[])
})

test('invalid synced shapes do not destroy existing local entities',()=>{
  const result=combineProgress(withLibrary,[{entry_key:'libroutine:local',payload:{id:'local',name:'Bad',moves:[]}},
    {entry_key:'libfolder:my-folder',payload:{id:'wrong',name:'Other'}}],{})
  assert.deepEqual(result.workouts,withLibrary.workouts)
  assert.deepEqual(result.routineFolders,[f])
})


test('invalid local edits are not mistaken for explicit deletions',()=>{
  const invalid={...withLibrary,workouts:withLibrary.workouts.map(r=>r.id==='local'?{...r,moves:[]}:r)}
  assert.ok(!recordChanges(withLibrary,invalid,{})['libroutine:local'])
})
