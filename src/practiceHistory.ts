import { completedSets, exerciseKey } from './analytics.ts'
import { findPractice, type Skill } from './calisthenics.ts'
import { shift, type Log } from './model.ts'
import { trackingKind } from './tracking.ts'

export type Performance = {
  name: string
  unit: 'reps' | 'sec'
  value: number
  day: string
}

export function practiceHistory(logs: Log[], today: string, skill?: Skill) {
  const sessions: { log: Log; results: Performance[] }[] = []
  const best = new Map<string, Performance>()
  const days = new Set<string>()
  const seen = new Set<string>()
  const from = shift(today, -27)
  for (const log of logs) {
    const practice = findPractice(log.workout.id)
    if (!practice || (skill && practice.skill?.id !== skill.id) || seen.has(log.id)) continue
    const sets = completedSets(log)
    if (!sets.length) continue
    seen.add(log.id)
    if (log.day >= from && log.day <= today) days.add(log.day)
    const results: Performance[] = []
    for (const stage of practice.stages) {
      const { move } = stage
      const timed = trackingKind(move) === 'duration'
      let value = 0
      for (const set of sets) {
        if (exerciseKey(set.exercise.name) !== exerciseKey(move.name) ||
          trackingKind(set.exercise) !== trackingKind(move)) continue
        const actual = timed ? set.record?.seconds : set.record?.reps
        if (actual && Number.isFinite(actual)) value = Math.max(value, actual)
      }
      if (!value) continue
      const name = move.name
      const result: Performance = { name, value, unit: timed ? 'sec' : 'reps', day: log.day }
      results.push(result)
      if (value > (best.get(name)?.value ?? 0)) best.set(name, result)
    }
    sessions.push({ log, results })
  }
  return { sessions, best: [...best.values()], days: days.size }
}
