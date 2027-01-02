import { useEffect, useState } from 'react'
import { ChevronRight, Trophy } from 'lucide-react'
import { client } from './client'
import { showDate } from './model'

type Challenge = {
  room: string
  name: string
  state: 'available' | 'sent' | 'invited' | 'active' | 'finished'
  end: string
  zone: string
  mine: number
  theirs: number
}

export function useChallenges(userId: string | undefined, visible: boolean) {
  const [list, setList] = useState<Challenge[]>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [offline, setOffline] = useState(false)
  useEffect(() => {
    if (!userId || !visible) return
    let stopped = false
    let timer: number
    async function refresh() {
      if (!document.hidden) {
        try {
          const { data, error } = await client!.rpc('gymquest_challenges')
            .abortSignal(AbortSignal.timeout(10000))
          if (stopped) return
          setOffline(!!error)
          if (!error) setList(data)
        } catch {
          if (!stopped) setOffline(true)
        }
      }
      if (!stopped) timer = window.setTimeout(refresh, 5000)
    }
    void refresh()
    return () => {
      stopped = true
      window.clearTimeout(timer)
    }
  }, [userId, visible, busy])

  async function act(op: string, room: string) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const { data, error } = await client!.rpc('gymquest_challenges', {
        op, room_id: room, time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC',
      }).abortSignal(AbortSignal.timeout(10000))
      if (error) {
        setError(error.code === 'P0001' ? error.message : 'Could not update the challenge. Try again.')
        return
      }
      setList(data)
      setOffline(false)
    } catch {
      setError('Could not update the challenge. Try again.')
    } finally {
      setBusy(false)
    }
  }
  return { list, busy, error, offline, act, userId }
}

export type Challenges = ReturnType<typeof useChallenges>

export function ChallengeButton({ challenges, open }: { challenges: Challenges; open: () => void }) {
  if (!challenges.userId) return null
  const invitations = challenges.list?.filter((item) => item.state === 'invited').length ?? 0
  const active = challenges.list?.filter((item) => item.state === 'active') ?? []
  return (
    <button className="focusButton" onClick={open}>
      <Trophy />
      <span>
        <b>Compete with friends</b>
        <small>{invitations ? invitations + (invitations === 1 ? ' invitation' : ' invitations') :
          active.length === 1 ? 'You ' + active[0].mine + ' · ' + active[0].name + ' ' + active[0].theirs :
          active.length ? active.length + ' active challenges' : '7-day habit challenges'}</small>
      </span>
      <ChevronRight />
    </button>
  )
}

export function ChallengePanel({ challenges, checkIn, close }: {
  challenges: Challenges
  checkIn: () => void
  close: () => void
}) {
  const [leaving, setLeaving] = useState<string>()
  const { list, busy, offline, error, act } = challenges
  const priority = { invited: 0, active: 1, sent: 2, finished: 3, available: 4 }
  const ordered = [...(list ?? [])].sort((a, b) => priority[a.state] - priority[b.state])
  return (
    <div className="challengePanel">
      <p>Earn one point per day you avoid your habit for 7 days, starting when the invitation is accepted.
        Your friend sees your score, and your habit stays private.</p>
      {error && <p role="alert">{error}</p>}
      {offline && <p role="status">Reconnecting to challenges…</p>}
      {!list && !offline && <p role="status">Loading friends…</p>}
      {list?.length === 0 && <a className="secondary" href="#friends/add" onClick={close}>Add a friend to compete</a>}
      {ordered.map(({ room, name, state, end, zone, mine, theirs }) => (
        <section key={room} className="challengeCard">
          <h3>{name}</h3>
          {state === 'invited' && <>
            <p>Invited you to a 7-day challenge · {zone}</p>
            <div className="actions">
              <button className="primary" disabled={busy} onClick={() => act('accept', room)}>Accept</button>
              <button className="secondary" disabled={busy} onClick={() => act('cancel', room)}>Decline</button>
            </div>
          </>}
          {state === 'sent' && <div className="row">
            <small>Waiting for acceptance</small>
            <button className="textBtn" disabled={busy} onClick={() => act('cancel', room)}>Cancel invite</button>
          </div>}
          {(state === 'active' || state === 'finished') && <>
            <div className="scores">
              <span>You <b>{mine}/7</b></span>
              <span>{name} <b>{theirs}/7</b></span>
            </div>
            <p>{state === 'finished' ? (mine === theirs ? 'Tied' : mine > theirs ? 'You won' : name + ' won') :
              'Ends ' + showDate(end) + ' · ' + zone}</p>
            {state === 'active' && (leaving === room ? <>
              <p>End this challenge for both of you?</p>
              <div className="actions">
                <button className="secondary" onClick={() => setLeaving(undefined)}>Keep playing</button>
                <button className="danger" disabled={busy} onClick={() => {
                  setLeaving(undefined)
                  void act('leave', room)
                }}>End challenge</button>
              </div>
            </> : <div className="actions">
              <button className="primary" onClick={checkIn}>Check in</button>
              <button className="textBtn" onClick={() => setLeaving(room)}>Leave</button>
            </div>)}
          </>}
          {(state === 'available' || state === 'finished') && (
            <button className="secondary" disabled={busy} onClick={() => act('invite', room)}>
              {state === 'finished' ? 'Rematch' : 'Invite to compete'}
            </button>
          )}
        </section>
      ))}
    </div>
  )
}
