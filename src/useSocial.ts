import { useCallback, useEffect, useRef, useState } from 'react'
import { client } from './client'
import type { Data, Workout } from './model'

type Member = { id: string; name: string; accepted: boolean }
type Participant = { id: string; completed: number; status: 'training' | 'finished'; done: string[] | null }
export type Room = {
  id: string
  title: string | null
  owner: string
  accepted: boolean
  members: Member[]
  session: { id: string; host: string; workout: Workout; sets: number; people: Participant[] } | null
}
type Directory = { code: string; rooms: Room[] }
export type Message = { id: number; sender: string; sent: string; body: string }

export async function readMessages(room: string, before?: number) {
  const { data, error } = await client!.rpc('gymquest_social', { op: 'read', args: { room, before } })
    .abortSignal(AbortSignal.timeout(12000))
  if (error) throw error
  return data as Message[]
}

export function useSocial(
  userId: string | undefined,
  data: Data,
  update: (change: Partial<Data>) => void,
  visible: boolean,
) {
  const [directory, setDirectory] = useState<Directory>()
  const [error, setError] = useState('')
  const [offline, setOffline] = useState(false)
  const [busy, setBusy] = useState(false)
  const [selected, select] = useState<string>()
  const queue = useRef(Promise.resolve())
  const refreshPending = useRef(false)
  const registeredName = useRef<string | undefined>(undefined)
  const updateRef = useRef(update)
  updateRef.current = update

  // Serialize writes and refreshes so a slow poll cannot replace a newer set count.
  const request = useCallback((op: string, args: object = {}) => {
    const task = queue.current.then(async () => {
      const { data, error } = await client!.rpc('gymquest_social', { op, args })
        .abortSignal(AbortSignal.timeout(12000))
      if (error) throw error
      const result = data as Directory | null
      if (result) setDirectory(result)
      setOffline(false)
      return result
    })
    queue.current = task.then(() => {}, () => {})
    return task
  }, [])

  async function act(op: string, args: object) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      return await request(op, args)
    } catch (err) {
      const failure = err as { code?: string; message?: string }
      setError(failure.code === 'P0001' ? failure.message! : 'Could not complete this action. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const shared = data.active?.shared
  const pending = data.sessionUpdate
  const done = data.active?.done
  const enabled = !!userId && (visible || !!shared || !!pending)
  useEffect(() => {
    if (!enabled) return
    const refresh = () => {
      if (document.hidden || refreshPending.current) return
      refreshPending.current = true
      const register = visible && registeredName.current !== data.name
      const task = register ? request('profile', { name: data.name }) : request('list')
      void task.then(() => {
        if (register) registeredName.current = data.name
      }).catch(() => setOffline(true)).finally(() => { refreshPending.current = false })
    }
    refresh()
    const timer = window.setInterval(refresh, 3000)
    window.addEventListener('online', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [enabled, visible, data.name, request])

  useEffect(() => {
    if (!userId || (!pending && !shared)) return
    const change = pending ?? { ...shared!, done: done!, status: 'training' }
    let cancelled = false
    let retry: number
    const publish = () => {
      void request('progress', { ...change, completed: change.done.length }).then(() => {
        if (pending && !cancelled) updateRef.current({ sessionUpdate: undefined })
      }).catch((err) => {
        if (cancelled) return
        if (err.code === 'P0001') {
          if (pending) updateRef.current({ sessionUpdate: undefined })
          else void request('list').catch(() => setOffline(true))
          return
        }
        setOffline(true)
        retry = window.setTimeout(publish, 5000)
      })
    }
    publish()
    return () => {
      cancelled = true
      window.clearTimeout(retry)
    }
  }, [userId, shared, pending, done, request])

  const choose = useCallback((id?: string) => {
    setError('')
    select(id)
  }, [])
  return { userId, directory, busy, error, offline, act, selected, choose }
}

export type Social = ReturnType<typeof useSocial>
