import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildCoachReport, repRange } from '../src/coachInsights.ts'
const today = '2026-12-31'
function session(day, values, options = {}) {
  const exercise = { name: 'Bench Press', sets: values.length, reps: '8–12', ...options.exercise }
  return {
    id: options.id ?? 'log-' + day, day, seconds: 1200,
    workout: { id: 'test-plan', name: 'Strength workout', minutes: 25, moves: [exercise] },
    done: options.done ?? values.map((_, i) => '0-' + i),
    sets: Object.fromEntries(values.map((record,i) => ['0-' + i, record])),
  }
}
const weighted = (reps, kg = 40, extra = {}) => ({ reps, kg, ...extra })
const good = [weighted(12), weighted(12), weighted(12)]
const earlier = session('2026-12-26', good)
const latest = session('2026-12-30', good)
const decision = logs => buildCoachReport(logs, today).suggestions[0]

test('rep range parses plain and unicode ranges and rejects malformed/reversed/atypical targets', () => {
  assert.deepEqual(repRange(10), { min:10,max:10 })
  assert.deepEqual(repRange('8 – 12'), { min:8,max:12 })
  assert.deepEqual(repRange('5-8'), { min:5,max:8 })
  for(const value of ['amrap','8-3','0-8', '12.5', '5-50']) assert.equal(repRange(value), undefined)
})
test('load advice requires two distinct complete, comparable sessions; not just one or same date', () => {
  assert.equal(decision([latest]).decision,'hold')
  assert.equal(decision([latest,{...latest,id:'second'}]).decision,'hold')
  assert.equal(decision([earlier,latest]).decision,'load')
  assert.match(decision([earlier,latest]).action,/no more than 5%/)
  assert.match(decision([earlier,latest]).action,/if the sets felt controlled/i)
})
test('recorded warm-up set is excluded from working set progression and volume', () => {
  const warm = session('2026-12-30',[weighted(8,15,{type:'warmup'}), ...good])
  const report = buildCoachReport([earlier,warm],today)
  assert.equal(report.suggestions[0].decision,'load')
  assert.equal(report.current.checkedSets,7)
  assert.equal(report.current.workingSets,6)
  assert.equal(report.current.volumeKg,6*12*40)
})
test('incomplete, missing, and unchecked data cannot justify progression', () => {
  const partial = session('2026-12-30',good,{done:['0-0','0-1']})
  const unknown = session('2026-12-30',[{reps:12}, {reps:12}, {reps:12}])
  const legacy = {...latest, sets:undefined}
  for(const row of [partial,unknown,legacy]) assert.equal(decision([earlier,row]).decision,'log')
  assert.equal(buildCoachReport([partial],today).current.volumeKg,960)
})
test('failure, drop and high RPE prevent increasing load in either exposure', () => {
  for(const extra of [{type:'drop'}, {type:'failure'}, {rpe:9}]) {
    const high = session('2026-12-30',[weighted(12,40,extra),...good.slice(1)])
    assert.equal(decision([earlier,high]).decision,'hold')
    const prior = {...high,day:'2026-12-26',id:'prior'}
    assert.equal(decision([prior,latest]).decision,'hold')
  }
})
test('missed minimum, retargeting, mixed/changed loading and stale logs hold', () => {
  const variants = [
    session('2026-12-30',[weighted(7),...good.slice(1)]),
    session('2026-12-30',good,{exercise:{reps:'5-8'}}),
    session('2026-12-30',[weighted(12,45),...good.slice(1)]),
    session('2026-12-30',good.map(s=>({...s,kg:42}))),
    session('2026-12-30',good.slice(1))
  ]
  for(const item of variants) assert.equal(decision([item,earlier]).decision,'hold')
  assert.equal(decision([session('2026-11-30',good),session('2026-11-28',good)]).decision,'hold')
})
test('reps progress within planned range before changing load and does not recommend after regression', () => {
  const prev = session('2026-12-26',[weighted(8),weighted(9)])
  const curr = session('2026-12-30',[weighted(9),weighted(10)])
  assert.equal(decision([prev,curr]).decision,'reps')
  assert.match(decision([prev,curr]).action,/without going beyond/)
  assert.equal(decision([{...curr,id:'a',day:'2026-12-26'},{...prev,id:'b',day:'2026-12-30'}]).decision,'hold')
})
test('explicit zero added weight is distinguished from unlogged weight; no load increase recommended', () => {
  const sets=[weighted(12,0),weighted(12,0)]
  const report=buildCoachReport([session('2026-12-25',sets),session('2026-12-30',sets)],today)
  assert.equal(report.suggestions[0].title,'Rep target achieved')
  assert.equal(report.suggestions[0].decision,'hold')
  assert.equal(report.current.volumeKg,0)
  assert.equal(report.current.weightedSets,0)
  assert.equal(report.current.loggedReps,48)
})
test('duration/distance use actual tracked values only and never produce strength recommendations', () => {
  const rows=[
    session('2026-12-30',[{seconds:30, reps:99},{seconds:20,kg:45,reps:22}],{exercise:{name:'Plank',tracking:'duration'}}),
    session('2026-12-29',[{seconds:200,distanceKm:0.8},{distanceKm:0.1}],{exercise:{name:'Run',tracking:'distance'}}),
    session('2026-12-28',[{kg:12,reps:8}],{exercise:{name:'Legacy timed',seconds:30}})
  ]
  const report=buildCoachReport(rows,today)
  assert.equal(report.suggestions.length,0)
  assert.equal(report.current.loggedReps,0)
  assert.equal(report.current.volumeKg,0)
  assert.equal(report.current.durationSeconds,250)
  assert.equal(report.current.distanceKm,0.9)
})
test('weekly windows do not double count duplicate IDs, checkmark IDs or future/invalid dates; per-side volume is explicit', () => {
  const row=session('2026-12-31',[weighted(5,10),weighted(5,30)],{done:['0-0','0-0','0-3','1-0','-1-0','bogus'],exercise:{perSide:true}})
  const report=buildCoachReport([row,row,session('2026-12-24',good),session('2027-01-01',good),session('2026-02-30',good)],today)
  assert.equal(report.current.days,1)
  assert.equal(report.current.checkedSets,1)
  assert.equal(report.current.volumeKg,100)
  assert.equal(report.current.loggedReps,10)
  assert.equal(report.previous.sessions,1)
  assert.equal(buildCoachReport([], 'invalid-day').current.sessions,0)
})
test('recovery wording is based only on logged consecutive dates, not physiological predictions', () => {
  const rows=['2026-12-28','2026-12-29','2026-12-30'].map(day=>session(day,good))
  const report=buildCoachReport(rows,today)
  assert.equal(report.consecutive,3)
  assert.match(report.recoveryNote,/3 consecutive calendar days/)
  assert.match(report.recoveryNote,/logs alone cannot measure muscle recovery/)
})
