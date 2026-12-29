import type { Exercise, Workout } from './model'

type Split = { label: string; week: string[] }
export const splits: Split[] = [
  { label: 'Upper / Lower · 4 days', week: ['upper-a', 'lower-a', '', 'upper-b', 'lower-b', '', ''] },
  { label: 'Full body · 3 days', week: ['full-a', '', 'full-b', '', 'full-c', '', ''] },
  { label: 'Push / Pull / Legs · 3 days', week: ['push', '', 'pull', '', 'legs', '', ''] },
  { label: 'Push / Pull / Legs · 6 days', week: ['push', 'pull', 'legs', 'push', 'pull', 'legs', ''] },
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
