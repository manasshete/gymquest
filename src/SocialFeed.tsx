import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { ChevronLeft, Heart, MessageCircle, RefreshCw, Users } from 'lucide-react'
import { client } from './client'
import './social-feed.css'

type Post = {
  id: string
  athlete_id: string
  handle: string
  posted: string
  name: string
  sets: number
  own: boolean
  own_key: string | null
  likes: number
  liked: boolean
  comments: number
}
type Comment = { id: string; handle: string; body: string; created: string; own: boolean; can_remove: boolean }
type Engagement = Pick<Post, 'likes' | 'liked' | 'comments'>
type Profile = { id: string; handle: string; own: boolean; following: boolean }
type FeedPage = { posts: Post[]; profile: Profile | null; can_engage: boolean }
type CommentsPage = { comments: Comment[]; can_engage: boolean }
type Connection = { id: string; handle: string; following: boolean }
type ConnectionsPage = { people: Connection[]; followers: number; following: number }
const pageSize = 20

async function socialRequest<T>(procedure: 'gymquest_social_feed' | 'gymquest_athlete_connections',
  args: Record<string, unknown>): Promise<T> {
  if (!client) throw Error('Sign in to use your workout feed.')
  const { data, error } = await client.rpc(procedure, args).abortSignal(AbortSignal.timeout(10000))
  if (error) {
    throw Error(error.code === 'P0001' ? error.message : 'Could not connect. Try again.')
  }
  return data as T
}
const feedRequest = <T,>(args: Record<string, unknown>) => socialRequest<T>('gymquest_social_feed', args)
const connectionsRequest = (args: Record<string, unknown>) =>
  socialRequest<ConnectionsPage>('gymquest_athlete_connections', args)
const errorText = (failure: unknown) => failure instanceof Error ? failure.message : 'Could not complete this action.'
const dateText = (stamp: string) => new Date(stamp).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

function PostCard({ post, canEngage, onChange, onProfile, onRemove }: {
  post: Post
  canEngage: boolean
  onChange: (id: string, stats: Engagement) => void
  onProfile: (id: string) => void
  onRemove: (key: string) => Promise<boolean>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [comments, setComments] = useState<Comment[]>([])
  const [more, setMore] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [draft, setDraft] = useState('')
  // A retried submission keeps the same identifier until it succeeds or the
  // author changes the draft, preventing duplicates after a network timeout.
  const nonce = useRef<string | undefined>(undefined)
  const pending = useRef(false)

  async function readComments(older = false) {
    const last = older ? comments[comments.length - 1] : undefined
    const result = await feedRequest<CommentsPage>({ op: 'comments', wanted_post: post.id, page_size: pageSize,
      ...(last ? { before_at: last.created, before_id: last.id } : {}) })
    setComments(old => older ? [...old, ...result.comments.filter(c => !old.some(item => item.id === c.id))] : result.comments)
    setMore(result.comments.length === pageSize)
    setLoaded(true)
  }
  async function run(action: () => Promise<void>) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try { await action() }
    catch (e) { setError(errorText(e)) }
    finally { pending.current = false; setBusy(false) }
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!draft.trim() || !canEngage) return
    await run(async () => {
      nonce.current ??= crypto.randomUUID()
      const stats = await feedRequest<Engagement>({ op: 'comment', wanted_post: post.id,
        wanted_comment: nonce.current, comment_body: draft.trim() })
      onChange(post.id, stats)
      setDraft('')
      nonce.current = undefined
      await readComments()
    })
  }

  return <article className="feedPost">
    <header className="feedPostHeader">
      <button type="button" className="feedHandle" onClick={() => onProfile(post.athlete_id)}>@{post.handle}</button>
      <time dateTime={post.posted}>{dateText(post.posted)}</time>
    </header>
    <h4>{post.name}</h4>
    <p className="feedMuted">{post.sets} completed {post.sets === 1 ? 'set' : 'sets'}</p>
    <div className="feedActions">
      <button className="secondary" type="button" aria-pressed={post.liked}
        aria-label={(post.liked ? 'Unlike' : 'Like') + ' workout by ' + post.handle + ', ' + post.likes + ' likes'}
        disabled={busy || (!canEngage && !post.liked)}
        onClick={() => void run(async () => {
          const stats = await feedRequest<Engagement>({ op: post.liked ? 'unlike' : 'like', wanted_post: post.id })
          onChange(post.id, stats)
        })}>
        <Heart fill={post.liked ? 'currentColor' : 'none'} /> {post.likes}
      </button>
      <button className="secondary" type="button" aria-expanded={open} disabled={busy} onClick={() => {
        if (open) { setOpen(false); return }
        setOpen(true)
        void run(() => readComments())
      }}><MessageCircle /> {post.comments} {post.comments === 1 ? 'comment' : 'comments'}</button>
      {post.own && post.own_key && <button className="textBtn" type="button" disabled={busy}
        onClick={() => {
          if (window.confirm('Remove this shared workout and all its likes and comments? Your private workout history stays.'))
            void run(async () => { await onRemove(post.own_key!) })
        }}>Unshare</button>}
    </div>
    {open && <section className="feedThread" aria-label={'Comments on ' + post.name}>
      {canEngage ? <form onSubmit={submit} className="feedCommentForm">
        <label>Write a comment
          <textarea rows={2} maxLength={500} value={draft} onChange={e => {
            setDraft(e.target.value); nonce.current = undefined
          }} disabled={busy} placeholder="Encourage your fellow athlete" required />
        </label>
        <button type="submit" className="primary" disabled={busy || !draft.trim()}>Post comment</button>
      </form> : <p className="feedMuted">Enable athlete discovery to react or comment using your handle.</p>}
      {busy && !loaded && <p role="status">Loading comments…</p>}
      {loaded && !comments.length && <p className="feedMuted">No comments yet.</p>}
      <ul className="feedCommentList">
        {comments.map(comment => <li key={comment.id}>
          <div className="feedPostHeader"><strong>@{comment.handle}</strong><time dateTime={comment.created}>{dateText(comment.created)}</time></div>
          <p>{comment.body}</p>
          {comment.can_remove && <button type="button" className="textBtn" disabled={busy} onClick={() => {
            if (window.confirm('Remove this comment?')) void run(async () => {
              const stats = await feedRequest<Engagement>({ op: 'remove_comment', wanted_post: post.id, wanted_comment: comment.id })
              onChange(post.id, stats)
              await readComments()
            })
          }}>Remove comment</button>}
        </li>)}
      </ul>
      <div className="feedActions">
        {more && <button type="button" className="secondary" disabled={busy} onClick={() => void run(() => readComments(true))}>Older comments</button>}
        <button type="button" className="textBtn" disabled={busy} onClick={() => void run(() => readComments())}>Refresh comments</button>
      </div>
    </section>}
    {error && <p role="alert" className="feedError">{error}</p>}
  </article>
}

