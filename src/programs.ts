import type { Exercise, Workout } from './model.ts'
import { prepareSplit, splits } from './splits.ts'

export const categories = ['At home', 'Travel', 'Dumbbells only', 'Resistance band', 'Cardio & HIIT', 'Gym', 'Bodyweight', 'Suspension trainer'] as const
export type Category = (typeof categories)[number]
export type Level = 'Beginner' | 'Intermediate'
export type Goal = 'Build muscle' | 'Get stronger' | 'Improve conditioning'
type Routine = { category: Category; workout: Workout; description: string; level: Level; goal: Goal }
type Move = [string, number, number, { perSide?: boolean; seconds?: number }?]

function routine(category: Category, id: string, name: string, minutes: number, description: string,
  moves: Move[], level: Level = 'Beginner', goal: Goal = 'Build muscle'): Routine {
  return { category, description, level, goal, workout: { id: 'catalog-' + id, name, minutes,
    moves: moves.map(([name, sets, reps, options]): Exercise => ({ name, sets, reps, ...options })) } }
}

export const routines = [
  routine('At home', 'home', 'Home Strength', 25, 'Alternate upper- and lower-body movements using a sturdy chair and floor space.', [
    ['Push-up', 3, 8], ['Chair squat', 3, 10], ['Glute Bridge', 3, 12], ['Dead bug', 2, 8, { perSide: true }],
  ]),
  routine('Travel', 'travel', 'Small Space Circuit', 16, 'Complete each movement once before repeating the round. Take a minute between rounds.', [
    ['March in place', 3, 1, { seconds: 30 }], ['Bodyweight squat', 3, 10], ['Mountain climber', 3, 1, { seconds: 20 }],
  ], 'Beginner', 'Improve conditioning'),
  routine('Dumbbells only', 'dumbbell', 'Dumbbell Essentials', 30, 'Train your legs, back and arms with one or two dumbbells.', [
    ['Goblet Squat', 3, 10], ['Dumbbell Row', 3, 10, { perSide: true }], ['Shoulder Press', 3, 8], ['Hammer Curl', 2, 12],
  ]),
  routine('Resistance band', 'band', 'Band Strength', 25, 'Use a resistance band and inspect its attachment before each exercise.', [
    ['Band squat', 3, 12], ['Band row', 3, 12], ['Band pull-apart', 2, 15], ['Band curl', 2, 12],
  ]),
  routine('Cardio & HIIT', 'intervals', 'Cardio Intervals', 18, 'Use controlled, repeatable efforts. Rest 30 seconds after each interval and longer if needed.', [
    ['Step jack', 3, 1, { seconds: 30 }], ['High knees', 3, 1, { seconds: 20 }], ['Mountain climber', 3, 1, { seconds: 20 }],
  ], 'Intermediate', 'Improve conditioning'),
  routine('Gym', 'machine', 'Gym Strength Basics', 35, 'Use a manageable load and rest between sets so each set starts with good control.', [
    ['Leg Press', 3, 8], ['Bench Press', 3, 8], ['Lat pulldown', 3, 10], ['Seated hamstring curl', 2, 12],
  ], 'Beginner', 'Get stronger'),
  routine('Bodyweight', 'bodyweight', 'Bodyweight Foundations', 20, 'Use a raised surface for push-ups if you need an easier variation.', [
    ['Bodyweight squat', 3, 12], ['Push-up', 3, 8], ['Glute Bridge', 2, 12], ['Plank', 2, 1, { seconds: 20 }],
  ], 'Beginner', 'Get stronger'),
  routine('Suspension trainer', 'suspension', 'Suspension Strength', 24, 'Start with a stable stance and move farther from upright only when you can maintain control.', [
    ['Suspension row', 3, 10], ['Suspension-assisted squat', 3, 12], ['Suspension chest press', 2, 8],
  ], 'Intermediate', 'Build muscle'),
]

export type Program = {
  id: string; name: string; level: Level; goal: Goal; equipment: Category;
  description: string; week: string[]; workouts: Workout[]
}

const strength: Program[] = splits.map((split, index) => {
  const { workouts, plan } = prepareSplit(split, [])
  return {
  workouts,
  week: plan,
  id: ['upper-lower', 'full-body', 'ppl-three', 'ppl-six', 'back-shoulder-focus'][index],
  name: split.label,
  level: index === 1 ? 'Beginner' : 'Intermediate',
  goal: index === 1 ? 'Get stronger' : 'Build muscle',
  equipment: 'Gym',
  description: ['Alternate upper and lower sessions across four training days.',
    'Train the whole body three times a week with a day between sessions.',
    'Give pressing, pulling and legs their own day across three sessions.',
    'Repeat push, pull and legs twice per week, with a rest day at the end.',
    'Five lifting days and one core day; back and shoulders get a second moderate session, with Sunday off. Start with manageable loads and leave two to three reps in reserve.'][index],
  }
})

export const programs: Program[] = [...strength, ...routines.map(({ category, workout, level, goal, description }) => ({
  id: workout.id,
  name: workout.name + ' · 3 days',
  level, equipment: category, goal, description,
  week: [workout.id, '', workout.id, '', workout.id, '', ''],
  workouts: [workout],
}))]

export function saveRoutines(workouts: Workout[], selected: Workout[]) {
  const existing = new Set(workouts.map((workout) => workout.id))
  return [...selected.filter((workout) => !existing.has(workout.id)), ...workouts]
}
