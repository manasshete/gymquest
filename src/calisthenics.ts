import type { Exercise, Workout } from './model.ts'

export const equipment = ['No equipment', 'Pull-up bar', 'Parallel bars', 'Resistance bands'] as const
export type Equipment = typeof equipment[number]
export type Stage = {
  id: string
  move: Exercise
  gear: Equipment[]
  cue: string
  easier: string
}
export type Skill = {
  id: string
  name: string
  target: string
  readiness: { id: string; text: string }[]
  stages: Stage[]
  supervisedFrom?: string
}
export type SkillPlan = {
  stage?: string
  checks?: string[]
  unlocked?: boolean
  date?: string
}
export type PracticePlan = { goal?: string; skills: Record<string, SkillPlan> }

const floor = 'No equipment'
const bar = 'Pull-up bar'
const rails = 'Parallel bars'
const band = 'Resistance bands'

function drill(id: string, name: string, gear: Equipment | Equipment[], target: number | { seconds: number },
  restSeconds: number, cue: string, easier: string): Stage {
  const move: Exercise = { name, sets: 2, reps: typeof target === 'number' ? target : 1, restSeconds }
  if (typeof target !== 'number') {
    move.seconds = target.seconds
    move.tracking = 'duration'
  }
  return { id, move, gear: Array.isArray(gear) ? gear : [gear], cue, easier }
}

const pull = drill('strict', 'Pull-up', bar, 2, 120,
  'Start still with palms away. Draw your elbows toward your ribs until your chin clears the bar. Lower slowly without swinging.',
  'Keep your feet on a stable platform for help.')
const push = drill('strict', 'Push-up', floor, 5, 75,
  'Keep a straight line from shoulders to heels. Lower your chest between your hands, then press the floor away.',
  'Raise your hands onto a sturdy counter.')
const deadBug = drill('dead-bug', 'Dead bug', floor, 4, 45,
  'Lie on your back with knees over hips. Exhale as you reach one heel and the opposite arm away. Return before your back arches.',
  'Keep your arms still and tap one heel at a time.')
deadBug.move.perSide = true
const compression = drill('compression', 'Seated compression', floor, 5, 45,
  'Sit tall with knees slightly bent. Press your hands beside your thighs and lift your heels briefly. Keep your torso still.',
  'Lift one heel at a time.')
const incline = drill('incline', 'Incline push-up', floor, 6, 60,
  'Use a fixed counter or wall. Brace your trunk and bring your chest toward your hands with elbows angled back.',
  'Stand closer to the wall.')
const squat = drill('squat', 'Bodyweight squat', floor, 6, 60,
  'Keep your whole foot down. Bend the knees and hips together, then stand with knees tracking over toes.',
  'Use a shallow range with a wall for balance.')
const bridge = drill('bridge', 'Glute Bridge', floor, 6, 60,
  'Lie with feet flat and knees bent. Press through your feet to lift your hips, stopping before your lower back arches.',
  'Lift only a few centimetres.')

