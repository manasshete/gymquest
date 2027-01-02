import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Check, ChevronRight, Copy, Dumbbell, MessageCircle, Phone, Video, Plus, Send, UserPlus, Users, Trophy, Activity, Target } from 'lucide-react'
import type { Panel } from './Dialogs'
import { ChallengeButton, type Challenges } from './Challenges'
import { Athletes, HomeActivityFeed } from './Athletes'
import { PageHeading, MenuLink, MenuGroup } from './FocusNavigation'
import { FriendActivityPanel } from './FriendActivity'
import { WorkoutChallenges } from './WorkoutChallenges'
import type { Data, Shared } from './model'
import { Avatar } from './Icons'
import { readMessages, type Message, type Room, type Social } from './useSocial'
import './friends.css'
import type { Calling } from './Calls'

type Props = {
  section?:string
  social: Social
  calls: Calling
  challenges: Challenges
  data: Data
  update: (change: Partial<Data>) => void
  open: (panel: Panel) => void
}

function partner(room: Room, me: string) {
  return room.members.find((person) => person.id !== me)
}

function roomName(room: Room, me: string) {
  return room.title ?? partner(room, me)?.name ?? 'Friend'
}

function ready(room: Room) {
  return room.accepted && (room.title !== null || room.members.length === 2 && room.members.every((m) => m.accepted))
}

