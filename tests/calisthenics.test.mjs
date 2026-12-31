import test from 'node:test'
import assert from 'node:assert/strict'
import { currentStage, equipment, findPractice, practiceWorkout, skills, starters, starterWorkout, updateSkill } from '../src/calisthenics.ts'
import { practiceHistory } from '../src/practiceHistory.ts'
import { initial, shift, stats } from '../src/model.ts'
import { splits, prepareSplit } from '../src/splits.ts'
import { completedSet, sessionLog, validRest } from '../src/tracking.ts'
import { combineProgress, recordChanges } from '../src/progress.ts'
import { exportWorkoutJson, parseWorkoutJson } from '../src/dataPortability.ts'

const day = '2026-12-31'
const [muscle, pull, , handstand] = skills
const log = (workout, id, sets, done = Object.keys(sets)) =>
  sessionLog({ workout, start: null, elapsed: 60000, sets, done }, day, id)

test('every path and workout has a stable, exportable ID and usable instruction', () => {
  const ids = []
  assert.deepEqual(skills.map(skill => skill.id), ['muscle-up', 'pull-up', 'push-dip', 'handstand', 'l-sit', 'core'])
  for (const skill of skills) {
    assert.ok(skill.target && skill.readiness.length >= 3 && skill.stages.length >= 4)
    assert.ok(!skill.supervisedFrom || skill.stages.some(stage => stage.id === skill.supervisedFrom))
    assert.equal(new Set(skill.readiness.map(item => item.id)).size, skill.readiness.length)
    for (const stage of skill.stages) {
      const { move } = stage
      assert.ok(stage.cue && stage.easier && stage.gear.length && stage.gear.every(item => equipment.includes(item)))
      assert.ok(move.sets > 0 && move.reps > 0 && validRest(move.restSeconds) && move.restSeconds > 0)
      const workout = practiceWorkout(skill, stage)
      assert.equal(findPractice(workout.id).skill, skill)
      ids.push(workout.id)
    }
  }
  for (const session of starters) {
    const workout = starterWorkout(session)
    assert.ok(workout.moves.length > 1)
    ids.push(workout.id)
  }
  assert.equal(new Set(ids).size, ids.length)
  assert.deepEqual(ids, [
    'gq-skill-muscle-up-row', 'gq-skill-muscle-up-active-hang', 'gq-skill-muscle-up-scapular',
    'gq-skill-muscle-up-strict', 'gq-skill-muscle-up-high-pull', 'gq-skill-muscle-up-support',
    'gq-skill-muscle-up-dip', 'gq-skill-muscle-up-transition', 'gq-skill-muscle-up-full',
    'gq-skill-pull-up-assisted', 'gq-skill-pull-up-band', 'gq-skill-pull-up-eccentric',
    'gq-skill-pull-up-strict', 'gq-skill-pull-up-pause', 'gq-skill-pull-up-weighted',
    'gq-skill-push-dip-incline', 'gq-skill-push-dip-strict', 'gq-skill-push-dip-support',
    'gq-skill-push-dip-assisted', 'gq-skill-push-dip-strict-dip',
    'gq-skill-handstand-wrist', 'gq-skill-handstand-pike', 'gq-skill-handstand-wall',
    'gq-skill-handstand-hold', 'gq-skill-handstand-balance',
    'gq-skill-l-sit-compression', 'gq-skill-l-sit-tuck', 'gq-skill-l-sit-support',
    'gq-skill-l-sit-single', 'gq-skill-l-sit-full',
    'gq-skill-core-dead-bug', 'gq-skill-core-hollow', 'gq-skill-core-crunch',
    'gq-skill-core-knee', 'gq-skill-core-leg', 'gq-skill-starter-basics', 'gq-skill-starter-floor',
  ])
  const logs = ids.map(id => {
    const workout = { id, name: 'Practice', minutes: 6, moves: findPractice(id).stages.map(item => item.move) }
    return log(workout, id, {}, ['0-0'])
  })
  assert.deepEqual(parseWorkoutJson(exportWorkoutJson(logs)), JSON.parse(JSON.stringify(logs)))
})

test('only actual completed sets count, with best values separated by exercise and unit', () => {
  const reps = practiceWorkout(muscle, muscle.stages[0])
  const hold = practiceWorkout(muscle, muscle.stages[1])
  const incomplete = log(hold, 'partial', { '0-0': { seconds: 9 }, '0-1': { seconds: 200 } }, ['0-0'])
  const logs = [
    incomplete, incomplete,
    log(reps, 'row', { '0-0': { reps: 3 }, '0-1': { reps: 6, kg: 2 } }),
    log(hold, 'blank', {}, ['0-0']),
    { ...log(hold, 'old', { '0-0': { seconds: 7 } }), day: shift(day, -28) },
    log(hold, 'bad', {}, ['0-9']),
    log(practiceWorkout(pull, pull.stages[0]), 'pull', { '0-0': { reps: 9 } }),
    log(initial(day).workouts[0], 'gym', { '0-0': { reps: 7 } }),
  ]
  const history = practiceHistory(logs, day, muscle)
  assert.equal(history.sessions.length, 4)
  assert.equal(history.days, 1)
  assert.deepEqual(history.best.map(item => [item.unit, item.value]), [['sec', 9], ['reps', 6]])
  assert.deepEqual(history.sessions[2].results, [])
  assert.equal(practiceHistory(logs, day).sessions.length, 5)
})

test('practice preserves the six-day schedule, existing records and one XP award across sync retries', () => {
  const split = splits.find(item => item.label === 'Back & Shoulder Focus · 6 days')
  const data = { ...initial(day), ...prepareSplit(split, []), swaps: { [day]: 'split-focus-legs' } }
  const before = structuredClone(data)
  const practice = updateSkill({ goal: handstand.id, skills: {} }, handstand, { stage: 'pike', date: day })
  const workout = practiceWorkout(handstand, currentStage(handstand, practice.skills.handstand))
  const active = { workout, start: 1000, elapsed: 0, done: [], interval: { id: '0-0', started: 1000, until: 13000 } }
  const recovered = completedSet(JSON.parse(JSON.stringify(active)), '0-0', 8000)
  assert.equal(recovered.restUntil, 68000)
  assert.equal(recovered.sets['0-0'].seconds, 7)
  const saved = { ...data, practice, logs: [sessionLog(recovered, day, 'session', 9000)] }
  const pending = recordChanges(data, saved, {})
  assert.deepEqual(Object.keys(pending), ['log:session'])
  const remote = [pending['log:session'].entry]
  const merged = combineProgress(saved, remote, pending)
  assert.equal(stats(merged, day).xp, 100)
  assert.equal(merged.logs.length, 1)
  assert.equal(merged.practice.skills.handstand.unlocked, undefined)
  assert.equal(merged.practice.skills.handstand.stage, 'pike')
  assert.deepEqual(prepareSplit(split, merged.workouts).workouts, before.workouts)
  assert.equal(merged.plan.filter(Boolean).length, 6)
  for (const key of ['plan', 'swaps', 'goal', 'workouts', 'name']) assert.deepEqual(merged[key], before[key])
  const easier = updateSkill(practice, handstand, { stage: 'wrist' })
  assert.equal(currentStage(handstand, easier.skills.handstand).id, 'wrist')
  assert.deepEqual(data, before)
})
