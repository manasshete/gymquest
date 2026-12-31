import { useCallback, useEffect, useRef, useState } from 'react'
import { client } from './client'
import type { Data, Log } from './model'
import { appendImportedWorkoutLogs } from './dataPortability'
import type { ProgressCache } from './privateCache'
import { combineProgress, recordChanges, type Entry, type Pending } from './progress'

type Snapshot = { data: Data; pending: Pending }
type Status = 'Syncing' | 'Synced' | 'Waiting to sync'

async function exchange(userId: string, pending: Pending, signal: AbortSignal) {
  if (!client) throw Error('Missing Supabase configuration')
  const items = Object.values(pending)
  for (const importOnly of [true, false]) {
    const changes = items.filter((item) => item.importOnly === importOnly)
    for (let i = 0; i < changes.length; i += 200) {
      const rows = changes.slice(i, i + 200).map((item) => ({ ...item.entry, user_id: userId }))
      const { error } = await client
        .from('gymquest_progress')
        .upsert(rows, { onConflict: 'user_id,entry_key', ignoreDuplicates: importOnly })
        .abortSignal(signal)
      if (error) throw error
    }
  }

  const records: (Entry & { created_at: string })[] = []
  let cursor = ''
  for (;;) {
    const { data, error } = await client
      .from('gymquest_progress')
      .select('entry_key,payload,created_at')
      .eq('user_id', userId)
      .gt('entry_key', cursor)
      .order('entry_key')
      .limit(500)
      .abortSignal(signal)
    if (error) throw error
    if (!data.length) break
    records.push(...data)
    cursor = data[data.length - 1].entry_key
    if (data.length < 500) break
  }
  return records.sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export function useProgress(cache: ProgressCache, userId?: string) {
  const original = cache.snapshot
  const [snapshot, setSnapshot] = useState<Snapshot>(original)
  const current = useRef<Snapshot>(original)
  const [saveFailed, setSaveFailed] = useState(false)
  const [status, setStatus] = useState<Status>('Syncing')
  const [ready, setReady] = useState(!userId)
  const request = useRef<AbortController | null>(null)

  const save = useCallback(
    (next: Snapshot) => {
      current.current = next
      setSnapshot(next)
      void cache.save(next).then(() => setSaveFailed(false), () => setSaveFailed(true))
    },
    [cache],
  )

  const sync = useCallback(async () => {
    if (!userId || request.current) return
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 12000)
    request.current = controller
    const sent = current.current.pending
    setStatus('Syncing')
    try {
      const remote = await exchange(userId, sent, controller.signal)
      if (controller.signal.aborted) return
      // A workout or checkmark can change while the network request is in flight.
      const latest = current.current
      const pending = { ...latest.pending }
      for (const id of Object.keys(sent)) {
        if (pending[id] === sent[id]) delete pending[id]
      }
      save({ data: combineProgress(latest.data, remote, pending), pending })
      setStatus(Object.keys(pending).length ? 'Syncing' : 'Synced')
    } catch {
      if (request.current === controller) setStatus('Waiting to sync')
    } finally {
      window.clearTimeout(timeout)
      if (request.current === controller) {
        request.current = null
        setReady(true)
      }
    }
  }, [userId, save])

  useEffect(() => {
    if (!userId) {
      save(current.current)
      return
    }
    const refresh = () => {
      if (!document.hidden) void sync()
    }
    void sync()
    const timer = window.setInterval(refresh, 30000)
    window.addEventListener('online', refresh)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('online', refresh)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
      request.current?.abort()
      request.current = null
    }
  }, [sync, save, userId])

  useEffect(() => {
    if (!userId || !ready || !Object.keys(snapshot.pending).length) return
    const timer = window.setTimeout(sync, 250)
    return () => window.clearTimeout(timer)
  }, [snapshot, sync, ready, userId])

  function update(values: Partial<Data>) {
    const { data, pending } = current.current
    const next = { ...data, ...values }
    const changes = userId ? recordChanges(data, next, pending) : {}
    save({ data: next, pending: changes })
    if (userId && Object.keys(changes).length) setStatus('Syncing')
  }

  function importWorkoutLogs(incoming: Log[]) {
    const { data, pending } = current.current
    const result = appendImportedWorkoutLogs(data, pending, incoming, Boolean(userId))
    if (result.count) {
      save({ data: result.data, pending: result.pending })
      if (userId) setStatus('Syncing')
    }
    return result.count
  }

  return { data: snapshot.data, update, importWorkoutLogs, saveFailed, ready, status, sync }
}
