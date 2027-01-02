import {test} from 'node:test'
import assert from 'node:assert/strict'
import {quickStrengthSet,logQuickStrengthSet,undoQuickStrengthSet,sessionLog} from '../src/tracking.ts'

const workout={id:'quick',name:'Strength',minutes:40,moves:[{name:'Bench Press',sets:3,reps:10},{name:'Plank',sets:2,reps:1,seconds:30}]}
const base={workout,done:[],start:1000,elapsed:0,restSeconds:90}
const history={id:'prior',day:'2027-01-01',workout,seconds:300,done:['0-0','0-1'],sets:{'0-0':{kg:40,reps:10,rpe:8},'0-1':{kg:42.5,reps:8},'0-2':{kg:500,reps:100}}}

test('first repeat comes from corresponding completed history, not planned or unfinished values',()=>{
 const first=quickStrengthSet(base,0,[history])
 assert.deepEqual(first,{id:'0-0',source:'last-session',metrics:{kg:40,reps:10}})
 assert.equal(quickStrengthSet(base,0,[]),undefined)
 assert.equal(quickStrengthSet(base,1,[history]),undefined)
 const completed=logQuickStrengthSet(base,first,[history],5000)
 assert.deepEqual(completed.sets,{'0-0':{kg:40,reps:10}})
 assert.deepEqual(completed.done,['0-0'])
 assert.equal(completed.restUntil,95000)
 assert.equal(base.sets,undefined)
 const repeat=quickStrengthSet(completed,0,[history])
 assert.deepEqual(repeat,{id:'0-1',source:'last-set',metrics:{kg:40,reps:10}})
 assert.equal(logQuickStrengthSet(completed,first,[history],5100),completed)
 const next=logQuickStrengthSet(completed,repeat,[history],96000)
 assert.deepEqual(sessionLog(next,'2027-01-02','saved',97000).sets,{'0-0':{kg:40,reps:10},'0-1':{kg:40,reps:10}})
})

test('manual draft takes precedence; exact canonical weight and intentional blank load survive',()=>{
 const partial={...base,sets:{'0-0':{kg:25}}}
 assert.equal(quickStrengthSet(partial,0,[history]),undefined)
 const cleared={...base,sets:{'0-0':{}}}
 assert.equal(quickStrengthSet(cleared,0,[history]),undefined)
 const entered={...base,sets:{'0-0':{kg:45.359237,reps:6,type:'failure',rpe:10}}}
 const first=quickStrengthSet(entered,0,[history])
 assert.equal(first.source,'entered')
 const next=logQuickStrengthSet(entered,first,[history],5000)
 assert.deepEqual(next.sets['0-0'],entered.sets['0-0'])
 assert.deepEqual(quickStrengthSet(next,0,[history]).metrics,{kg:42.5,reps:8})
 const bodyweight={...base,sets:{'0-0':{reps:12}}}
 assert.deepEqual(quickStrengthSet(bodyweight,0,[history]).metrics,{reps:12})
})

test('no guesses from special sets, unfinished history, mismatched tracking or invalid values',()=>{
 assert.equal(quickStrengthSet(base,0,[{...history,sets:{'0-0':{kg:20,reps:10,type:'warmup'}}}]),undefined)
 assert.equal(quickStrengthSet(base,0,[{...history,done:['0-1']}]),undefined)
 assert.equal(quickStrengthSet(base,0,[{...history,workout:{...workout,moves:[{...workout.moves[0],tracking:'duration'}]}}]),undefined)
 assert.equal(quickStrengthSet(base,0,[{...history,sets:{'0-0':{kg:40,reps:0}}}]),undefined)
})

test('undo restores exact draft and only the timer that quick logging started',()=>{
 const original={...base,restUntil:4000,sets:{'0-0':{kg:25,reps:10,rpe:7}}}
 const q=quickStrengthSet(original,0,[])
 const result=logQuickStrengthSet(original,q,[],5000)
 const undo={id:q.id,prior:original.sets[q.id],recorded:result.sets[q.id],restBefore:original.restUntil,restAfter:result.restUntil}
 assert.deepEqual(undoQuickStrengthSet(result,undo),original)
 const addedTime={...result,restUntil:110000}
 assert.equal(undoQuickStrengthSet(addedTime,undo).restUntil,110000)
 assert.equal(undoQuickStrengthSet(original,undo),original)
})

test('rest off, per-exercise overrides, shared workouts and supersets keep existing rules',()=>{
 const active={...base,restSeconds:0}
 assert.equal(logQuickStrengthSet(active,quickStrengthSet(active,0,[history]),[history],5000).restUntil,undefined)
 const paired={...base,shared:{room:'r',session:'s'},workout:{...workout,moves:[{...workout.moves[0],superset:'g',restSeconds:30},{...workout.moves[1],superset:'g'}]}}
 const first=logQuickStrengthSet(paired,quickStrengthSet(paired,0,[history]),[history],5000)
 assert.equal(first.restUntil,undefined)
 assert.deepEqual(first.shared,paired.shared)
})
