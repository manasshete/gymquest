import { isDay } from './analytics.ts'

export const measurementFields = [
  { key: 'weightKg', label: 'Body weight', unit: 'kg', max: 1000 },
  { key: 'waistCm', label: 'Waist', unit: 'cm', max: 500 },
  { key: 'chestCm', label: 'Chest', unit: 'cm', max: 500 },
  { key: 'hipsCm', label: 'Hips', unit: 'cm', max: 500 },
  { key: 'armCm', label: 'Upper arm', unit: 'cm', max: 500 },
  { key: 'thighCm', label: 'Thigh', unit: 'cm', max: 500 },
] as const
export type MeasurementKey = typeof measurementFields[number]['key']
export type BodyMeasurement = { day: string } & Partial<Record<MeasurementKey, number>>

// Records contain only date and explicitly supported positive numeric fields.
export function validateMeasurement(raw: unknown): BodyMeasurement | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return
  const values = raw as Record<string, unknown>
  if (!isDay(values.day)) return
  const row: BodyMeasurement = { day: values.day }
  const allowed = new Set<string>(['day', ...measurementFields.map((field) => field.key)])
  if (Object.keys(values).some((key) => !allowed.has(key))) return
  let count = 0
  for (const { key, max } of measurementFields) {
    if (!Object.hasOwn(values, key)) continue
    const value = values[key]
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > max) return
    row[key] = value
    count++
  }
  return count ? row : undefined
}
export function measurementSeries(rows: BodyMeasurement[], key: MeasurementKey) {
  const series = new Map<string, number>()
  for (const raw of rows) {
    const row = validateMeasurement(raw)
    if (row && row[key] !== undefined) series.set(row.day, row[key]!)
  }
  return [...series.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, value]) => ({ day, value }))
}