export const skills: Skill[] = [
  {
    id: 'muscle-up', name: 'Bar muscle-up',
    target: 'Pull from a still hang into straight-arm support above a fixed bar without a swing or kick.',
    readiness: [
      { id: 'hang', text: 'Hold an active hang for 15 seconds with steady shoulders.' },
      { id: 'pull', text: 'Repeat 5 strict pull-ups and 3 high pulls without swinging.' },
      { id: 'dip', text: 'Control 5 straight-bar dips through a comfortable range.' },
      { id: 'transition', text: 'Show a coach 3 smooth assisted transitions and a controlled exit.' },
    ],
    supervisedFrom: 'support',
    stages: [
      drill('row', 'Low-bar row', bar, 5, 75,
        'Use a fixed waist-high bar. Keep heels down and pull your ribs toward the bar in one line.',
        'Stand more upright, with bent knees.'),
      drill('active-hang', 'Active hang', bar, { seconds: 10 }, 75,
        'Start with feet supported. Keep elbows straight and gently draw the shoulders away from the ears.',
        'Leave some weight on your feet.'),
      drill('scapular', 'Scapular pull-up', bar, 4, 75,
        'With straight arms, lift your chest a little by moving the shoulder blades down. Return slowly.',
        'Use a low bar and keep toes on the ground.'),
      pull,
      drill('high-pull', 'High pull-up', bar, 2, 120,
        'From a still hang, pull the bar toward your upper chest. End the set when you lose height or start swinging.',
        'Use a foot-assisted pull-up.'),
      drill('support', 'Straight-bar support', bar, { seconds: 8 }, 90,
        'Use a low fixed bar with a coach. Press through both hands and hold the bar near your hips with feet ready to support you.',
        'Keep both feet planted and shift only a little weight to your hands.'),
      drill('dip', 'Straight-bar dip', bar, 3, 120,
        'With a coach at a low bar, bend the elbows slightly as your chest moves forward. Press back to support before the shoulders roll forward.',
        'Use your legs for support or return to the static hold.'),
      drill('transition', 'Low-bar transition', bar, 2, 120,
        'With a coach and both feet grounded, pull close to a low bar. Shift both elbows over together into supported balance. Reverse slowly.',
        'Rehearse just the pull with your feet firmly planted.'),
      drill('full', 'Strict bar muscle-up', bar, 1, 180,
        'Only practise with a qualified coach, spotting and a clear landing area after demonstrating the prerequisites. Keep the bar close and both elbows even. Stop before a swing or one-sided turnover.',
        'Return to the coached low-bar transition.'),
    ],
  },
  {
    id: 'pull-up', name: 'Pull-up',
    target: 'Lift your chin above the bar from straight arms and lower under control. Build toward harder variations.',
    readiness: [
      { id: 'grip', text: 'Hold a supported hang for 15 seconds with a secure grip.' },
      { id: 'lower', text: 'Lower smoothly for 3 seconds on 3 assisted repetitions.' },
      { id: 'strict', text: 'Repeat 5 strict pull-ups before adding difficulty.' },
    ],
    stages: [
      drill('assisted', 'Foot-assisted pull-up', bar, 4, 90,
        'Use a low fixed bar with feet planted. Pull elbows down and use only enough leg help to keep the motion smooth.',
        'Bend your knees and use more leg support.'),
      drill('band', 'Band-assisted pull-up', [bar, band], 4, 90,
        'Have a coach check the band and attachment. Use a stable step to get in and out. Keep the band clear of your face and lower slowly.',
        'Use a low bar with both feet supported instead.'),
      drill('eccentric', 'Eccentric pull-up', bar, 2, 120,
        'Use a stable step to start with your chin above the bar. Lower for about 3 seconds and regain foot support between reps.',
        'Keep your toes supported throughout the descent.'),
      pull,
      drill('pause', 'Paused pull-up', bar, 2, 120,
        'Pause for one breath with your chin above the bar. Lower without letting the shoulders shrug.',
        'Skip the pause and repeat strict reps.'),
      drill('weighted', 'Weighted pull-up', bar, 1, 150,
        'Once strict reps are repeatable, use a secure dip belt with a small load. Record only added weight. Keep the same range and tempo.',
        'Remove the load and practise a paused pull-up.'),
    ],
  },
  {
    id: 'push-dip', name: 'Push-up & dip',
    target: 'Develop a controlled floor push-up and press up from a comfortable dip on parallel bars.',
    readiness: [
      { id: 'plank', text: 'Hold a straight plank for 20 seconds and complete 8 incline push-ups.' },
      { id: 'push', text: 'Perform 5 floor push-ups with steady hips.' },
      { id: 'support', text: 'Hold bar support for 15 seconds and repeat 5 assisted dips comfortably.' },
    ],
    stages: [
      incline, push,
      drill('support', 'Parallel-bar support', rails, { seconds: 10 }, 75,
        'Use stable low bars. Press down with straight arms and keep your shoulders away from your ears.',
        'Keep your toes on the floor.'),
      drill('assisted', 'Foot-assisted dip', rails, 4, 90,
        'Keep your feet on the ground or a secure platform. Bend your elbows back through a short range and press up with leg help.',
        'Shorten the range and put more weight on your feet.'),
      drill('strict-dip', 'Strict dip', rails, 2, 120,
        'Start in steady support. Lower slowly only as far as you can keep the shoulders stable. Press up without bouncing.',
        'Restore foot support and decrease depth.'),
    ],
  },
  {
    id: 'handstand', name: 'Handstand',
    target: 'Balance on your hands with a controlled entry and exit. Practise inversion with a qualified spotter and clear, padded space.',
    readiness: [
      { id: 'wrist', text: 'Shift weight onto both palms comfortably and hold a pike for 20 seconds.' },
      { id: 'wall', text: 'Hold a wall handstand for 20 seconds with steady breathing.' },
      { id: 'exit', text: 'Demonstrate a safe exit and a controlled entry to your coach before independent balance.' },
    ],
    supervisedFrom: 'wall',
    stages: [
      drill('wrist', 'Wrist rocks', floor, 6, 45,
        'On hands and knees, spread your fingers. Gently shift forward over your palms and back through a comfortable range.',
        'Use a wall to reduce the load on your wrists.'),
      drill('pike', 'Pike support', floor, { seconds: 12 }, 60,
        'Press the floor away with straight arms. Raise your hips and keep your head between your arms, with knees soft.',
        'Keep your knees down for a tabletop hold.'),
      drill('wall', 'Wall-assisted pike', floor, { seconds: 8 }, 90,
        'With a spotter, place feet low on a clear wall and push tall through your shoulders. Keep the hips bent and step down slowly.',
        'Keep both feet on the floor in pike support.'),
      drill('hold', 'Wall handstand', floor, { seconds: 10 }, 120,
        'Use a coached entry and exit. Keep your ribs drawn in, shoulders lifted and feet lightly touching the wall. Come down before fatigue.',
        'Return to the low wall pike with a spotter.'),
      drill('balance', 'Independent balance', floor, { seconds: 3 }, 120,
        'Only after your coach confirms a reliable exit, practise a brief balance away from the wall with a spotter nearby. Press evenly through the fingers and palms.',
        'Stay at the wall with your coach.'),
    ],
  },
  {
    id: 'l-sit', name: 'L-sit',
    target: 'Support your body on straight arms with both legs extended in front of you at hip height.',
    readiness: [
      { id: 'compression', text: 'Lift both heels from seated for 5 controlled repetitions.' },
      { id: 'support', text: 'Hold a stable tuck for 10 seconds without shrugging.' },
      { id: 'extension', text: 'Extend either leg for 5 seconds while keeping hips lifted.' },
    ],
    stages: [
      compression,
      drill('tuck', 'Seated tuck hold', floor, { seconds: 8 }, 45,
        'Sit with knees bent. Press your palms beside your hips, lift your feet and keep your seat down.',
        'Keep one heel down and switch sides.'),
      drill('support', 'Supported tuck', rails, { seconds: 6 }, 75,
        'On stable low parallel bars, press down to lift the hips and draw the knees toward your chest. Breathe steadily.',
        'Rest one toe on the floor.'),
      drill('single', 'One-leg L-sit', rails, { seconds: 5 }, 90,
        'Start in a supported tuck. Extend one leg without dropping the hips. Alternate legs across sets.',
        'Extend only partway or hold a tuck.'),
      drill('full', 'L-sit', rails, { seconds: 5 }, 90,
        'Press the bars down and gradually straighten both knees. Keep the shoulders low and stop before your hips drop.',
        'Bend both knees or extend a single leg.'),
    ],
  },
  {
    id: 'core', name: 'Core strength',
    target: 'Control your pelvis and rib position during floor drills and hanging leg raises.',
    readiness: [
      { id: 'brace', text: 'Complete 6 dead bugs per side without arching your back.' },
      { id: 'hollow', text: 'Hold a tucked hollow position for 15 seconds while breathing.' },
      { id: 'hang', text: 'Hold a steady 15-second hang and perform 5 knee raises without swinging.' },
    ],
    stages: [
      deadBug,
      drill('hollow', 'Hollow-body hold', floor, { seconds: 10 }, 60,
        'Lie on your back, knees tucked and shoulders slightly raised. Keep the lower back gently against the floor. Reach farther only if you can breathe steadily.',
        'Keep your head down and one foot planted.'),
      drill('crunch', 'Reverse Crunch', floor, 5, 60,
        'With bent knees, curl your pelvis just off the floor. Lower slowly and pause before the next rep.',
        'Practise a small pelvic tilt with feet grounded.'),
      drill('knee', 'Hanging knee raise', bar, 4, 90,
        'Start in a steady hang. Raise your knees and curl the pelvis slightly. Lower until still before repeating.',
        'Use a reverse crunch on the floor.'),
      drill('leg', 'Hanging leg raise', bar, 3, 120,
        'Keep your shoulders active. Raise your legs only as high as you can control without swinging, then lower slowly.',
        'Bend your knees and reduce the range.'),
    ],
  },
]

