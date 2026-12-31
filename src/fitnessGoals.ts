import { isDay } from './analytics.ts'
import { buildTrainingPlan, trainerEquipment, trainerLevels, type TrainerOptions } from './trainer.ts'
import type { Data } from './model.ts'

export const fitnessGoals = ['Build muscle','Lose fat','Maintain fitness','Get stronger','Improve conditioning'] as const
export const activityLevels = ['Mostly seated','Lightly active','Moderately active','Very active'] as const
export const calorieSexes = ['Not specified','Female equation','Male equation'] as const
export const mealTypes = ['Breakfast','Lunch','Dinner','Snack','Other'] as const
export type FitnessProfile = {
  age: number; heightCm: number; startingKg: number; startingDay: string;
  sex: typeof calorieSexes[number]; activity: typeof activityLevels[number];
  goal: typeof fitnessGoals[number]; experience: TrainerOptions['experience'];
  equipment: TrainerOptions['equipment']; days: number;
  estimateCalories: boolean; targetKg?: number; proteinGoal?: number
}
export type FoodEntry = {
  id: string; day: string; meal: typeof mealTypes[number]; name: string;
  kcal: number; protein?: number
}
const number = (v: unknown, min:number,max:number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
const inList = <T extends string>(list: readonly T[], value:unknown): value is T => list.includes(value as T)
const obj = (v:unknown):v is Record<string,unknown> => !!v && typeof v==='object' && !Array.isArray(v)
export const bmi = (kg:number, cm:number) => kg / (cm / 100) ** 2
export function bmiCategory(value:number) {
  if(value < 18.5) return 'Below standard adult range'
  if(value < 25) return 'Within standard adult range'
  if(value < 30) return 'Above standard adult range'
  return 'High BMI screening range'
}
export function validateFitness(raw:unknown):FitnessProfile|undefined {
  if(!obj(raw)) return
  const {age,heightCm,startingKg,startingDay,sex,activity,goal,experience,equipment,days,estimateCalories,targetKg,proteinGoal}=raw
  if(!number(age,13,120)||!Number.isInteger(age)||!number(heightCm,100,250)||!number(startingKg,25,350)||!isDay(startingDay)
    ||!inList(calorieSexes,sex)||!inList(activityLevels,activity)||!inList(fitnessGoals,goal)
    ||!inList(trainerLevels,experience)||!inList(trainerEquipment,equipment)
    ||!number(days,1,7)||!Number.isInteger(days)||typeof estimateCalories!=='boolean'
    ||(targetKg!==undefined&&(!number(targetKg,25,350)||age<20||bmi(targetKg,heightCm)<18.5))
    ||(proteinGoal!==undefined&&(age<20||!number(proteinGoal,1,350)))) return
  return {age,heightCm,startingKg,startingDay,sex,activity,goal,experience,equipment,days,estimateCalories,
    ...(targetKg!==undefined?{targetKg}:{}),...(proteinGoal!==undefined?{proteinGoal}:{})}
}
export function validateFood(raw:unknown):FoodEntry|undefined {
  if(!obj(raw)) return
  const {id,day,meal,name,kcal,protein}=raw
  if(typeof id!=='string'||!(/^[a-zA-Z0-9_-]{1,120}$/).test(id)||!isDay(day)||!inList(mealTypes,meal)
    ||typeof name!=='string'||!name.trim()||name.length>120||/[\x00-\x1f\x7f]/.test(name)
    ||!number(kcal,0,10000)||!Number.isInteger(kcal)||(protein!==undefined&&!number(protein,0,350)))return
  return {id,day,meal,name:name.trim(),kcal,...(protein!==undefined?{protein}:{})}
}
export function currentWeight(data: Pick<Data,'measurements'>, profile: FitnessProfile, today:string) {
  const latest = (data.measurements??[]).filter(r=>isDay(r.day)&&r.day<=today&&r.day>=profile.startingDay&&number(r.weightKg,25,350))
    .sort((a,b)=>b.day.localeCompare(a.day))[0]
  return {kg:latest?.weightKg??profile.startingKg,day:latest?.day??profile.startingDay}
}
export function energyEstimate(profile: FitnessProfile, kg:number) {
  const index=activityLevels.indexOf(profile.activity)
  // Mifflin–St Jeor was derived from healthy adults aged 19–78. Use adult
  // BMI interpretation (20+) and do not prescribe targets outside that scope.
  if(!profile.estimateCalories||profile.age<20||profile.age>78||profile.sex==='Not specified'||!number(kg,25,350)
    ||bmi(kg,profile.heightCm)<18.5||index<0) return undefined
  const rest=10*kg+6.25*profile.heightCm-5*profile.age+(profile.sex==='Male equation'?5:-161)
  const maintenance=Math.round(rest*[1.25,1.4,1.6,1.8][index]/50)*50
  // These are cautious starting estimates, not prescribed deficits. Avoid
  // automatic reduction when near the low end of adult BMI or already at goal.
  const atTarget=profile.targetKg!==undefined&&(profile.goal==='Lose fat'?kg<=profile.targetKg:profile.goal==='Build muscle'?kg>=profile.targetKg:false)
  const delta=atTarget?0:profile.goal==='Lose fat'&&bmi(kg,profile.heightCm)>=20 ? -200 :profile.goal==='Build muscle'?200:0
  const suggested=maintenance+delta
  if(rest<=0||maintenance<1600||maintenance>4500||suggested<1600||suggested>4500) return undefined
  return {rest:Math.round(rest),maintenance,suggested}
}
export function nutritionTotals(entries: readonly FoodEntry[], day:string) {
  const foods=entries.map(validateFood).filter((e):e is FoodEntry=>!!e&&e.day===day)
  return {count:foods.length,kcal:foods.reduce((s,e)=>s+e.kcal,0),protein:foods.reduce((s,e)=>s+(e.protein??0),0),proteinCount:foods.filter(e=>e.protein!==undefined).length}
}
export function targetPlan(profile:FitnessProfile) {
  const goal=profile.goal==='Lose fat'||profile.goal==='Maintain fitness'?'Improve conditioning':profile.goal
  // Weight and gender alone cannot determine training ability; adapt the
  // sessions to the user's chosen goal, equipment, experience and availability.
  return buildTrainingPlan({goal,experience:profile.experience,equipment:profile.equipment,days:profile.days})
}
