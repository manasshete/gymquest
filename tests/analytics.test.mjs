import assert from 'node:assert/strict'
import { test } from 'node:test'
import { initial } from '../src/model.ts'
import {
  completedSets, estimateOneRepMax, logsInRange, metricValue, muscleDistribution,
  newPersonalRecords, periodTimeline, personalRecords, primaryMuscle, strengthHistory, trainingSummary,
} from '../src/analytics.ts'
import { measurementSeries, validateMeasurement } from '../src/bodyMeasurements.ts'
import { combineProgress, importProgress, recordChanges } from '../src/progress.ts'

const example = {
  id: 'a', day: '2026-12-29', seconds: 125,
  workout: { id: 'routine', name: 'Upper', minutes: 30, moves: [
    { name: 'Dumbbell Row', sets: 3, reps: 10, perSide: true },
    { name: 'Bench Press', sets: 2, reps: 10 },
    { name: 'Unique custom movement', sets: 1, reps: 15 },
    { name: 'Outdoor run', sets: 1, reps: 1, tracking: 'distance' },
    { name: 'Plank', sets: 1, reps: 1, seconds: 30 },
  ] },
  done: ['0-0','0-0','00-0','0-1','1-0','1-1','2-0','3-0','4-0','5-0','bad','1-2'],
  sets: { '0-0': { kg: 15, reps: 10 }, '0-1': { kg: 12 }, '0-2': { kg: 200, reps: 20 },
    '1-0': { kg: 40, reps: 5 }, '1-1': { kg: 50, reps: 10, type: 'warmup' },
    '3-0': { kg: 50, reps: 10, seconds: 120, distanceKm: 1.5 }, '4-0': { kg: 100, reps: 10, seconds: 30 },
  },
}

test('completed-set totals reject invalid, duplicate, unfinished and noncanonical set IDs', () => {
  assert.deepEqual(completedSets(example).map((set) => set.id), ['0-0','0-1','1-0','1-1','2-0','3-0','4-0'])
  const summary = trainingSummary([example])
  assert.deepEqual(summary, { workouts: 1, days: 1, seconds: 125, sets: 7, volume: 500, volumeSets: 2, totalVolume: 1000, totalVolumeSets: 3, timedSeconds: 150, distanceKm: 1.5 })
  assert.equal(metricValue(summary, 'minutes'), 125 / 60)
  const old = trainingSummary([{ ...example, sets: undefined }])
  assert.equal(old.sets, 7)
  assert.equal(old.volumeSets, 0)
  assert.equal(old.volume, 0)
  assert.equal(old.timedSeconds, 0)
})

test('periods include only saved dates, do not double-count sessions, and bucket all dates exactly once', () => {
  const logs = [example, { ...example, id: 'b', day: '2026-12-29' }, { ...example, id: 'c', day: '2026-12-01' }, { ...example, day: '2026-11-30' }, { ...example, day: '2026-12-32' }]
  assert.equal(trainingSummary(logsInRange(logs, '2026-12-01', '2026-12-30')).days, 2)
  assert.equal(trainingSummary(logsInRange(logs, '2026-12-01', '2026-12-30')).workouts, 3)
  const points = periodTimeline(logs, '2026-12-30', 30, 'workouts')
  assert.equal(points.reduce((sum, point) => sum + point.value, 0), 3)
  assert.equal(periodTimeline([], '2026-12-30', 7, 'sets').length, 7)
  assert.equal(periodTimeline([], 'invalid', 30, 'sets').length, 0)
})

test('strength estimates require a real positive load, <=10 reps and exclude warmups and timing-only movements', () => {
  assert.equal(estimateOneRepMax(50, 1), 50)
  assert.equal(estimateOneRepMax(60, 10), 80)
  for (const [kg, reps] of [[undefined, 10], [30, 0], [0, 10], [20, 11], [20, 2.5], [Infinity, 10]]) {
    assert.equal(estimateOneRepMax(kg, reps), null)
  }
  const history = strengthHistory([example], ' bench press ')
  assert.equal(history[0].heaviest, 40)
  assert.equal(history[0].estimated, 40 * (1 + 5/30))
  assert.equal(history[0].volume, 200)
  const records = personalRecords([example])
  assert.equal(records.find((row) => row.name === 'Bench Press').weight.value, 40)
  assert.ok(!records.find((row) => row.name === 'Outdoor run'))
  assert.ok(!records.find((row) => row.name === 'Unique custom movement'))
})

