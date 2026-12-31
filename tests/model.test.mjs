import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, planned, reminderPlan, stats, toggle, weekOf, shift, elapsedMs, duration } from '../src/model.ts'
import { prepareSplit, splits } from '../src/splits.ts'
import { exerciseGuide } from '../src/exerciseGuides.ts'

test('every built-in exercise has a guide and unfamiliar names have no fallback image', () => {
  const routines = initial('2026-12-29').workouts
  for (const split of splits) routines.push(...prepareSplit(split, []).workouts)
  for (const { moves } of routines) {
    for (const { name } of moves) assert.ok(exerciseGuide(name)?.instructions, name)
  }
  assert.equal(exerciseGuide('  chest supported ROW  ').index, 1)
  assert.equal(exerciseGuide('Custom exercise'), undefined)
})

test('each split has a complete week and preserves edited and custom routines', () => {
  const existing = initial('2026-12-29').workouts
  const edited = { ...existing[0], name: 'Personal upper body' }
  const custom = { ...existing[1], id: 'custom', name: 'My routine' }
  for (const [index, split] of splits.entries()) {
    const result = prepareSplit(split, [edited, custom])
    assert.equal(result.goal, [4, 3, 3, 6, 6][index])
    assert.equal(result.plan.length, 7)
    assert.ok(result.plan.every((id) => !id || result.workouts.some((w) => w.id === id)))
    assert.ok(result.workouts.includes(custom))
    assert.ok(result.workouts.includes(edited))
    assert.equal(prepareSplit(split, result.workouts).workouts.length, result.workouts.length)
  }
})

const today = '2026-12-29'
test('reminder flags respect swaps, completed workouts and both kinds of check-in', () => {
  const data = initial(today)
  const tomorrow = shift(today, 1)
  data.swaps[today] = ''
  data.swaps[tomorrow] = data.workouts[0].id
  data.logs = [{ day: today }]
  data.focus = [{ name: 'Private habit', alternative: 'Private note', days: { [today]: false } }]
  const plan = reminderPlan(data, today)
  assert.deepEqual(plan.swaps, { [today]: false, [tomorrow]: true })
  assert.equal(plan.workoutDone, today)
  assert.equal(plan.habitDone, today)
  assert.equal(plan.habitActive, true)
  assert.ok(!JSON.stringify(plan).includes('Private'))
  data.focus[0].days[today] = true
  assert.equal(reminderPlan(data, today).habitDone, today)
  assert.equal(reminderPlan(data, tomorrow).habitDone, '')
  data.focus[0].finished = today
  assert.equal(reminderPlan(data, tomorrow).habitActive, false)
})
test('week crosses year boundary and starts Monday', () => {
  assert.deepEqual(weekOf(today), [
    '2026-12-28',
    '2026-12-29',
    '2026-12-30',
    '2026-12-31',
    '2027-01-01',
    '2027-01-02',
    '2027-01-03',
  ])
  assert.equal(shift('2024-02-28', 1), '2024-02-29')
})
test('weekly default has four planned days and a one-day swap does not repeat', () => {
  for (const start of weekOf(today)) {
    const d = initial(start)
    assert.equal(weekOf(start).filter((k) => planned(d, k)).length, 4)
    assert.equal(planned(d, start).id, 'split-upper-a')
    d.swaps[start] = ''
    assert.equal(planned(d, start), undefined)
    assert.equal(planned(d, shift(start, 7)).id, 'split-upper-a')
  }
})
test('streak counts distinct training days and expires after a gap', () => {
  const d = initial(today)
  d.logs = [today, today, shift(today, -1), shift(today, -2), shift(today, -4)].map((day) => ({ day }))
  assert.deepEqual(stats(d, today), { weekly: 2, streak: 3, xp: 500, level: 2 })
  assert.equal(stats(d, shift(today, 1)).streak, 3)
  assert.equal(stats(d, shift(today, 2)).streak, 0)
})
test('undoing a habit removes the XP', () => {
  const d = initial(today)
  d.checks[today] = toggle([], 'water')
  assert.equal(stats(d, today).xp, 10)
  d.checks[today] = toggle(d.checks[today], 'water')
  assert.equal(stats(d, today).xp, 0)
})
test('paused time is excluded and long durations display hours', () => {
  assert.equal(elapsedMs({ start: null, elapsed: 65000 }, 70000), 65000)
  assert.equal(elapsedMs({ start: 70000, elapsed: 65000 }, 71000), 66000)
  assert.equal(duration(65), '01:05')
  assert.equal(duration(3665), '01:01:05')
})

test('back and shoulder focus matches the agreed six-day schedule without changing the default', () => {
  const split = splits.find(s => s.label === 'Back & Shoulder Focus · 6 days')
  assert.ok(split)
  const data = initial(today)
  const result = prepareSplit(split, data.workouts)
  assert.equal(result.goal, 6)
  assert.deepEqual(result.plan.map(id => result.workouts.find(w => w.id === id)?.name ?? 'Rest'), [
    'Chest + Triceps', 'Back + Biceps', 'Legs (Focus Split)', 'Shoulders', 'Core + Abs', 'Back + Shoulders', 'Rest',
  ])
  assert.deepEqual(result.workouts.slice(-data.workouts.length), data.workouts)
  assert.equal(prepareSplit(split, result.workouts).workouts.length, result.workouts.length)
  assert.equal(data.goal, 4)
})
