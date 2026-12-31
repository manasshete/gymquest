import assert from 'node:assert/strict'
import { test } from 'node:test'
import { categories, programs, routines, saveRoutines } from '../src/programs.ts'

test('programs have a complete schedule pointing only to included routines', () => {
  assert.equal(new Set(programs.map((program) => program.id)).size, programs.length)
  assert.ok(programs.every(p => typeof p.id === 'string' && p.id && p.description))
  assert.equal(programs.find(p => p.id === 'back-shoulder-focus').week.filter(Boolean).length, 6)
  for (const program of programs) {
    assert.equal(program.week.length, 7)
    assert.ok(program.week.some(Boolean))
    for (const id of program.week.filter(Boolean)) assert.ok(program.workouts.some((workout) => workout.id === id))
  }
  assert.deepEqual(new Set(routines.map((routine) => routine.category)), new Set(categories))
})

test('saving a program preserves edits and never duplicates an existing routine', () => {
  const program = programs[0]
  const edited = { ...program.workouts[0], name: 'My edited routine' }
  const saved = saveRoutines([edited], program.workouts)
  assert.equal(saved.length, program.workouts.length)
  assert.deepEqual(saved.find((workout) => workout.id === edited.id), edited)
  assert.deepEqual(saveRoutines(saved, program.workouts), saved)
})
