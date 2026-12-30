import type { Exercise, Workout } from './model.ts'
import type { Goal } from './programs.ts'

export const trainerGoals = ['Build muscle', 'Get stronger', 'Improve conditioning'] as const satisfies readonly Goal[]
export const trainerLevels = ['Beginner', 'Intermediate', 'Advanced'] as const
export const trainerEquipment = ['Bodyweight only', 'Dumbbells only', 'Resistance band', 'Suspension trainer', 'Full gym'] as const

export type TrainerOptions = {
  goal: Goal
  experience: typeof trainerLevels[number]
  equipment: typeof trainerEquipment[number]
  days: number
}

type Movement = 'squat' | 'hinge' | 'push' | 'pull' | 'vertical' | 'core'
type Selection = readonly [name: string, eachSide?: boolean]

const movements: Record<TrainerOptions['equipment'], Record<Movement, Selection>> = {
  'Bodyweight only': {
    squat: ['Bodyweight squat'], hinge: ['Glute Bridge'], push: ['Push-up'],
    pull: ['Prone W raise'], vertical: ['Pike push-up'], core: ['Dead bug', true],
  },
  'Dumbbells only': {
    squat: ['Goblet Squat'], hinge: ['Dumbbell Romanian deadlift'], push: ['Dumbbell floor press'],
    pull: ['Unsupported dumbbell row', true], vertical: ['Standing dumbbell press'], core: ['Dead bug', true],
  },
  'Resistance band': {
    squat: ['Band squat'], hinge: ['Band good morning'], push: ['Band chest press'],
    pull: ['Seated band row'], vertical: ['Band overhead press'], core: ['Dead bug', true],
  },
  'Suspension trainer': {
    squat: ['Suspension-assisted squat'], hinge: ['Glute Bridge'], push: ['Suspension chest press'],
    pull: ['Suspension row'], vertical: ['Suspension Y raise'], core: ['Dead bug', true],
  },
  'Full gym': {
    squat: ['Leg Press'], hinge: ['Romanian deadlift'], push: ['Bench Press'],
    pull: ['Seated Cable Row'], vertical: ['Shoulder Press'], core: ['Dead bug', true],
  },
}

type Session = 'Full Body A' | 'Full Body B' | 'Upper Body' | 'Lower Body' | 'Conditioning' | 'Recovery'
// Empty slots are rest days. Six- and seven-day plans include easy sessions.
const schedule: Record<number, readonly (Session | '')[]> = {
  1: ['Full Body A', '', '', '', '', '', ''],
  2: ['Full Body A', '', '', 'Full Body B', '', '', ''],
  3: ['Full Body A', '', 'Full Body B', '', 'Full Body A', '', ''],
  4: ['Upper Body', 'Lower Body', '', 'Upper Body', 'Lower Body', '', ''],
  5: ['Upper Body', 'Lower Body', 'Conditioning', 'Upper Body', 'Lower Body', '', ''],
  6: ['Upper Body', 'Lower Body', 'Recovery', 'Upper Body', 'Lower Body', 'Conditioning', ''],
  7: ['Upper Body', 'Lower Body', 'Recovery', 'Upper Body', 'Lower Body', 'Conditioning', 'Recovery'],
}
const strengthMovements: Record<Exclude<Session, 'Conditioning' | 'Recovery'>, Movement[]> = {
  'Full Body A': ['squat', 'push', 'pull', 'hinge', 'core'],
  'Full Body B': ['hinge', 'vertical', 'pull', 'squat', 'core'],
  'Upper Body': ['push', 'pull', 'vertical', 'core'],
  'Lower Body': ['squat', 'hinge', 'core'],
}
const effort = {
  Beginner: { sets: 2, seconds: 20 },
  Intermediate: { sets: 3, seconds: 30 },
  Advanced: { sets: 4, seconds: 40 },
}
const guidance: Record<Goal, string> = {
  'Build muscle': 'Use a load or variation you can control through the full rep range. Add reps before increasing the difficulty.',
  'Get stronger': 'Choose a challenging variation you can complete with steady form. Rest fully between sets.',
  'Improve conditioning': 'Alternate timed intervals with brief strength sessions. Keep a pace you can repeat through the final set.',
}

export type TrainingPlan = {
  options: TrainerOptions
  week: string[]
  workouts: Workout[]
  guidance: string
}

export function buildTrainingPlan(options: TrainerOptions): TrainingPlan {
  const { goal, experience, equipment, days } = options
  if (!trainerGoals.includes(goal) || !trainerLevels.includes(experience) || !trainerEquipment.includes(equipment) ||
    !Number.isInteger(days) || days < 1 || days > 7) throw new RangeError('Choose valid trainer preferences.')
  const volume = effort[experience]
  const slots = [...schedule[days]]
  if (goal === 'Improve conditioning') {
    if (days === 3) {
      slots[2] = 'Conditioning'
      slots[4] = 'Full Body B'
    } else if (days < 3) slots[0] = 'Conditioning'
    else {
      slots[3] = 'Conditioning'
      slots[4] = 'Full Body B'
    }
  } else if (experience === 'Beginner' && days === 5) {
    slots[2] = 'Recovery'
  }
  if (goal === 'Improve conditioning' && days === 5) slots[2] = 'Recovery'
  const key = [trainerGoals.indexOf(goal), trainerLevels.indexOf(experience), trainerEquipment.indexOf(equipment), days].join('-')
  const workouts = new Map<Session, Workout>()
  const week = slots.map((session) => {
    if (!session) return ''
    const existing = workouts.get(session)
    if (existing) return existing.id
    let moves: Exercise[]
    let minutes: number
    if (session === 'Recovery') {
      moves = [{ name: 'Easy walk or march', sets: 2, reps: 1, seconds: 300 }]
      minutes = 10
    } else if (session === 'Conditioning') {
      moves = ['March in place', movements[equipment].squat[0], 'Step jack'].map((name) => ({
        name, reps: 1, sets: Math.min(3, volume.sets), seconds: volume.seconds,
      }))
      minutes = 10 + volume.sets * 3
    } else {
      moves = strengthMovements[session].map((movement) => {
        const [name, perSide] = movements[equipment][movement]
        const setTarget = goal === 'Improve conditioning' || movement === 'core' ? Math.min(volume.sets, 2) : volume.sets
        const reps = movement === 'core' ? '6–10' : goal === 'Get stronger' ? '5–8' :
          goal === 'Build muscle' ? '8–12' : '10–15'
        return { name, perSide, sets: setTarget, reps }
      })
      minutes = 5 + moves.reduce((total, move) => total + move.sets * (goal === 'Get stronger' ? 3 : 2), 0)
    }
    const workout = { id: 'trainer-v1-' + key + '-' + workouts.size, name: 'Trainer ' + session, minutes, moves }
    workouts.set(session, workout)
    return workout.id
  })
  return { options: { ...options }, week, workouts: [...workouts.values()], guidance: guidance[goal] }
}
