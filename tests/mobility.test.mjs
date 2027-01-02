import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mobilityPlan,mobilityRegions,completedWorkout,secondsLeft,mobilitySeconds} from '../src/mobility.ts'
import {prepareSplit,splits} from '../src/splits.ts'
const workout=(...names)=>({id:'test',name:'Routine',minutes:30,moves:names.map(name=>({name,sets:2,reps:10}))})
test('warm-up begins with gradual activity, then dynamic movement for target regions',()=>{
  const chest=mobilityPlan(workout('Bench Press'),'warmup')
  assert.equal(chest[0].seconds,300)
  assert(chest.some(s=>s.id==='chest-open'))
  assert(chest.some(s=>s.id==='circles'))
  assert(!chest.some(s=>s.id==='squats'))
  assert(chest.slice(1).every(s=>s.seconds<=45))
})
test('cooldown uses actual completed muscle groups, bilateral static stretches after light activity',()=>{
  const logged={workout:workout('Bench Press','Leg Press'),done:['1-0']}
  const cooldown=mobilityPlan(completedWorkout(logged),'cooldown')
  assert.equal(cooldown[0].id,'cool-walk')
  assert(cooldown.some(s=>s.id==='calf-left'))
  assert(cooldown.some(s=>s.id==='calf-right'))
  assert(!cooldown.some(s=>s.id==='chest-stretch-left'))
  assert(cooldown.slice(1).every(s=>s.seconds===25))
})
test('all six focus split routines and calisthenics get relevant deduplicated guides',()=>{
  const {workouts}=prepareSplit(splits.at(-1),[])
  for(const w of workouts)for(const phase of ['warmup','cooldown']){
    const steps=mobilityPlan(w,phase)
    assert.equal(new Set(steps.map(s=>s.id)).size,steps.length)
    assert(mobilitySeconds(steps)>=300)
  }
  assert(mobilityRegions(workout('Wall handstand')).includes('wrists'))
  assert(mobilityRegions(workout('Strict bar muscle-up')).includes('back'))
})
test('quick and custom workouts have usable guidance; no workout mutations; timer catches up and clamps',()=>{
  assert(mobilityPlan(workout(),'warmup').length>1)
  const custom=workout('My exercise'),snapshot=structuredClone(custom)
  assert.deepEqual(mobilityRegions(custom,[{name:'My exercise',muscle:'Quadriceps',equipment:'Bodyweight'}]),['legs'])
  assert.deepEqual(custom,snapshot)
  assert.equal(secondsLeft(10000,8500),2)
  assert.equal(secondsLeft(10000,20000),0)
})
