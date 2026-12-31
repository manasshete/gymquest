/** Broad-region vocabulary, not a clinical or precise anatomical model. */
export const schematicMuscles = ['Chest','Shoulders','Lats','Upper back','Lower back','Biceps','Triceps','Forearms','Quadriceps','Hamstrings','Glutes','Calves','Core'] as const
export type SchematicMuscle = typeof schematicMuscles[number]
export type MuscleValue = { group: string; count: number }
export const isSchematicMuscle = (group:string):group is SchematicMuscle =>
  (schematicMuscles as readonly string[]).includes(group)
export function muscleHighlights(primary: readonly string[] = [], secondary: readonly string[] = []) {
  const main = [...new Set(primary)].filter(isSchematicMuscle)
  const supporting = [...new Set(secondary)].filter(isSchematicMuscle).filter(group=>!main.includes(group))
  return {
    main, supporting,
    notMapped: [...new Set([...primary,...secondary])].filter(group=>!isSchematicMuscle(group)),
  }
}
export function muscleIntensity(values: readonly MuscleValue[]) {
  const counts: Record<string,number> = Object.create(null)
  for(const {group,count} of values){
    if(!Number.isFinite(count)||count<=0)continue
    counts[group]=(counts[group]??0)+count
  }
  const mapped=Object.entries(counts).filter(([group])=>isSchematicMuscle(group))
  const max=Math.max(0,...mapped.map(([,count])=>count))
  return {
    ratios:Object.fromEntries(mapped.map(([group,count])=>[group,count/max])),
    mapped,
    notMapped:Object.entries(counts).filter(([group])=>!isSchematicMuscle(group)),
  }
}
