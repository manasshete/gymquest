import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildTrainingPlan, trainerEquipment, trainerGoals, trainerLevels } from '../src/trainer.ts'
import { saveRoutines } from '../src/programs.ts'

const base = { goal: 'Build muscle', experience: 'Beginner', equipment: 'Bodyweight only', days: 3 }
const moves = (plan) => plan.workouts.flatMap((workout) => workout.moves)

test('all 315 preference combinations yield a complete weekly plan with exact selected frequency', () => {
  for (const goal of trainerGoals) for (const experience of trainerLevels) for (const equipment of trainerEquipment) {
    for (let days = 1; days <= 7; days++) {
      const plan = buildTrainingPlan({ goal, experience, equipment, days })
      assert.equal(plan.week.length, 7)
      assert.equal(plan.week.filter(Boolean).length, days)
      assert.equal(plan.workouts.length, new Set(plan.week.filter(Boolean)).size)
      assert.ok(plan.week.every((id) => !id || plan.workouts.some((workout) => workout.id === id)))
      assert.ok(moves(plan).every((move) => move.sets >= 1 && (!move.seconds || move.seconds <= 600)))
      assert.ok(plan.workouts.every((workout) => workout.name.length <= 32 && workout.minutes > 0))
      if (days >= 6) assert.ok(plan.workouts.some((workout) => workout.name === 'Trainer Recovery'))
    }
  }
})

test('equipment changes exercise selection, goal changes targets and experience changes volume', () => {
  const forBodyweight = buildTrainingPlan(base)
  const forDumbbells = buildTrainingPlan({ ...base, equipment: 'Dumbbells only' })
  assert.ok(moves(forDumbbells).some((move) => move.name === 'Dumbbell floor press'))
  assert.ok(!moves(forBodyweight).some((move) => /dumbbell|band|suspension|barbell|cable/i.test(move.name)))
  const stronger = buildTrainingPlan({ ...base, goal: 'Get stronger' })
  assert.equal(stronger.workouts[0].moves[0].reps, '5–8')
  assert.equal(forBodyweight.workouts[0].moves[0].reps, '8–12')
  const advanced = buildTrainingPlan({ ...base, experience: 'Advanced' })
  assert.ok(advanced.workouts[0].moves[0].sets > forBodyweight.workouts[0].moves[0].sets)
  const cardio = buildTrainingPlan({ ...base, goal: 'Improve conditioning', days: 1 })
  assert.ok(moves(cardio).every((move) => move.seconds > 0))
})

test('repeated generation preserves edited saved workouts without colliding across preferences', () => {
  const first = buildTrainingPlan(base)
  assert.deepEqual(first, buildTrainingPlan(base))
  const edited = { ...first.workouts[0], name: 'My edited trainer workout' }
  const saved = saveRoutines([edited], buildTrainingPlan(base).workouts)
  assert.equal(saved.length, first.workouts.length)
  assert.ok(saved.includes(edited))
  assert.ok(!buildTrainingPlan({ ...base, days: 4 }).week.includes(edited.id))
  for (const days of [0, 8, 2.5, NaN]) assert.throws(() => buildTrainingPlan({ ...base, days }), RangeError)
})
