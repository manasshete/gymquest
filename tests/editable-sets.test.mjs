import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addWorkoutSet, removeWorkoutSet, remapSetIdAfterRemoval, stats, initial, totalSets, trainingVolume } from '../src/model.ts'
import { combineProgress, recordChanges } from '../src/progress.ts'

const workout = {
  id: 'routine', name: 'Test workout', minutes: 40,
  moves: [{ name: 'Row', sets: 4, reps: 10 }, { name: 'Squat', sets: 2, reps: 8 }],
}
const session = {
  workout, elapsed: 40000, start: null, restUntil: 123456,
  done: ['0-0', '0-3', '1-0'],
  sets: { '0-0': { reps: 10, kg: 15 }, '0-1': { reps: 8, kg: 25 }, '0-2': { reps: 9 }, '0-3': { reps: 10, kg: 20 }, '1-0': { reps: 8, kg: 40 } },
  notes: { 0: 'Row note', 1: 'Squat note' },
}

test('add appends only the selected exercise and leaves workout library and logged data unchanged', () => {
  const added = addWorkoutSet(session, 0)
  assert.equal(totalSets(added.workout), 7)
  assert.equal(added.workout.moves[0].sets, 5)
  assert.equal(added.workout.moves[1], workout.moves[1])
  assert.equal(workout.moves[0].sets, 4)
  assert.equal(added.sets, session.sets)
  assert.equal(added.done, session.done)
})

test('remove unfinished middle set remaps completion and draft data without touching other exercises or rest', () => {
  const removed = removeWorkoutSet(session, 0, 1)
  assert.equal(totalSets(removed.workout), 5)
  assert.deepEqual(removed.done, ['0-0', '0-2', '1-0'])
  assert.deepEqual(removed.sets, {
    '0-0': { reps: 10, kg: 15 }, '0-1': { reps: 9 }, '0-2': { reps: 10, kg: 20 }, '1-0': { reps: 8, kg: 40 },
  })
  assert.equal(removed.restUntil, session.restUntil)
  assert.equal(removed.notes, session.notes)
  assert.equal(trainingVolume(removed), trainingVolume(session))
  assert.equal(session.sets['0-1'].kg, 25)
  assert.equal(session.workout.moves[0].sets, 4)
})

test('completed sets, last remaining set, upper limit, invalid indices and shared sessions are protected', () => {
  const shared = { ...session, shared: { room: 'room', session: 'session' } }
  assert.equal(removeWorkoutSet(session, 0, 0), session)
  assert.equal(removeWorkoutSet(session, 0, 3), session)
  assert.equal(removeWorkoutSet(session, 0, 4), session)
  assert.equal(removeWorkoutSet(session, 0, -1), session)
  assert.equal(removeWorkoutSet(session, 0, 0.5), session)
  assert.equal(removeWorkoutSet(session, 99, 0), session)
  assert.equal(addWorkoutSet(session, 99), session)
  assert.equal(addWorkoutSet(shared, 0), shared)
  assert.equal(removeWorkoutSet(shared, 0, 1), shared)
  let added = session
  for (let i = 0; i < 20; i++) added = addWorkoutSet(added, 0)
  assert.equal(added.workout.moves[0].sets, 12)
  const one = { ...session, workout: { ...workout, moves: [{ ...workout.moves[0], sets: 1 }] }, done: [], sets: undefined }
  assert.equal(removeWorkoutSet(one, 0, 0), one)
})

test('remapping preserves other timer ids and removes only a deleted interval', () => {
  assert.equal(remapSetIdAfterRemoval('0-1', 0, 1), undefined)
  assert.equal(remapSetIdAfterRemoval('0-2', 0, 1), '0-1')
  assert.equal(remapSetIdAfterRemoval('0-0', 0, 1), '0-0')
  assert.equal(remapSetIdAfterRemoval('1-1', 0, 1), '1-1')
  assert.equal(remapSetIdAfterRemoval('10-1', 1, 1), '10-1')
})

test('edited workout snapshot survives progress sync and earns normal XP once logged', () => {
  const day = '2026-12-31'
  const data = initial(day)
  const resized = addWorkoutSet(removeWorkoutSet(session, 0, 1), 1)
  const log = { id: 'edited', day, workout: resized.workout, done: resized.done,
    sets: Object.fromEntries(Object.entries(resized.sets).filter(([id]) => resized.done.includes(id))), seconds: 40 }
  const updated = { ...data, logs: [log] }
  const changes = recordChanges(data, updated, {})
  const restored = combineProgress(data, Object.values(changes).map((record) => record.entry), {})
  assert.deepEqual(restored.logs, [log])
  assert.equal(stats(restored, day).xp, stats(data, day).xp + 100)
})
