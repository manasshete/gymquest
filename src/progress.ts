import type { Data, Habit, Log } from './model.ts'

export type Entry = { entry_key: string; payload: Log | Habit | true | null }
export type Pending = Record<string, { entry: Entry; importOnly: boolean }>

function entries(data: Data) {
  const all = new Map<string, Entry['payload']>()
  for (const log of data.logs) all.set('log:' + log.id, log)
  for (const habit of data.habits) all.set('habit:' + habit.id, habit)
  for (const [day, ids] of Object.entries(data.checks)) {
    for (const id of ids) all.set('check:' + day + ':' + id, true)
  }
  return all
}

// A first upload can fill gaps in an account, but must never override newer data.
export function importProgress(data: Data): Pending {
  const pending: Pending = {}
  for (const [entry_key, payload] of entries(data)) {
    pending[entry_key] = { entry: { entry_key, payload }, importOnly: true }
  }
  for (const id of ['water', 'protein', 'sleep']) {
    const entry_key = 'habit:' + id
    pending[entry_key] ??= { entry: { entry_key, payload: null }, importOnly: true }
  }
  return pending
}

export function recordChanges(before: Data, after: Data, pending: Pending): Pending {
  const previous = entries(before)
  const next = entries(after)
  const result = { ...pending }
  for (const entry_key of new Set([...previous.keys(), ...next.keys()])) {
    const payload = next.get(entry_key) ?? null
    if (JSON.stringify(previous.get(entry_key)) === JSON.stringify(next.get(entry_key))) continue
    result[entry_key] = { entry: { entry_key, payload }, importOnly: false }
  }
  return result
}

export function combineProgress(local: Data, remote: Entry[], pending: Pending): Data {
  const merged = new Map(remote.map((row) => [row.entry_key, row.payload]))
  for (const { entry, importOnly } of Object.values(pending)) {
    if (!importOnly || !merged.has(entry.entry_key)) merged.set(entry.entry_key, entry.payload)
  }
  const logs: Log[] = []
  const habits: Habit[] = []
  const checks: Data['checks'] = {}
  const hasHabits = [...merged.keys()].some((key) => key.startsWith('habit:'))
  for (const [key, value] of merged) {
    if (!value) continue
    const [kind, id, habit] = key.split(':')
    if (kind === 'log' && typeof value === 'object' && 'workout' in value && value.id === id) {
      logs.push(value)
    } else if (kind === 'habit' && typeof value === 'object' && 'icon' in value && value.id === id) {
      habits.push(value)
    } else if (kind === 'check' && value === true && habit) {
      checks[id] ??= []
      checks[id].push(habit)
    }
  }
  logs.sort((a, b) => b.day.localeCompare(a.day))
  habits.reverse()
  return { ...local, logs, habits: hasHabits ? habits : local.habits, checks }
}
