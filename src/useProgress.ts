import { useCallback, useEffect, useRef, useState } from 'react'
import { client } from './client'
import { dateKey, initial, storeKey, type Data } from './model'
import { combineProgress, importProgress, recordChanges, type Entry, type Pending } from './progress'

type Snapshot = { data: Data; pending: Pending }
type Status = 'Syncing' | 'Synced' | 'Waiting to sync'

function restore(key: string, email?: string) {
  let saved: (Data & { pending?: Pending }) | null = null
  let previous: Data | null = null
  try {
    saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (!saved && email) previous = JSON.parse(localStorage.getItem(storeKey) ?? 'null')
  } catch {
    // Storage may be disabled. Signed-in accounts can still load from Supabase.
  }
  const data = saved ?? initial(dateKey())
  if (!saved && email) data.name = email.split('@')[0].slice(0, 20)
  const pending = email ? (saved?.pending ?? importProgress(data)) : {}
  return { data, pending, previous }
}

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

export function useProgress(key: string, userId?: string, email?: string) {
  const [original] = useState(() => restore(key, email))
  const [previous, setPrevious] = useState(original.previous)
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
      try {
        localStorage.setItem(key, JSON.stringify({ ...next.data, pending: next.pending }))
        setSaveFailed(false)
      } catch {
        setSaveFailed(true)
      }
    },
    [key],
  )

  const sync = useCallback(async () => {
    if (!userId || previous || request.current) return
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
  }, [userId, previous, save])

  useEffect(() => {
    if (previous) return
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
  }, [sync, previous, save, userId])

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

  function finishImport(importLocal: boolean) {
    const data = importLocal && previous ? previous : current.current.data
    save({ data, pending: importProgress(data) })
    setPrevious(null)
  }
  return { data: snapshot.data, update, previous, finishImport, saveFailed, ready, status, sync }
}