test('new personal records require a strictly higher recorded value; ties do not establish another record', () => {
  const prior = { ...example, id: 'older', day: '2026-12-28' }
  assert.deepEqual(newPersonalRecords(example, [prior]), [])
  const stronger = { ...example, sets: { ...example.sets, '1-0': { kg: 45, reps: 5 } } }
  const prs = newPersonalRecords(stronger, [prior])
  assert.deepEqual(prs.map((row) => [row.name, row.type]), [['Bench Press', 'weight'], ['Bench Press', 'oneRepMax']])
})

test('muscle distribution uses explicit primary catalog values only and shows unclassified sets', () => {
  assert.equal(primaryMuscle('  Lat-Pulldown '), 'Lats')
  assert.equal(primaryMuscle('Dead dolphin'), 'Unclassified')
  assert.equal(primaryMuscle('Tricep Extension'), 'Triceps')
  assert.equal(primaryMuscle('Hip thrust'), 'Glutes')
  assert.equal(muscleDistribution([example], [{name:'Unique custom movement',muscle:'Calves',equipment:'Other',custom:true}]).known, 6)
  assert.deepEqual(muscleDistribution([example]), {
    total: 7, known: 5, groups: [
      { group: 'Chest', count: 2 }, { group: 'Unclassified', count: 2 }, { group: 'Upper back', count: 2 }, { group: 'Core', count: 1 },
    ],
  })
})

test('body measurements validate dates and finite positive fields and preserve actual values only', () => {
  const row = { day: '2026-12-29', weightKg: 61.2, waistCm: 78 }
  assert.deepEqual(validateMeasurement(row), row)
  for (const invalid of [
    null, [], { day: '2026-02-31', weightKg: 50 }, { day: '2026-12-29', weightKg: 0 },
    { day: '2026-12-29', weightKg: -2 }, { day: '2026-12-29', waistCm: 501 },
    { day: '2026-12-29', weightKg: '60' }, { day: '2026-12-29', weightKg: Infinity },
    { day: '2026-12-29' }, { ...row, other: 1 },
  ]) assert.equal(validateMeasurement(invalid), undefined)
  assert.deepEqual(measurementSeries([row, { day: '2026-12-28', waistCm: 77 }, { day: '2026-12-25', weightKg: 60.5 }], 'weightKg'),
    [{ day: '2026-12-25', value: 60.5 }, { day: '2026-12-29', value: 61.2 }])
})

test('measurement sync preserves remote tombstones, merges across dates, and updates one row per day', () => {
  const base = initial('2026-12-29')
  const a = { day: '2026-12-28', weightKg: 60 }
  const b = { day: '2026-12-29', waistCm: 78 }
  const current = { ...base, measurements: [a] }
  const pending = recordChanges(current, { ...current, measurements: [{ ...a, weightKg: 61 }, b] }, {})
  assert.deepEqual(Object.keys(pending), ['measure:2026-12-28', 'measure:2026-12-29'])
  assert.deepEqual(combineProgress(base, [], pending).measurements, [b, { ...a, weightKg: 61 }])
  const remote = [{ entry_key: 'measure:2026-12-28', payload: null }, { entry_key: 'measure:2026-12-29', payload: b },
    { entry_key: 'measure:2026-12-27', payload: { ...a, day: '2026-12-28' } }]
  assert.deepEqual(combineProgress(current, remote, importProgress(current)).measurements, [b])
  assert.deepEqual(recordChanges(current, { ...base, measurements: [] }, {})['measure:2026-12-28'].entry.payload, null)
})
