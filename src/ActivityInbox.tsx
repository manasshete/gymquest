import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, Check, Dumbbell, Heart, MessageCircle, RefreshCw, Target, UserPlus } from 'lucide-react'
import { client } from './client'
import './activity-inbox.css'

type EventKind = 'like' | 'comment' | 'follow' | 'workout_challenge' | 'habit_challenge'
type ActivityItem = { id: string; kind: EventKind; occurred: string; actor: string; workout: string | null; mode: 'battle' | 'goal' | null; target: number | null; read: boolean }
type InboxData = { items: ActivityItem[]; unread: number; total: number }

const labels: Record<EventKind, { icon: typeof Heart, verb: string }> = {
  like: { icon: Heart, verb: 'liked your shared workout' },
  comment: { icon: MessageCircle, verb: 'commented on your shared workout' },
  follow: { icon: UserPlus, verb: 'followed you' },
  workout_challenge: { icon: Dumbbell, verb: 'invited you to a workout challenge' },
  habit_challenge: { icon: Target, verb: 'invited you to a habit challenge' },
}

/** Authenticated in-app activity. This reads existing events; it does not send push notifications. */
export function ActivityInbox({ userId }: { userId: string }) {
  const [inbox, setInbox] = useState<InboxData>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [size, setSize] = useState(30)
  const generation = useRef(0)
  const pending = useRef(false)
  const pageSize = useRef(size)
  pageSize.current = size

  const load = useCallback(async (op: 'list' | 'read' | 'read_all' = 'list', id?: string, requestedSize?: number) => {
    if (!client || pending.current) return
    pending.current = true
    const ticket = ++generation.current
    setBusy(true)
    setError('')
    try {
      const { data, error } = await client.rpc('gymquest_activity_inbox', {
        op, wanted_event: id ?? null, page_size: requestedSize ?? pageSize.current,
      }).abortSignal(AbortSignal.timeout(10000))
      if (error) throw Error(error.code === 'P0001' ? error.message : 'Could not refresh activity. Try again.')
      if (ticket === generation.current) setInbox(data as InboxData)
    } catch (failure) {
      if (ticket === generation.current) {
        setError(failure instanceof Error ? failure.message : 'Could not refresh activity. Try again.')
        // A failed refresh cannot prove that an old event is still visible.
        setInbox(undefined)
      }
    } finally {
      if (ticket === generation.current) { pending.current = false; setBusy(false) }
    }
  }, [])
  useEffect(() => {
    setInbox(undefined)
    setSize(30)
    void load('list', undefined, 30)
    const visible = () => { if (!document.hidden) void load() }
    const timer = window.setInterval(visible, 30000)
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('online', visible)
    return () => {
      generation.current++
      pending.current = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('online', visible)
    }
  }, [load, userId])

  return <section className="card activityInbox" aria-label="Activity inbox">
    <div className="sectionHead">
      <h2><Bell /> Activity {inbox && <span className="inboxCount" aria-label={inbox.unread + ' unread'}>{inbox.unread}</span>}</h2>
      <button className="textBtn" type="button" disabled={busy} onClick={() => void load()}><RefreshCw /> Refresh</button>
    </div>
    <p className="inboxMuted">Recent likes, comments, discoverable athletes who follow you, and pending friend challenges. Up to 100 still-visible events from the last 30 days; private followers stay anonymous.</p>
    {error && <p role="alert">{error}</p>}
    {busy && !inbox && <p role="status">Loading activity…</p>}
    {inbox && <>
      {inbox.unread > 0 && <button className="secondary" type="button" disabled={busy} onClick={() => void load('read_all')}><Check /> Mark all as read</button>}
      {inbox.items.length === 0 && <p className="inboxMuted">No recent activity yet.</p>}
      <ul className="inboxItems">
        {inbox.items.map(item => {
          const { icon: Icon, verb } = labels[item.kind]
          const challenge = item.kind === 'workout_challenge' || item.kind === 'habit_challenge'
          return <li key={item.id} className={'inboxEvent' + (item.read ? '' : ' inboxUnread')}>
            <Icon aria-hidden="true" />
            <div className="inboxEventBody">
              <p><strong>{item.actor}</strong> {verb}{item.workout && <>: <strong>{item.workout}</strong></>}.
                {item.kind === 'workout_challenge' && item.mode === 'goal' && item.target !== null && <> Shared goal: {item.target} workouts.</>}</p>
              <time dateTime={item.occurred}>{new Date(item.occurred).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</time>
              <div className="inboxActions">
                <a className="textBtn" href={challenge?"#friends/challenges":"#friends/feed"}>{challenge ? 'View invitations in Friends' : 'Open Friends activity'}</a>
                {!item.read && <button className="textBtn" type="button" disabled={busy}
                  onClick={() => void load('read', item.id)}>Mark as read</button>}
                {item.read && <small>Read</small>}
              </div>
            </div>
            {!item.read && <span className="inboxDot" aria-label="Unread" />}
          </li>
        })}
      </ul>
      {inbox.items.length < inbox.total && <button className="secondary" type="button" disabled={busy}
        onClick={() => { const next = Math.min(size + 30, 100); setSize(next); void load('list', undefined, next) }}>Show older activity</button>}
    </>}
  </section>
}
