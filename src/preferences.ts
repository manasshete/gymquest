/** Account-local display preferences. Workout and measurement records remain
 * canonical (kilograms and kilometres) so changing units never changes history. */
export type Appearance = 'system' | 'light' | 'dark'
export type WeightUnit = 'kg' | 'lb'
export type DistanceUnit = 'km' | 'mi'
export const REST_OPTIONS = [0, 30, 60, 90, 120, 180] as const
export type RestSeconds = typeof REST_OPTIONS[number]
export type Preferences = {
  appearance: Appearance
  weightUnit: WeightUnit
  distanceUnit: DistanceUnit
  restSeconds: RestSeconds
  haptics: boolean
}
export const DEFAULT_PREFERENCES: Readonly<Preferences> = Object.freeze({
  appearance: 'system',
  weightUnit: 'kg',
  distanceUnit: 'km',
  restSeconds: 90,
  haptics: true,
})

/** Old snapshots have no preferences; partial and malformed data are normalized
 * field by field. This never mutates the cached snapshot. */
export function normalizePreferences(value?: unknown): Preferences {
  const source = typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : {}
  const { appearance, weightUnit, distanceUnit, restSeconds, haptics } = source
  return {
    appearance: appearance === 'light' || appearance === 'dark' || appearance === 'system'
      ? appearance : DEFAULT_PREFERENCES.appearance,
    weightUnit: weightUnit === 'lb' || weightUnit === 'kg' ? weightUnit : DEFAULT_PREFERENCES.weightUnit,
    distanceUnit: distanceUnit === 'mi' || distanceUnit === 'km' ? distanceUnit : DEFAULT_PREFERENCES.distanceUnit,
    haptics: typeof haptics==='boolean' ? haptics : DEFAULT_PREFERENCES.haptics,
    restSeconds: REST_OPTIONS.includes(restSeconds as RestSeconds)
      ? restSeconds as RestSeconds : DEFAULT_PREFERENCES.restSeconds,
  }
}
const KG_PER_LB = 0.45359237
const KM_PER_MILE = 1.609344

// Use exact conversions at the input/display boundary; never round stored
// canonical values or repeatedly convert stored logs when a preference changes.
export const kgToDisplay = (kg: number, unit: WeightUnit) => unit === 'lb' ? kg / KG_PER_LB : kg
export const displayToKg = (value: number, unit: WeightUnit) => unit === 'lb' ? value * KG_PER_LB : value
export const kmToDisplay = (km: number, unit: DistanceUnit) => unit === 'mi' ? km / KM_PER_MILE : km
export const displayToKm = (value: number, unit: DistanceUnit) => unit === 'mi' ? value * KM_PER_MILE : value
// Optional conversion for data imported in metres; workout distanceKm remains km.
export const metresToDisplay = (metres: number, unit: DistanceUnit) => kmToDisplay(metres / 1000, unit)
export const displayToMetres = (value: number, unit: DistanceUnit) => displayToKm(value, unit) * 1000

/** Only for presenting a value or populating an existing numeric input. */
export const roundedDisplay = (value: number, precision = 2) => {
  const multiplier = 10 ** precision
  return Math.round((value + Number.EPSILON) * multiplier) / multiplier
}
const formatted = (value: number, precision: number) => new Intl.NumberFormat(undefined, {
  maximumFractionDigits: precision,
}).format(value)
export const formatWeight = (kg: number, unit: WeightUnit, precision = 2) =>
  formatted(kgToDisplay(kg, unit), precision) + ' ' + unit
export const formatDistance = (km: number, unit: DistanceUnit, precision = 2) =>
  formatted(kmToDisplay(km, unit), precision) + ' ' + unit
