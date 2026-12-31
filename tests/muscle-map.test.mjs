import test from 'node:test'
import assert from 'node:assert/strict'
import {muscleHighlights,muscleIntensity} from '../src/muscleMapData.ts'

test('schematic highlights only explicit mapped catalog groups; primary overrides secondary',()=>{
 const result=muscleHighlights(['Chest','Other'],['Chest','Triceps','Shoulders','Cardio'])
 assert.deepEqual(result,{main:['Chest'],supporting:['Triceps','Shoulders'],notMapped:['Other','Cardio']})
 assert.deepEqual(muscleHighlights(['Unknown']),{main:[],supporting:[],notMapped:['Unknown']})
})
test('distribution normalizes classified broad-muscle counts and leaves non-specific groups unmapped',()=>{
 const result=muscleIntensity([{group:'Chest',count:4},{group:'Chest',count:2},{group:'Triceps',count:3},{group:'Other',count:20},{group:'Cardio',count:4},{group:'Lats',count:0},{group:'Glutes',count:-1},{group:'Core',count:NaN}])
 assert.deepEqual(result.ratios,{Chest:1,Triceps:0.5})
 assert.deepEqual(result.mapped,[['Chest',6],['Triceps',3]])
 assert.deepEqual(result.notMapped,[['Other',20],['Cardio',4]])
 assert.deepEqual(muscleIntensity([{group:'unknown',count:2}]).ratios,{})
})