export function Friends(props: Props) {
  const { social } = props
  const { userId, directory, selected, choose, busy, error, offline, act } = social
  const [groups, setGroups] = useState(false)
  const [copied, setCopied] = useState(false)
  const [creating, setCreating] = useState(false)
  if (!userId) return <div className="focusPage"><PageHeading title="Friends"/><section className="card"><h2>Sign in to train with friends</h2><p>Connect with friends and track progress together.</p><a className="secondary" href="#profile">Profile</a></section></div>
  const rooms = directory?.rooms ?? []
  const room = rooms.find((r) => r.id === selected && ready(r))
  const friends = rooms.filter((r) => !r.title && ready(r)).map((r) => partner(r, userId)!)
  const requests = rooms.filter((r) => !ready(r))
  const list = rooms.filter((r) => ready(r) && !!r.title === groups)

  function openRoom(id?: string) {
    if (!id) return
    if (location.hash !== '#friends') history.replaceState(null, '', '#friends')
    location.hash = 'friends/' + id
  }

  // Full-screen Conversation must not be nested in the directory layout: the
  // immersive chat CSS hides other main children while a conversation is open.
  if (room) {
    return <Conversation key={room.id} {...props} room={room} friends={friends} back={() => {
      setGroups(!!room.title)
      choose()
      location.hash='#friends'
    }} />
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const code = String(new FormData(form).get('code')).replace(/[\s-]/g, '')
    if (await act('add', { code })) form.reset()
  }
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const result = await act('group', { title: form.get('title'), people: form.getAll('people') })
    if (!result) return
    setCreating(false)
    openRoom(result.rooms.find((r) => !rooms.some((old) => old.id === r.id))?.id)
  }
  const section=props.section??''
  const titles:Record<string,string>={add:'Add friends',leaderboard:'Friends leaderboard',challenges:'Challenges',athletes:'Find athletes',feed:'Activity feed'}
  const focused=Object.hasOwn(titles,section)
  return (
    <div className="focusPage"><div className="social">
      <PageHeading title={focused?titles[section]:'Friends'} back={focused?{to:'#friends',label:'Friends'}:undefined}/>
      {props.data.active&&<button className="secondary" onClick={()=>props.open({kind:'session'})}><Dumbbell/> Resume workout</button>}
      {error && <p className="card" role="alert">{error}</p>}
      {offline && <div className="card">
        <p role="status">Could not refresh friends. Check your connection and try again.</p>
        <button type="button" className="secondary" onClick={social.retry}>Retry</button>
      </div>}
      {!directory ? !offline && <p role="status">Loading friends…</p> : (
        <div className="panels">
          {section==='challenges'&&<div className="socialStack"><ChallengeButton challenges={props.challenges} open={()=>props.open({kind:'challenges'})}/><WorkoutChallenges key={userId} userId={userId}/></div>}
          {section==='leaderboard'&&<FriendActivityPanel social={social}/>}
          {section==='athletes'&&<Athletes showFeed={false}/>}
          {section==='feed'&&<HomeActivityFeed/>}
          {section==='add'&&<div className="socialStack">
            <section className="card">
              <h2><UserPlus /> Add friends</h2>
              <p>Share your code with a friend or enter theirs.</p>
              <div className="friendCode">
                <b>{directory.code}</b>
                <button className="textBtn" onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(directory.code)
                    setCopied(true)
                  } catch {
                    window.getSelection()?.selectAllChildren(document.querySelector('.friendCode b')!)
                  }
                }}>{copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy'}</button>
              </div>
              <form className="socialForm" onSubmit={add}>
                <input aria-label="Friend code" placeholder="Friend code" name="code" required maxLength={16}
                  autoComplete="off" autoCapitalize="characters" />
                <button className="primary" disabled={busy}>Send request</button>
              </form>
            </section>
            {requests.length > 0 && <section className="card">
              <h2>Requests</h2>
              {requests.map((r) => (
                <div className="request" key={r.id}>
                  <b>{roomName(r, userId)}</b>
                  <small>{r.accepted ? 'Request sent' : r.title ? 'Group invitation from ' + r.members.find((m) => m.id === r.owner)?.name : 'Friend request'}</small>
                  <div className="actions">
                    {!r.accepted && <button className="primary" disabled={busy} onClick={async () => {
                      if (await act('accept', { room: r.id })) {
                        setGroups(!!r.title)
                        openRoom(r.id)
                      }
                    }}>Accept</button>}
                    <button className="secondary" disabled={busy} onClick={() => act('leave', { room: r.id })}>
                      {r.accepted ? 'Cancel request' : 'Decline'}
                    </button>
                  </div>
                </div>
              ))}
            </section>}
          </div>}
          {!focused&&<><section className="card">
            <div className="socialTabs">
              <button aria-pressed={!groups} onClick={() => setGroups(false)}>Friends</button>
              <button aria-pressed={groups} onClick={() => setGroups(true)}>Groups</button>
            </div>
            {groups && (creating ? (
              <form onSubmit={create}>
                <label>Group name<input name="title" maxLength={40} required pattern=".*\S.*" /></label>
                {friends.map((friend) => <label className="row" key={friend.id}>
                  {friend.name}<input type="checkbox" name="people" value={friend.id} />
                </label>)}
                <div className="actions">
                  <button type="button" className="secondary" onClick={() => setCreating(false)}>Cancel</button>
                  <button className="primary" disabled={busy}>Create group</button>
                </div>
              </form>
            ) : <button className="secondary" onClick={() => setCreating(true)}><Plus /> New group</button>)}
            {!list.length && !creating && <p>{groups ? 'Create a group and invite friends to train together.' : 'Accepted friends will appear here.'}</p>}
            {list.map((r) => {
              const friend = partner(r, userId)
              const picture = friend && social.photos[friend.id]
              return (
              <button className="row socialRoom" key={r.id} onClick={() => openRoom(r.id)}>
                {r.title ? <span className="socialIcon"><Users /></span> :
                  <Avatar name={roomName(r, userId)} index={picture?.avatar ?? 0} photo={picture?.photo ?? undefined} />}
                <div>
                  <b>{roomName(r, userId)}</b>
                  <small>{r.session ? 'Training now · ' + r.session.workout.name :
                    r.title ? r.members.filter((m) => m.accepted).length + ' members' : 'Chat and train'}</small>
                </div>
                <ChevronRight />
              </button>
              )
            })}
          </section>
          <MenuGroup title="Train together">
            <MenuLink to="#friends/add" icon={UserPlus} title="Add friends" detail={requests.length?requests.length+' pending request'+(requests.length===1?'':'s'):'Share a code or send a request'}/>
            <MenuLink to="#friends/leaderboard" icon={Trophy} title="Friends leaderboard"/>
            <MenuLink to="#friends/challenges" icon={Target} title="Challenges"/>
            <MenuLink to="#friends/feed" icon={Activity} title="Activity feed"/>
            <MenuLink to="#friends/athletes" icon={Users} title="Find athletes"/>
          </MenuGroup></>}
        </div>
      )}
    </div></div>
  )
}

