import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, stats } from '../src/model.ts'
import { combineProgress, recordChanges, importProgress } from '../src/progress.ts'

const day = '2026-12-29'
const start = initial(day)
const workout = { id: 'a', day, workout: start.workouts[0], seconds: 25, done: ['0-0'] }
const rows = (pending) => Object.values(pending).map((item) => item.entry)

test('a first sync preserves remote deletions and edits while importing local-only workouts', () => {
  const local = { ...start, logs: [workout, { ...workout, id: 'b' }], checks: { [day]: ['water'] } }
  const remote = [
    { entry_key: 'log:a', payload: null },
    { entry_key: 'check:' + day + ':water', payload: null },
    { entry_key: 'habit:water', payload: { ...start.habits[0], name: 'Drink water' } },
  ]
  const merged = combineProgress(local, remote, importProgress(local))
  assert.deepEqual(
    merged.logs.map((log) => log.id),
    ['b'],
  )
  assert.equal(stats(merged, day).xp, 100)
  assert.equal(merged.habits.find((h) => h.id === 'water').name, 'Drink water')
})

test('independent changes merge and a duplicate sync cannot award XP twice', () => {
  const a = { ...start, logs: [workout], checks: { [day]: ['water'] } }
  const b = {
    ...start,
    checks: { [day]: ['protein'] },
    active: { workout: workout.workout, done: [], start: null, elapsed: 10 },
  }
  const remote = rows(recordChanges(start, a, {}))
  const pending = recordChanges(start, b, {})
  const merged = combineProgress(b, [...remote, ...remote], pending)
  assert.equal(stats(merged, day).xp, 120)
  assert.equal(merged.active, b.active)
  assert.deepEqual(Object.keys(pending), ['check:' + day + ':protein'])
})

test('removing the last habit and unchecking a day keeps both removed', () => {
  const checked = { ...start, checks: { [day]: ['water'] } }
  const empty = { ...checked, habits: [], checks: {} }
  const changes = recordChanges(checked, empty, {})
  const merged = combineProgress(start, rows(changes), {})
  assert.deepEqual(merged.habits, [])
  assert.deepEqual(merged.checks, {})
})
