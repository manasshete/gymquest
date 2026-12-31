import type { Exercise, Workout } from './model'

type Split = { label: string; week: string[] }
export const splits: Split[] = [
  { label: 'Upper / Lower · 4 days', week: ['upper-a', 'lower-a', '', 'upper-b', 'lower-b', '', ''] },
  { label: 'Full body · 3 days', week: ['full-a', '', 'full-b', '', 'full-c', '', ''] },
  { label: 'Push / Pull / Legs · 3 days', week: ['push', '', 'pull', '', 'legs', '', ''] },
  { label: 'Push / Pull / Legs · 6 days', week: ['push', 'pull', 'legs', 'push', 'pull', 'legs', ''] },
  { label: 'Back & Shoulder Focus · 6 days', week: ['focus-chest-triceps', 'focus-back-biceps', 'focus-legs', 'focus-shoulders', 'focus-core', 'focus-back-shoulders', ''] },
]

// Rep ranges from the Tennyson–Nippard exercise guide. A set covers both sides for unilateral moves.
const press = { name: 'Incline press', sets: 3, reps: '6–10' }
const fly = { name: 'Seated cable fly', sets: 2, reps: '12–15' }
const row = { name: 'Chest-supported row', sets: 3, reps: '10–12' }
const pulldown = { name: 'Lat pulldown', sets: 3, reps: '8–12' }
const lateral = { name: 'Cable lateral raise', sets: 2, reps: '10–12', perSide: true }
const rear = { name: 'Reverse pec deck', sets: 2, reps: '12–15', perSide: true }
const curl = { name: 'Bayesian cable curl', sets: 2, reps: '10–12', perSide: true }
const extension = { name: 'Overhead cable triceps extension', sets: 2, reps: '10–12' }
const kickback = { name: 'Cable triceps kickback', sets: 2, reps: '10–12', perSide: true }
const squat = { name: 'Smith machine squat', sets: 3, reps: '6–8' }
const hamstring = { name: 'Seated hamstring curl', sets: 3, reps: '6–10' }
const hinge = { name: 'Romanian deadlift', sets: 2, reps: '8–10' }
const calves = { name: 'Standing calf raise', sets: 2, reps: '12–15' }
const core = { name: 'Dead bug', sets: 2, reps: '8–10', perSide: true }

const routines: Record<string, [string, number, Exercise[]]> = {
  'upper-a': ['Upper Body A', 45, [press, row, pulldown, lateral, extension, curl]],
  'lower-a': ['Lower Body A', 40, [squat, hamstring, hinge, calves, core]],
  'upper-b': ['Upper Body B', 45, [pulldown, press, row, fly, rear, kickback, curl]],
  'lower-b': ['Lower Body B', 40, [hinge, squat, hamstring, calves, core]],
  'full-a': ['Full Body A', 45, [squat, press, row, hamstring, lateral]],
  'full-b': ['Full Body B', 45, [hinge, pulldown, press, calves, curl, extension]],
  'full-c': ['Full Body C', 45, [squat, row, hamstring, fly, rear, kickback, core]],
  push: ['Push', 35, [press, fly, lateral, extension, kickback]],
  pull: ['Pull', 35, [row, pulldown, rear, curl]],
  legs: ['Legs', 40, [squat, hinge, hamstring, calves, core]],
  // Moderate starting volume and two spaced back/shoulder exposures. Keep
  // separate IDs so choosing this split cannot overwrite existing routines.
  'focus-chest-triceps': ['Chest + Triceps', 40, [
    { name: 'Bench Press', sets: 3, reps: '8–10' }, { ...press, sets: 2 }, fly,
    { name: 'Tricep Pushdown', sets: 2, reps: '10–12' }, extension,
  ]],
  'focus-back-biceps': ['Back + Biceps', 40, [pulldown, row,
    { name: 'Bicep Curl', sets: 2, reps: '10–12' }, { name: 'Hammer Curl', sets: 2, reps: '10–12' },
  ]],
  'focus-legs': ['Legs (Focus Split)', 40, [
    { name: 'Leg Press', sets: 3, reps: '10–12' }, hinge, { ...hamstring, sets: 2 }, calves,
  ]],
  'focus-shoulders': ['Shoulders', 30, [
    { name: 'Shoulder Press', sets: 2, reps: '8–10' },
    { name: 'Lateral Raise', sets: 3, reps: '12–15' }, rear,
  ]],
  'focus-core': ['Core + Abs', 25, [core,
    { name: 'Reverse Crunch', sets: 3, reps: '10–15' }, { name: 'Bicycle Crunch', sets: 2, reps: '12–15', perSide: true },
  ]],
  'focus-back-shoulders': ['Back + Shoulders', 35, [
    { ...pulldown, sets: 2 }, { ...row, sets: 2 },
    { name: 'Lateral Raise', sets: 2, reps: '12–15' }, { name: 'Face Pull', sets: 2, reps: '12–15' },
  ]],
}

export function prepareSplit(split: Split, existing: Workout[]) {
  const plan = split.week.map((id) => (id ? 'split-' + id : ''))
  const additions: Workout[] = []
  for (const id of new Set(split.week)) {
    if (!id || existing.some((workout) => workout.id === 'split-' + id)) continue
    const [name, minutes, moves] = routines[id]
    additions.push({ id: 'split-' + id, name, minutes, moves })
  }
  return { plan, workouts: [...additions, ...existing], goal: plan.filter(Boolean).length }
}