export const starters = [
  { id: 'basics', name: 'Full body basics', stages: [squat, incline, bridge] },
  { id: 'floor', name: 'Core & compression', stages: [deadBug, compression] },
]

export function practiceWorkout(path: Skill, stage: Stage): Workout {
  return {
    id: 'gq-skill-' + path.id + '-' + stage.id,
    name: path.name + ' · ' + stage.move.name,
    minutes: 6,
    moves: [stage.move],
  }
}

export function starterWorkout(session: typeof starters[number]): Workout {
  return {
    id: 'gq-skill-starter-' + session.id,
    name: session.name,
    minutes: session.stages.length * 4,
    moves: session.stages.map(stage => stage.move),
  }
}

export function currentStage(skill: Skill, plan?: SkillPlan) {
  return skill.stages.find(stage => stage.id === plan?.stage) ?? skill.stages[0]
}

export function needsCoach(skill: Skill, stage: Stage) {
  const first = skill.stages.findIndex(item => item.id === skill.supervisedFrom)
  return first >= 0 && skill.stages.indexOf(stage) >= first
}

export function updateSkill(plan: PracticePlan, skill: Skill, change: SkillPlan): PracticePlan {
  return {
    ...plan,
    skills: { ...plan.skills, [skill.id]: { ...plan.skills[skill.id], ...change } },
  }
}

const sessions = new Map<string, { skill?: Skill; stages: Stage[] }>()
for (const skill of skills) {
  for (const stage of skill.stages) {
    sessions.set(practiceWorkout(skill, stage).id, { skill, stages: [stage] })
  }
}
for (const session of starters) sessions.set(starterWorkout(session).id, { stages: session.stages })

export const findPractice = (id: string) => sessions.get(id)
