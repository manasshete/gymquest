import assert from 'node:assert/strict'
import { test } from 'node:test'
import { initial, previousExercise, trainingVolume } from '../src/model.ts'
import { combineProgress, recordChanges } from '../src/progress.ts'

const day = '2026-12-30'
const data = initial(day)
const workout = {
  id: 'test', name: 'Quick Workout', minutes: 30,
  moves: [{ name: 'Dumbbell Row', sets: 3, reps: 10, perSide: true }],
}
const log = {
  id: 'session', day, seconds: 300, workout, done: ['0-0', '0-1'],
  sets: { '0-0': { kg: 14, reps: 10 }, '0-1': { reps: 8 }, '0-2': { kg: 20, reps: 15 } },
  notes: { 0: 'Pause at the top' },
}

test('volume counts weights for completed sets and both sides of a unilateral lift', () => {
  assert.equal(trainingVolume(log), 280)
  assert.equal(trainingVolume({ ...log, sets: undefined }), 0)
})

test('previous sets skip legacy logs that have only completion checkmarks', () => {
  const oldLog = { ...log, id: 'legacy', sets: undefined }
  assert.deepEqual(previousExercise([oldLog, log], ' dumbbell row '), { log, index: 0 })
  assert.equal(previousExercise([oldLog], 'Dumbbell Row'), undefined)
})

test('workout sync preserves actual reps, weight, and exercise notes', () => {
  const changes = recordChanges(data, { ...data, logs: [log] }, {})
  const restored = combineProgress(data, Object.values(changes).map((change) => change.entry), {})
  assert.deepEqual(restored.logs, [log])
})