export function WorkoutFeed({ profileId, revision, onProfile, onRemove, onFollow, onBack }: {
  profileId?: string
  revision: number
  onProfile: (id: string) => void
  onRemove: (key: string) => Promise<boolean>
  onFollow: (id: string, following: boolean) => Promise<boolean>
  onBack?: () => void
}) {
  const [page, setPage] = useState<FeedPage>()
  const [busy, setBusy] = useState(false)
  const [followingBusy, setFollowingBusy] = useState(false)
  const followPending = useRef(false)
  const [more, setMore] = useState(false)
  const [error, setError] = useState('')
  const serial = useRef(0)
  const load = useCallback(async (older?: Post) => {
    const ticket = ++serial.current
    setBusy(true)
    setError('')
    if (!older) setPage(undefined)
    try {
      const result = await feedRequest<FeedPage>({
        op: 'list', profile_id: profileId ?? null, page_size: pageSize,
        ...(older ? { before_at: older.posted, before_id: older.id } : {}),
      })
      if (ticket !== serial.current) return
      setPage(last => older && last ? { ...result, posts: [...last.posts,
        ...result.posts.filter(p => !last.posts.some(old => old.id === p.id))] } : result)
      setMore(result.posts.length === pageSize)
    } catch (failure) {
      if (ticket === serial.current) { setError(errorText(failure)); if (older) setPage(undefined) }
    } finally { if (ticket === serial.current) setBusy(false) }
  }, [profileId])
  const change = (id: string, stats: Engagement) => setPage(prev => prev && ({
    ...prev, posts: prev.posts.map(post => post.id === id ? { ...post, ...stats } : post),
  }))
  useEffect(() => {
    void load()
    // In particular, revoke stale follower-only content when returning to the
    // tab after the author's visibility or relationship changed.
    const refresh = () => { if (!document.hidden) void load() }
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      serial.current++
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [load, revision])
  const profile = page?.profile
  async function follow(profile: Profile) {
    if (followPending.current) return
    followPending.current = true
    setFollowingBusy(true)
    try { await onFollow(profile.id, profile.following) }
    finally { followPending.current = false; setFollowingBusy(false) }
  }
  async function remove(key: string) {
    const ok = await onRemove(key)
    if (ok) await load()
    return ok
  }

  return <section className="workoutFeed" aria-label={profileId ? 'Athlete profile' : 'Workout feed'}>
    <div className="sectionHead">
      {profileId ? <button type="button" className="textBtn" onClick={onBack}><ChevronLeft /> Athletes</button>
        : <h3>Workout feed</h3>}
      <button type="button" className="textBtn" disabled={busy} onClick={() => void load()}><RefreshCw /> Refresh</button>
    </div>
    {profile && <div className="feedProfile">
      <h3>@{profile.handle}</h3>
      {profile.own ? <p>Your athlete profile</p> :
        <button className="secondary" type="button" disabled={busy || followingBusy}
          onClick={() => void follow(profile)}>{profile.following ? 'Unfollow athlete' : 'Follow athlete'}</button>}
    </div>}
    {busy && !page && <p role="status">Loading workouts…</p>}
    {error && <p role="alert">{error}</p>}
    {page && <>
      {!page.posts.length && <p className="feedMuted">{profile
        ? profile.following || profile.own ? 'No shared workouts yet.' : 'Follow this athlete to see workouts they choose to share.'
        : 'Workout summaries you share and summaries from athletes you follow will appear here.'}</p>}
      {!page.can_engage && page.posts.length > 0 && <p className="feedMuted">You can read the feed privately. Enable discovery to interact publicly using your athlete handle.</p>}
      <div className="feedPosts">
        {page.posts.map(post => <PostCard key={post.id} post={post} canEngage={page.can_engage}
          onChange={change} onProfile={onProfile} onRemove={remove} />)}
      </div>
      {more && page.posts.length > 0 && <button type="button" className="secondary" disabled={busy}
        onClick={() => void load(page.posts[page.posts.length - 1])}>Load older workouts</button>}
    </>}
  </section>
}

export function AthleteConnections({ revision, onProfile }: { revision: number; onProfile: (id: string) => void }) {
  const [direction, setDirection] = useState<'followers' | 'following'>('following')
  const [page, setPage] = useState<ConnectionsPage>()
  const [busy, setBusy] = useState(false)
  const [more, setMore] = useState(false)
  const [error, setError] = useState('')
  const serial = useRef(0)
  const load = useCallback(async (older?: Connection, removeId?: string) => {
    const ticket = ++serial.current
    setBusy(true)
    setError('')
    if (!older) setPage(undefined)
    try {
      const next = await connectionsRequest({
        op: removeId ? 'remove_follower' : 'list', direction, after_handle: older?.handle ?? '',
        target: removeId ?? null, page_size: pageSize,
      })
      if (ticket !== serial.current) return
      setPage(old => older && old ? { ...next, people: [...old.people, ...next.people.filter(p => !old.people.some(person => person.id === p.id))] } : next)
      setMore(next.people.length === pageSize)
    } catch (failure) {
      if (ticket === serial.current) setError(errorText(failure))
    } finally { if (ticket === serial.current) setBusy(false) }
  }, [direction])
  useEffect(() => {
    void load()
    return () => { serial.current++ }
  }, [load, revision])
  return <section className="athleteConnections">
    <h3><Users /> Your connections</h3>
    <div className="feedActions">
      <button type="button" className="secondary" aria-pressed={direction === 'following'} onClick={() => setDirection('following')}>
        Following {page?.following ?? ''}
      </button>
      <button type="button" className="secondary" aria-pressed={direction === 'followers'} onClick={() => setDirection('followers')}>
        Followers {page?.followers ?? ''}
      </button>
      <button type="button" className="textBtn" disabled={busy} onClick={() => void load()}>Refresh</button>
    </div>
    {busy && !page && <p role="status">Loading connections…</p>}
    {error && <p role="alert">{error}</p>}
    {page && <>
      {direction === 'followers' && <p className="feedMuted">Only followers who enabled discovery appear by handle; private followers remain anonymous.</p>}
      {page.people.length === 0 && <p className="feedMuted">No discoverable {direction === 'following' ? 'athletes followed' : 'followers'} yet.</p>}
      <ul className="feedConnectionList">
        {page.people.map(person => <li key={person.id}>
          <button className="feedHandle" type="button" onClick={() => onProfile(person.id)}>@{person.handle}</button>
          {direction === 'followers' && <button className="textBtn" type="button" disabled={busy} onClick={() => {
            if (window.confirm('Remove this follower and their interactions with your shared workouts?'))
              void load(undefined, person.id)
          }}>Remove follower</button>}
        </li>)}
      </ul>
      {more && page.people.length > 0 && <button className="secondary" type="button" disabled={busy}
        onClick={() => void load(page.people[page.people.length - 1])}>Load more</button>}
    </>}
  </section>
}