function Conversation({ room, friends, social, calls, data, open, update, back }: Props & {
  room: Room
  friends: Room['members']
  back: () => void
}) {
  const { userId, busy, act } = social
  const screen = useRef<HTMLDivElement>(null)
  const [workout, setWorkout] = useState(data.workouts[0]?.id ?? '')
  const [confirm, setConfirm] = useState('')
  const [details, setDetails] = useState(false)
  useLayoutEffect(() => {
    const viewport = window.visualViewport
    const element = screen.current
    if (!viewport || !element) return
    const fit = () => {
      element.style.height = viewport.height + 'px'
      element.style.top = viewport.offsetTop + 'px'
    }
    fit()
    viewport.addEventListener('resize', fit)
    viewport.addEventListener('scroll', fit)
    return () => {
      viewport.removeEventListener('resize', fit)
      viewport.removeEventListener('scroll', fit)
    }
  }, [])
  const session = room.session
  const host = room.owner === userId
  const training = session?.people.find((p) => p.id === userId)
  const available = friends.filter((f) => !room.members.some((m) => m.id === f.id))
  const selected = data.workouts.find((w) => w.id === workout)
  const leave = room.title ? host ? 'Delete group' : 'Leave group' : 'Remove friend'
  async function join() {
    if (data.active || data.sessionUpdate) return
    const result = training ? social.directory : session
      ? await act('join', { room: room.id, session: session.id })
      : await act('start', { room: room.id, workout: selected })
    const current = result?.rooms.find((r) => r.id === room.id)?.session
    if (!current) return
    const done = current.people.find((p) => p.id === userId)?.done ?? []
    update({ active: {
      workout: current.workout, done, start: Date.now(), elapsed: 0,
      shared: { room: room.id, session: current.id },
    } })
    open({ kind: 'session' })
  }
  return (
    <div ref={screen} className={details ? 'social conversation showDetails' : 'social conversation'}>
      <Chat room={room} social={social} calls={calls} data={data} details={details}
        back={details ? () => setDetails(false) : back}
        toggleDetails={() => setDetails(!details)} />
      <div className="socialStack" id="conversation-details">
        {data.active && <button className="secondary" onClick={() => open({ kind: 'session' })}>
          <Dumbbell /> Resume workout
        </button>}
        <section className="card">
          <h2><Dumbbell /> {session?.workout.name ?? 'Train together'}</h2>
          {session ? <Roster room={room} /> : (
            <label>Choose a workout
              <select value={workout} onChange={(e) => setWorkout(e.target.value)}>
                {data.workouts.map((w) => <option value={w.id} key={w.id}>{w.name}</option>)}
              </select>
            </label>
          )}
          {training?.status === 'finished' ? <p>You finished this workout.</p> :
            data.active ? <p>{data.active.shared?.session === session?.id && session
              ? 'You’re in this session.' : 'Finish or discard your current workout before joining.'}</p> :
            <button className="primary" disabled={busy || !!data.sessionUpdate || (!session && !selected)} onClick={join}>
              {training ? 'Resume together' : session ? 'Join session' : 'Start session'}
            </button>}
          {data.sessionUpdate && <p role="status">Sending your final set count…</p>}
          {session?.host === userId && !confirm && <button className="textBtn" onClick={() => setConfirm('End session')}>End session</button>}
        </section>
        <section className="card">
          <h2><Users /> {roomName(room, userId!)}</h2>
          {!room.title && !calls.available && <p>Calls require a supported browser or updated Android app.</p>}
          {room.title && <>
            {room.members.map((member) => <div className="row" key={member.id}>
              {member.name}<small>{member.id === room.owner ? 'Owner' : member.accepted ? 'Member' : 'Invited'}</small>
            </div>)}
            {host && available.length > 0 && <form className="socialForm" onSubmit={(e) => {
              e.preventDefault()
              void act('invite', { room: room.id, person: new FormData(e.currentTarget).get('person') })
            }}>
              <select name="person" aria-label="Friend to invite">
                {available.map((friend) => <option key={friend.id} value={friend.id}>{friend.name}</option>)}
              </select>
              <button className="secondary" disabled={busy}>Invite</button>
            </form>}
          </>}
          {!confirm && <button className="textBtn" onClick={() => setConfirm(leave)}>{leave}</button>}
        </section>
        {confirm && <section className="card">
          <h2>{confirm}?</h2>
          <p>{confirm === 'End session' ? 'Everyone can still save their workout individually.' :
            confirm === 'Leave group' ? 'You’ll lose access to this group chat.' : 'This permanently deletes the conversation for everyone.'}</p>
          <div className="actions">
            <button className="secondary" onClick={() => setConfirm('')}>Cancel</button>
            <button className="danger" disabled={busy} onClick={async () => {
              const ending = confirm === 'End session'
              if (await act(ending ? 'end' : 'leave', { room: room.id, session: session?.id })) {
                setConfirm('')
                if (!ending) back()
              }
            }}>{confirm}</button>
          </div>
        </section>}
      </div>
    </div>
  )
}

