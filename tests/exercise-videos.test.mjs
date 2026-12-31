import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {skills,starters} from '../src/calisthenics.ts'
import {exerciseCatalog} from '../src/routineLibrary.ts'
import {initial} from '../src/model.ts'
import {splits,prepareSplit} from '../src/splits.ts'
import {programs,routines} from '../src/programs.ts'
const entries=JSON.parse(readFileSync(new URL('../src/media/manifest.json',import.meta.url)))
const key=name=>name.trim().toLowerCase().replace(/[-\s]+/g,' ')
const alias=new Map()
for(const entry of entries) for(const name of entry.aliases) {
  assert.ok(!alias.has(key(name)),'Duplicate alias '+name)
  alias.set(key(name),entry)
}
test('all built-in gym and home exercises plus every calisthenics progression have exact mapped videos',()=>{
  for(const e of exerciseCatalog) assert.ok(alias.has(key(e.name)),e.name)
  for(const s of [...skills,...starters]) for(const stage of s.stages) assert.ok(alias.has(key(stage.move.name)),stage.move.name)
  for(const workout of [...initial('2026-12-31').workouts,...splits.flatMap(s=>prepareSplit(s,[]).workouts),...programs.flatMap(p=>p.workouts),...routines])
    for(const move of workout.moves??workout.workout?.moves??[]) assert.ok(alias.has(key(move.name)),move.name)
  assert.equal(alias.has('unknown custom exercise'),false)
})
test('bundled clips are MP4, attributed, and respect Android signed-page size budget',()=>{
  let bytes=0
  for(const clip of entries) {
    const path=new URL('../src/media/'+clip.slug+'.mp4',import.meta.url)
    const file=readFileSync(path)
    assert.equal(file.subarray(4,8).toString(),'ftyp',clip.slug)
    assert.ok(clip.seconds>=2&&clip.seconds<=30,clip.slug)
    assert.ok(clip.author&&clip.license&&clip.kind,clip.slug)
    if(clip.author!=='GymQuest') assert.ok(clip.original.startsWith('https://')&&clip.licenseUrl.startsWith('https://')&&clip.source.startsWith('https://'),clip.slug)
    bytes+=statSync(path).size
  }
  assert.ok(bytes<7_000_000, `Video assets exceed budget: ${bytes}`)
})
