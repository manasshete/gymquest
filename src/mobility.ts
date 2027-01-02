import type { Workout, Log } from './model.ts'
import { catalogWithCustom, exerciseKey, type LibraryExercise } from './routineLibrary.ts'

export type MobilityPhase = 'warmup' | 'cooldown'
export type MobilityStep = { id: string; name: string; seconds: number; cue: string; demo?: string }
type Region = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'core' | 'wrists'
const regionByMuscle: Record<string, Region | undefined> = {
  Chest:'chest', Shoulders:'shoulders', Lats:'back', 'Upper back':'back', Biceps:'arms',
  Triceps:'arms', Forearms:'wrists', Quadriceps:'legs', Hamstrings:'legs', Glutes:'legs',
  Calves:'legs', Core:'core', 'Lower back':'core',
}
const all: Region[] = ['chest','back','shoulders','legs','core']
const step = (id:string,name:string,seconds:number,cue:string,demo?:string):MobilityStep=>({id,name,seconds,cue,...(demo?{demo}:{})})
const bilateral = (id:string,name:string,cue:string):MobilityStep[] =>
  ['left','right'].map(side=>step(id+'-'+side,name+' · '+side,25,cue+' Work on the '+side+' side.'))
const warm: Record<Region,MobilityStep[]> = {
  chest:[step('chest-open','Arm openings',40,'Stand tall. Slowly open your arms at chest height, then bring them together. Stay within a comfortable range.')],
  back:[step('scap','Shoulder blade squeezes',40,'With relaxed arms, gently draw the shoulder blades toward each other, then release. Keep the neck relaxed.')],
  shoulders:[step('circles','Arm circles',40,'Make small, controlled circles, gradually increasing only as comfortable. Change direction halfway.')],
  arms:[step('elbows','Elbow bends and extensions',40,'Bend and straighten your elbows without resistance. Keep the shoulders relaxed and turn the palms gently.')],
  legs:[step('squats','Easy bodyweight squats',45,'Use a chair or wall for balance if needed. Bend hips and knees in a shallow, comfortable range and stand slowly.','Bodyweight squat'),
    step('ankle','Ankle rocks',40,'Hold a wall. Shift weight gently forward over one ankle without lifting the heel, then switch halfway.')],
  core:[step('march-core','Standing knee lifts',40,'Stand tall with support if needed. Alternate lifting one knee without swinging or leaning back.')],
  wrists:[step('wrist-circle','Wrist circles',40,'Open and close your hands, then gently circle both wrists. Avoid forcing the range.')],
}
const cool: Record<Region,MobilityStep[]> = {
  chest:bilateral('chest-stretch','Gentle wall chest stretch','Place the forearm against a wall at a comfortable height and turn your chest slightly away. Keep the shoulder low.'),
  back:bilateral('lat','Supported side reach','Hold a stable surface, step slightly back and reach one arm forward and across gently. Keep your back comfortable.'),
  shoulders:bilateral('shoulder','Cross-body shoulder stretch','Bring one arm across your chest. Support above the elbow with the other hand, without pulling on the joint.'),
  arms:bilateral('triceps','Overhead triceps stretch','Raise one arm, bend the elbow, and lightly support it with the other hand. Keep ribs relaxed; skip if overhead is uncomfortable.'),
  legs:[...bilateral('calf','Wall calf stretch','Face a wall, place one foot behind you and keep its heel down as you gently lean forward.'),
    ...bilateral('ham','Seated hamstring stretch','Sit on a stable chair. Extend one leg, heel on floor, and hinge forward slightly from the hips with a neutral back.'),
    ...bilateral('quad','Standing quad stretch','Hold a stable support, bend one knee and gently bring the heel toward the buttock if comfortable. Keep knees close and do not force the knee.')],
  core:bilateral('side','Gentle standing side stretch','Stand tall and reach one arm up, leaning slightly to the opposite side. Avoid twisting or forcing your back.'),
  wrists:bilateral('forearm','Gentle forearm stretch','Extend one arm with elbow soft, palm forward, and use the other hand to gently guide the wrist back. Do not force fingers or wrist.'),
}

export function mobilityRegions(workout: Workout, custom: LibraryExercise[] = []): Region[] {
  const entries = new Map(catalogWithCustom(custom).map(e=>[exerciseKey(e.name),e]))
  const regions = new Set<Region>()
  for (const move of workout.moves) {
    const key=exerciseKey(move.name), item=entries.get(key)
    if(item) {
      for(const muscle of [item.muscle,...item.secondary??[]]) {
        if(muscle==='Full body')all.forEach(r=>regions.add(r))
        else if(regionByMuscle[muscle])regions.add(regionByMuscle[muscle]!)
      }
      if(item.muscle==='Cardio')regions.add('legs')
    } else {
      // Calisthenics progression names outside the exercise catalog.
      if(/pull|row|hang|muscle up|transition/.test(key)){regions.add('back');regions.add('shoulders');regions.add('arms');regions.add('wrists')}
      if(/push up|dip|support|handstand|pike/.test(key)){regions.add('chest');regions.add('shoulders');regions.add('arms');regions.add('wrists')}
      if(/l sit|compression|hollow|plank|pike|knee raise|tuck/.test(key))regions.add('core')
      if(/squat|lunge|step up|deadlift|leg |calf|bridge/.test(key))regions.add('legs')
      if(/wrist|handstand/.test(key))regions.add('wrists')
    }
  }
  return regions.size?[...regions]:['shoulders','legs','core']
}
export const completedWorkout = (log:Log):Workout => ({...log.workout,
  moves:log.workout.moves.filter((_,i)=>log.done.some(id=>id.startsWith(i+'-')))})
export function mobilityPlan(workout:Workout, phase:MobilityPhase, custom:LibraryExercise[]=[]):MobilityStep[] {
  const regions=mobilityRegions(workout,custom)
  return phase==='warmup'
    ? [step('warm-walk','Easy walk or march',300,'Start slowly; gradually increase to a comfortable pace. You should still be able to talk.','March in place'),...regions.flatMap(r=>warm[r])]
    : [step('cool-walk','Slow walk',300,'Gradually reduce your pace until your breathing settles. Take longer if needed.'),...regions.flatMap(r=>cool[r])]
}
export const mobilitySeconds = (steps:MobilityStep[]) => steps.reduce((sum,s)=>sum+s.seconds,0)
export const secondsLeft = (until:number,now:number) => Math.max(0,Math.ceil((until-now)/1000))