function Roster({ room }: { room: Room }) {
  const session = room.session!
  return <div className="roster">
    {session.people.map((person) => <div key={person.id}>
      <div className="row">
        <b>{room.members.find((m) => m.id === person.id)?.name}</b>
        <small>{person.completed}/{session.sets} sets {person.status === 'finished' && '· Finished'}</small>
      </div>
      <progress value={person.completed} max={session.sets} />
    </div>)}
  </div>
}

export function TrainingTogether({ social, shared, close }: { social: Social; shared: Shared; close: () => void }) {
  const room = social.directory?.rooms.find((r) => r.id === shared.room)
  if (!social.directory || social.offline) return <p role="status">Connecting to your session…</p>
  if (!room || room.session?.id !== shared.session) return <p>Shared session ended. You can finish your workout here.</p>
  return <div className="trainingTogether">
    <div className="sectionHead">
      <h3>Training together</h3>
      <button className="textBtn" onClick={() => {
        social.choose(room.id)
        close()
        location.hash = 'friends/' + room.id
      }}><MessageCircle /> Chat</button>
    </div>
    <Roster room={room} />
  </div>
}

function Chat({ room, social, calls, data, details, toggleDetails, back }: {
  room: Room
  social: Social
  calls: Calling
  data: Data
  details: boolean
  toggleDetails: () => void
  back: () => void
}) {
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, setDraft] = useState('')
  const [older, setOlder] = useState(false)
  const [failed, setFailed] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [sending, setSending] = useState(false)
  const [sendFailed, setSendFailed] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const atBottom = useRef(true)
  const [unread, setUnread] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const title = roomName(room, social.userId!)
  const friend = partner(room, social.userId!)
  const picture = friend && social.photos[friend.id]
  const callsDisabled = !calls.available || calls.working || !!calls.call || social.offline
  const latest = messages.at(-1)?.id
  useEffect(() => {
    let stopped = false
    let timer: number
    async function refresh() {
      if (!document.hidden) {
        try {
          const batch = await readMessages(room.id)
          if (stopped) return
          setMessages((previous) => {
            if (!previous.length || previous.at(-1)!.id < (batch[0]?.id ?? 0)) return batch
            return [...previous.filter((m) => m.id < batch[0]?.id), ...batch]
          })
          if (!messages.length) setOlder(batch.length === 50)
          setLoading(false)
          setFailed(false)
        } catch {
          if (!stopped) setFailed(true)
        }
      }
      if (!stopped) timer = window.setTimeout(refresh, 2000)
    }
    void refresh()
    return () => { stopped = true; window.clearTimeout(timer) }
  }, [room.id, messages.length === 0, refreshKey])
  function scrollToLatest() {
    if (list.current) list.current.scrollTop = list.current.scrollHeight
    atBottom.current = true
    setUnread(false)
  }
  useLayoutEffect(() => {
    if (latest === undefined || !list.current?.clientHeight) return
    if (atBottom.current) scrollToLatest()
    else setUnread(true)
  }, [latest, details])
  useLayoutEffect(() => {
    const feed = list.current
    if (!feed) return
    const observer = new ResizeObserver(() => {
      if (atBottom.current && feed.clientHeight) feed.scrollTop = feed.scrollHeight
    })
    observer.observe(feed)
    return () => observer.disconnect()
  }, [])
  async function loadOlder() {
    if (loadingOlder) return
    setLoadingOlder(true)
    try {
      const batch = await readMessages(room.id, messages[0].id)
      setOlder(batch.length === 50)
      setMessages((current) => [...batch.filter((m) => m.id < current[0].id), ...current])
    } catch {
      setFailed(true)
    } finally {
      setLoadingOlder(false)
    }
  }
  return <section className="chat">
    <div className="chatHeader">
      <button aria-label={details ? 'Back to chat' : 'Back to Friends'} onClick={back}><ArrowLeft /></button>
      {room.title ? <Users /> : <Avatar name={title} index={picture?.avatar ?? 0} photo={picture?.photo ?? undefined} />}
      <h2>{title}</h2>
      {!room.title && <>
        <button aria-label="Voice call" title="Voice call" disabled={callsDisabled}
          onClick={() => void calls.start(room.id, 'voice')}><Phone /></button>
        <button aria-label="Video call" title="Video call" disabled={callsDisabled}
          onClick={() => void calls.start(room.id, 'video')}><Video /></button>
      </>}
      <button aria-label="Workout and chat details" title="Workout and chat details" aria-expanded={details}
        aria-controls="conversation-details" onClick={toggleDetails}><Dumbbell /></button>
    </div>
    <div className="chatBody">
      <div ref={list} className="messages" role="log" aria-label="Conversation" onScroll={(event) => {
        const feed = event.currentTarget
        atBottom.current = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 48
        if (atBottom.current) setUnread(false)
      }}>
        {older && <button className="chatHistory" disabled={loadingOlder} onClick={loadOlder}>
          {loadingOlder ? 'Loading…' : 'Earlier messages'}
        </button>}
        {!messages.length && !failed && <p className="chatEmpty">{loading ? 'Loading messages…' : 'Send the first message.'}</p>}
        {messages.map((message, index) => {
          const previous = messages[index - 1]
          const sent = new Date(message.sent)
          const newDay = !previous || sent.toDateString() !== new Date(previous.sent).toDateString()
          const grouped = !newDay && previous.sender === message.sender && sent.getTime() - Date.parse(previous.sent) < 300000
          const mine = message.sender === social.userId
          const name = mine ? 'You' : room.members.find((m) => m.id === message.sender)?.name ?? 'Former member'
          const avatar = mine ? data : social.photos[message.sender]
          const time = sent.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          return <div key={message.id} className={grouped ? 'chatEntry grouped' : 'chatEntry'}>
            {newDay && <div className="chatDate">{sent.toLocaleDateString([], { dateStyle: 'long' })}</div>}
            {!grouped && <Avatar name={name} index={avatar?.avatar ?? 0} photo={avatar?.photo ?? undefined} />}
            <div className="chatText">
              <div className="chatMeta">
                <b className={mine ? 'chatSelf' : ''}>{name}</b>
                <time dateTime={message.sent}>{time}</time>
              </div>
              <p>{message.body}</p>
            </div>
          </div>
        })}
      </div>
      {unread && <button className="chatLatest" onClick={scrollToLatest}>Jump to latest</button>}
    </div>
    {social.error && <p role="alert">{social.error}</p>}
    {(failed || social.offline) && <p role="status">Reconnecting to chat…</p>}
    {sendFailed && <p role="alert">Message could not be confirmed. Check the conversation before retrying.</p>}
    <form className="chatComposer" onSubmit={async (e) => {
      e.preventDefault()
      if (sending || social.busy || !draft.trim()) return
      setSendFailed(false)
      setSending(true)
      const sent = await social.act('send', { room: room.id, body: draft.trim() })
      setSending(false)
      setRefreshKey((key) => key + 1)
      if (sent) {
        scrollToLatest()
        setDraft((value) => value === draft ? '' : value)
      } else {
        setSendFailed(true)
      }
    }}>
      <textarea aria-label="Message" rows={1} value={draft} onChange={(e) => setDraft(e.target.value)}
        placeholder={'Message ' + title} maxLength={1000} onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            event.currentTarget.form?.requestSubmit()
          }
        }} />
      <button aria-label={sending ? 'Sending message' : 'Send message'} disabled={sending || social.busy || !draft.trim()}>
        <Send />
      </button>
    </form>
  </section>
}
