import { useEffect, useState, type FormEvent } from 'react'
import { client } from './client'

type Directory = {
  handle: string | null
  listed: boolean
  athletes: { id: string; handle: string; following: boolean }[]
  feed: { handle: string; posted: string; name: string; sets: number; own_key: string | null }[]
}

async function request(op: string, query = '', target?: string) {
  if (!client) throw Error('Sign in to use athlete discovery.')
  const { data, error } = await client.rpc('gymquest_athletes', { op, query, target })
    .abortSignal(AbortSignal.timeout(10000))
  if (error) throw Error(error.code === 'P0001' ? error.message : 'Could not connect. Try again.')
  return data as Directory
}

export function ShareWorkout({ id }: { id: string }) {
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  async function share(op: 'publish' | 'unpublish') {
    setBusy(true)
    setNotice('')
    try {
      await request(op, 'log:' + id)
      setConfirm(false)
      setNotice(op === 'publish' ? 'Shared with your followers.' : 'Removed from the feed.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not update workout sharing.')
    } finally { setBusy(false) }
  }
  return <section className="workoutSharing">
    {confirm && <p>Followers will see the workout name and completed set count.</p>}
    <div className="actions">
      <button className="secondary" disabled={busy} onClick={() => confirm ? void share('publish') : setConfirm(true)}>
        {confirm ? 'Share Summary' : 'Share with followers'}
      </button>
      <button className="textBtn" disabled={busy} onClick={() => confirm ? setConfirm(false) : void share('unpublish')}>
        {confirm ? 'Cancel' : 'Remove from feed'}
      </button>
    </div>
    {notice && <p role="status">{notice}</p>}
  </section>
}

export function Athletes() {
  const [directory, setDirectory] = useState<Directory>()
  const [search, setSearch] = useState('')
  const [searched, setSearched] = useState('')
  const [handle, setHandle] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let mounted = true
    request('list').then((value) => {
      if (!mounted) return
      setDirectory(value)
      setHandle(value.handle ?? '')
    }).catch(() => { if (mounted) setError('Could not load athletes. Try refreshing.') })
    return () => { mounted = false }
  }, [])

  async function change(op: string, query = '', target?: string) {
    setBusy(true)
    setError('')
    try {
      const result = await request(op, query, target)
      if (op === 'list') setSearched(query)
      setDirectory(op === 'list' ? result : await request('list', searched))
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not complete this action.')
    } finally { setBusy(false) }
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    void change('list', search.trim())
  }
  return <section className="card athleteDirectory">
    <h2>Athletes</h2>
    <details>
      <summary>{directory?.listed ? 'Your discoverable profile' : 'Let athletes find you'}</summary>
      <p>Your handle is visible to signed-in GymQuest users when discovery is enabled.</p>
      <form onSubmit={(event) => { event.preventDefault(); void change('enable', handle) }}>
        <label>Athlete handle<input value={handle} onChange={(event) => setHandle(event.target.value)}
          minLength={3} maxLength={20} required autoCapitalize="none" pattern="[A-Za-z0-9_]{3,20}" /></label>
        <button className="secondary" disabled={busy || !directory}>{directory?.listed ? 'Save handle' : 'Enable discovery'}</button>
      </form>
      {directory?.listed && <button className="textBtn" disabled={busy} onClick={() => {
        if (window.confirm('Hide your profile and remove your followers and shared workouts?')) void change('disable')
      }}>Turn off discovery</button>}
    </details>
    <form className="socialForm" onSubmit={submit}>
      <input type="search" aria-label="Athlete handle search" placeholder="Search athlete handles"
        value={search} onChange={(event) => setSearch(event.target.value)} maxLength={20} />
      <button className="secondary" disabled={busy}>{search.trim() ? 'Search' : 'Refresh'}</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {directory && <>
      <h3>{searched ? 'Search results' : 'Find athletes to follow'}</h3>
      {!directory.athletes.length && <p>No discoverable athletes found.</p>}
      <ul className="athleteList">
        {directory.athletes.map((athlete) => <li key={athlete.id} className="actions">
          <span>@{athlete.handle}</span>
          <button className="secondary" disabled={busy}
            onClick={() => void change(athlete.following ? 'unfollow' : 'follow', '', athlete.id)}>
            {athlete.following ? 'Unfollow' : 'Follow'}
          </button>
        </li>)}
      </ul>
      <h3>Workout feed</h3>
      {!directory.feed.length && <p>Workout summaries you share and posts from athletes you follow will appear here.</p>}
      <ul className="athleteList">
        {directory.feed.map((post, index) => <li key={post.handle + post.posted + index}>
          <b>{post.name}</b><small>@{post.handle} · {post.sets} completed sets · {new Date(post.posted).toLocaleDateString()}</small>
          {post.own_key && <button className="textBtn" disabled={busy}
            onClick={() => void change('unpublish', post.own_key!)}>Remove</button>}
        </li>)}
      </ul>
    </>}
  </section>
}
