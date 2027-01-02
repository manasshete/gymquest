import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compactPreviousSet} from '../src/tracking.ts'
import {chartRange} from '../src/analytics.ts'
import {normalizePreferences} from '../src/preferences.ts'
import {confirmSetFeedback} from '../src/interactionFeedback.ts'
test('previous column uses current unit and never fills missing values with zero',()=>{
 assert.equal(compactPreviousSet(undefined,'strength'),'—')
 assert.equal(compactPreviousSet({kg:25,reps:8},'strength'),'25 × 8')
 assert.equal(compactPreviousSet({reps:3},'strength'),'3 reps')
 assert.equal(compactPreviousSet({kg:45.359237,reps:10},'strength',normalizePreferences({weightUnit:'lb'})),'100 × 10')
 assert.equal(compactPreviousSet({seconds:30},'duration'),'30s')
 assert.equal(compactPreviousSet({distanceKm:1.609344,seconds:120},'distance',normalizePreferences({distanceUnit:'mi'})),'1 mi / 120s')
 assert.equal(compactPreviousSet({kg:50},'duration'),'—')
})
test('bars start at zero and line display range contains actual recorded values',()=>{
 const points=[60,61,62].map(value=>({value,label:'day',detail:'date'}))
 assert.deepEqual(chartRange(points),{min:0,max:62})
 const range=chartRange(points,'line')
 assert(range.min<60&&range.min>0&&range.max>62)
 assert.deepEqual(chartRange([]),{min:0,max:1})
 assert.deepEqual(chartRange([{value:0,label:'1',detail:'1'}],'line'),{min:0,max:1})
})
test('feedback respects opt-out and never disrupts logging if unsupported; native bridge preferred',()=>{
 assert.equal(normalizePreferences({haptics:false}).haptics,false)
 assert.equal(normalizePreferences({haptics:'false'}).haptics,true)
 const beforeWindow=Object.getOwnPropertyDescriptor(globalThis,'window')
 const beforeNavigator=Object.getOwnPropertyDescriptor(globalThis,'navigator')
 const calls=[]
 try{
  Object.defineProperty(globalThis,'window',{configurable:true,value:{}})
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{vibrate:ms=>calls.push(ms)}})
  confirmSetFeedback(false);assert.deepEqual(calls,[])
  confirmSetFeedback(true);assert.deepEqual(calls,[14])
  globalThis.window.GymQuestHaptics={completeSet:()=>calls.push('native')}
  confirmSetFeedback(true);assert.deepEqual(calls,[14,'native'])
  globalThis.window.GymQuestHaptics={completeSet:()=>{throw Error('unavailable')}}
  assert.doesNotThrow(()=>confirmSetFeedback(true))
 }finally{
  if(beforeWindow)Object.defineProperty(globalThis,'window',beforeWindow);else delete globalThis.window
  if(beforeNavigator)Object.defineProperty(globalThis,'navigator',beforeNavigator);else delete globalThis.navigator
 }
})
