import { useCallback, useEffect, useRef, useState } from 'react'
import { client } from './client'
import type { Active } from './model'

type WorkoutSummary = { name: string; exercises: string[] }
type Recent = WorkoutSummary & { day: string; sets: number }
export type FriendProfile = { id: string; name: string; sharing: boolean; xp: number | null; workouts: number | null; live: WorkoutSummary | null; recent: Recent[] | null }
type Activity = { sharing: boolean; people: FriendProfile[] }

async function rpc(op: string, args: Record<string, unknown> = {}) {
  const { data, error } = await client!.rpc('gymquest_friend_activity', { op, ...args })
    .abortSignal(AbortSignal.timeout(12000))
  if (error) throw error
  return data as Activity
}

export function useFriendActivity(userId: string | undefined, visible: boolean, active: Active | undefined) {
  const [directory, setDirectory] = useState<Activity>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const changing = useRef(false)
  const generation = useRef(0)
  const refresh = useCallback(async () => {
    if (!userId || pending.current || changing.current) return
    pending.current = true
    const request = ++generation.current
    try {
      const result = await rpc('list')
      if (generation.current === request) {
        setDirectory(result)
        setError('')
      }
    } catch {
      if (generation.current === request) setError('Could not refresh friend activity. Try again.')
    } finally { pending.current = false }
  }, [userId])
  useEffect(() => {
    generation.current++
    setDirectory(undefined)
    if (userId) void refresh()
    return () => { generation.current++ }
  }, [userId, refresh])
  useEffect(() => {
    if (!userId || !visible) return
    const load = () => { if (!document.hidden) void refresh() }
    load()
    const timer = window.setInterval(load, 15000)
    window.addEventListener('online', load)
    document.addEventListener('visibilitychange', load)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('online', load)
      document.removeEventListener('visibilitychange', load)
    }
  }, [userId, visible, refresh])
  // Only share a currently running workout, never the private log, weights, notes or habits.
  const snapshot = active && active.start !== null ? JSON.stringify({
    name: active.workout.name.slice(0,80),
    exercises: active.workout.moves.slice(0,50).map((move) => move.name.slice(0,80))
  }) : null
  const sharing = directory?.sharing === true
  useEffect(() => {
    if (!userId || !sharing) return
    let cancelled = false
    const publish = () => {
      if (cancelled || document.hidden) return
      void rpc('heartbeat', { activity: snapshot ? JSON.parse(snapshot) : null }).catch(() => {})
    }
    publish()
    const timer = window.setInterval(publish, 30000)
    document.addEventListener('visibilitychange', publish)
    window.addEventListener('online', publish)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', publish)
      window.removeEventListener('online', publish)
    }
  }, [userId, sharing, snapshot])

  async function setSharing(share: boolean) {
    if (!userId || changing.current) return
    changing.current = true
    setBusy(true)
    const request = ++generation.current
    try {
      const result = await rpc('sharing', { share })
      if (generation.current === request) {
        setDirectory(result)
        setError('')
      }
    } catch {
      if (generation.current === request) setError('Could not save sharing preference. Try again.')
    } finally { changing.current = false; setBusy(false) }
  }
  return { directory, error, busy, refresh, setSharing }
}
export type FriendActivity = ReturnType<typeof useFriendActivity>
