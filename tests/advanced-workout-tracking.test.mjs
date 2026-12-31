import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, removeWorkoutSet, stats, trainingVolume } from '../src/model.ts'
import { combineProgress, recordChanges } from '../src/progress.ts'
import {
  changeTrackingKind, completedSet, describeSet, reorderExercise, replaceExercise, sessionLog,
  supersetNext, toggleSuperset, trackingKind, validRest,
} from '../src/tracking.ts'

const day = '2026-12-31'
const base = {
  workout: { id: 'a', name: 'Session', minutes: 30, moves: [
    { name: 'Row', sets: 2, reps: 8 },
    { name: 'Plank', sets: 2, reps: 1, seconds: 30 },
    { name: 'Walk', sets: 1, reps: 1, tracking: 'distance' },
  ] },
  done: ['0-0'], sets: { '0-0': { kg: 30, reps: 8, type: 'failure', rpe: 10 },
    '0-1': { kg: 35, type: 'drop' }, '1-0': { type: 'warmup', rpe: 5 }, '2-0': { seconds: 240, distanceKm: .4 } },
  notes: { 0: 'Row note', 1: 'Plank note', 2: 'Walk note' },
  workoutNote: 'Felt good', elapsed: 1000, start: null,
  interval: { id: '1-1', started: 1000, until: 31000 }, restSeconds: 45,
}
test('legacy measurement inference and new modes remain backwards compatible', () => {
  assert.equal(trackingKind(base.workout.moves[0]), 'strength')
  assert.equal(trackingKind(base.workout.moves[1]), 'duration')
  assert.equal(trackingKind(base.workout.moves[2]), 'distance')
  assert.equal(validRest(45), true)
  assert.equal(validRest(-1), false)
  assert.equal(validRest(601), false)
  assert.equal(validRest(1.2), false)
})
test('exercise reorder remaps completed sets, advanced fields, notes and interval', () => {
  const reordered = reorderExercise(base, 0, 2)
  assert.deepEqual(reordered.workout.moves.map((move) => move.name), ['Plank', 'Walk', 'Row'])
  assert.deepEqual(reordered.done, ['2-0'])
  assert.deepEqual(reordered.sets['2-0'], base.sets['0-0'])
  assert.deepEqual(reordered.sets['1-0'], base.sets['2-0'])
  assert.equal(reordered.notes[0], 'Plank note')
  assert.equal(reordered.notes[2], 'Row note')
  assert.equal(reordered.interval.id, '0-1')
  assert.equal(trainingVolume(reordered), trainingVolume(base))
  assert.deepEqual(base.done, ['0-0'])
})
test('protected completed or shared exercise records cannot be replaced or changed', () => {
  const alternate = { name: 'Run', sets: 1, reps: 1, tracking: 'distance' }
  assert.equal(replaceExercise(base, 0, alternate), base)
  assert.equal(changeTrackingKind(base, 0, 'duration'), base)
  const shared = { ...base, shared: { room: 'room', session: 'session' } }
  assert.equal(replaceExercise(shared, 1, alternate), shared)
  assert.equal(changeTrackingKind(shared, 1, 'strength'), shared)
  assert.equal(reorderExercise(shared, 0, 1), shared)
  assert.equal(toggleSuperset(shared, 0, 'group'), shared)
  const replacement = replaceExercise(base, 1, alternate)
  assert.equal(replacement.workout.moves[1].name, 'Run')
  assert.equal(replacement.interval, undefined)
  assert.equal(replacement.notes[1], undefined)
  assert.equal(replacement.sets['1-0'], undefined)
  assert.equal(replacement.sets['0-0'], base.sets['0-0'])
})
test('measurement changes preserve note and effort metadata, but clear incompatible values', () => {
  const changed = changeTrackingKind(base, 2, 'duration')
  assert.equal(changed.workout.moves[2].tracking, 'duration')
  assert.deepEqual(changed.sets['2-0'], { type: undefined, rpe: undefined })
  assert.equal(changed.notes[2], 'Walk note')
  assert.equal(changed.sets['0-0'], base.sets['0-0'])
  const changedPlank = changeTrackingKind(base, 1, 'strength')
  assert.equal(changedPlank.workout.moves[1].seconds, undefined)
  assert.deepEqual(changedPlank.sets['1-0'], base.sets['1-0'])
  assert.equal(changedPlank.interval, undefined)
})
test('superset skips rest until both corresponding sets are completed', () => {
  const fresh = { ...base, done: [], interval: undefined }
  const paired = toggleSuperset(fresh, 0, 'pair')
  assert.equal(paired.workout.moves[0].superset, paired.workout.moves[1].superset)
  const first = completedSet(paired, '0-0', 1000)
  assert.equal(first.restUntil, undefined)
  assert.equal(supersetNext(first, '0-0'), 'Plank')
  const second = completedSet(first, '1-0', 2000)
  assert.equal(second.restUntil, 47000)
  assert.equal(supersetNext(second, '1-0'), undefined)
  const remove = toggleSuperset(second, 0, 'irrelevant')
  assert.equal(remove.workout.moves[0].superset, undefined)
  assert.equal(remove.workout.moves[1].superset, undefined)
})
test('timer captures actual duration, respects manual duration and remaps on set removal', () => {
  const result = completedSet(base, '1-1', 7000)
  assert.equal(result.sets['1-1'].seconds, 6)
  assert.equal(result.interval, undefined)
  assert.equal(completedSet(base, '1-1', 99000).sets['1-1'].seconds, 30)
  const manual = { ...base, sets: { ...base.sets, '1-1': { seconds: 12 } } }
  assert.equal(completedSet(manual, '1-1', 7000).sets['1-1'].seconds, 12)
  assert.equal(removeWorkoutSet(base, 1, 0).interval.id, '1-0')
  assert.equal(removeWorkoutSet(base, 1, 1).interval, undefined)
  assert.equal(completedSet(base, '2-2', 1000), base)
})
test('advanced log records and notes survive cloud serialization; unfinished records do not persist', () => {
  const active = completedSet(completedSet(base, '1-0', 7000), '2-0', 10000)
  const log = sessionLog(active, day, 'session1', 12000)
  assert.equal(log.workoutNote, 'Felt good')
  assert.equal(log.sets['1-0'].type, 'warmup')
  assert.equal(log.sets['0-1'], undefined)
  assert.equal(log.sets['2-0'].distanceKm, .4)
  assert.match(describeSet(log.sets['0-0']), /Failure.*30 kg.*8 reps.*RPE 10/)
  assert.match(describeSet(log.sets['2-0']), /240 sec.*0.4 km/)
  const data = initial(day)
  const changes = recordChanges(data, { ...data, logs: [log] }, {})
  const restored = combineProgress(data, Object.values(changes).map((change) => change.entry), {})
  assert.deepEqual(restored.logs, [log])
  assert.equal(stats(restored, day).xp, 100)
})
test('active workout snapshot preserves new timers, notes, measurements and settings', () => {
  const stored = JSON.parse(JSON.stringify(base))
  assert.deepEqual(stored, base)
  assert.equal(completedSet(stored, '1-1', 31000).sets['1-1'].seconds, 30)
})
