import {test} from 'node:test'
import assert from 'node:assert/strict'
import {bmi,bmiCategory,validateFitness,validateFood,currentWeight,energyEstimate,nutritionTotals,targetPlan} from '../src/fitnessGoals.ts'
import {initial} from '../src/model.ts'
import {combineProgress,recordChanges} from '../src/progress.ts'
const profile={age:25,heightCm:175,startingKg:70,startingDay:'2026-12-31',sex:'Male equation',activity:'Moderately active',goal:'Build muscle',experience:'Beginner',equipment:'Full gym',days:4,estimateCalories:true,targetKg:75,proteinGoal:100}
const food={id:'abc',day:'2026-12-31',meal:'Lunch',name:'Rice and beans',kcal:450,protein:18}
test('standard BMI is independent of sex and current weight comes from latest weigh-in',()=>{
 assert.equal(bmi(70,175),70/1.75**2)
 assert.equal(bmiCategory(18.5),'Within standard adult range')
 assert.equal(bmiCategory(25),'Above standard adult range')
 assert.equal(bmiCategory(30),'High BMI screening range')
 assert.deepEqual(currentWeight({measurements:[{day:'2027-01-02',weightKg:71},{day:'2026-12-29',weightKg:50},{day:'2027-01-10',weightKg:90}]},profile,'2027-01-03'),{kg:71,day:'2027-01-02'})
})
test('estimate uses Mifflin equation and suppresses unsafe/inapplicable targets',()=>{
 assert.equal(energyEstimate(profile,70).rest,1674)
 assert.equal(energyEstimate(profile,70).suggested,2900)
 assert.equal(energyEstimate({...profile,goal:'Lose fat',targetKg:65},70).suggested,2500)
 for(const p of [{age:19},{age:79},{sex:'Not specified'},{estimateCalories:false}])assert.equal(energyEstimate({...profile,...p},70),undefined)
 assert.equal(energyEstimate(profile,50),undefined)
 assert.equal(energyEstimate({...profile,targetKg:70},70).suggested,2700)
 assert.equal(energyEstimate({...profile,goal:'Lose fat'},61).suggested,energyEstimate({...profile,goal:'Maintain fitness'},61).suggested)
})
test('profile and food input validation rejects bad or unsafe values',()=>{
 assert.deepEqual(validateFitness(profile),profile)
 for(const p of [{age:19},{age:NaN},{heightCm:0},{targetKg:35},{days:8},{estimateCalories:'true'}]) assert.equal(validateFitness({...profile,...p}),undefined)
 assert.equal(validateFood({...food,day:'2026-02-30'}),undefined)
 assert.equal(validateFood({...food,kcal:-5}),undefined)
 assert.equal(validateFood({...food,kcal:'450'}),undefined)
 assert.equal(validateFood({...food,name:' '}),undefined)
 assert.deepEqual(validateFood(food),food)
})
test('daily totals omit missing entries and do not assume unlogged protein',()=>{
 const rows=[food,{...food,id:'b',protein:undefined,kcal:100},{...food,id:'c',day:'2026-12-30'}]
 assert.deepEqual(nutritionTotals(rows,food.day),{count:2,kcal:550,protein:18,proteinCount:1})
 assert.equal(nutritionTotals(rows,'2027-01-01').count,0)
})
test('recommended plan uses user preferences, and has valid scheduled routines',()=>{
 const p=targetPlan(profile)
 assert.equal(p.week.filter(Boolean).length,4)
 assert.ok(p.week.every(id=>!id||p.workouts.some(w=>w.id===id)))
 assert.notDeepEqual(targetPlan({...profile,equipment:'Bodyweight only'}).workouts,p.workouts)
 assert.equal(targetPlan({...profile,goal:'Lose fat'}).options.goal,'Improve conditioning')
})
test('privacy queue: profile, meals and independent tombstones sync without mutating existing workout plan',()=>{
 const data=initial('2026-12-31'),updated={...data,fitness:profile,foods:[food]}
 const pending=recordChanges(data,updated,{})
 assert.deepEqual(Object.keys(pending).sort(),['fitness:profile','food:abc'])
 const synced=combineProgress(data,[],pending)
 assert.deepEqual(synced.fitness,profile);assert.deepEqual(synced.foods,[food])
 assert.deepEqual(synced.plan,data.plan);assert.deepEqual(synced.workouts,data.workouts)
 const dropped=recordChanges(synced,{...synced,fitness:undefined,foods:[]},{})
 assert.equal(dropped['food:abc'].entry.payload,null)
 assert.equal(dropped['fitness:profile'].entry.payload,null)
 const merged=combineProgress(synced,Object.values(pending).map(p=>p.entry),dropped)
 assert.equal(merged.fitness,undefined);assert.deepEqual(merged.foods,[])
})
