import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  House,
  UserRound,
  Users,
  Bell,
  Volume2,
  Flame,
  Target,
  Star,
  Search,
  X,
  Dumbbell,
  ChartNoAxesColumn,
  History,
  Play,
  ArrowLeftRight,
  Clock3,
  Check,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Settings2,
  ListChecks,
  Moon,
  CircleCheck,
  Timer,
  Trophy,
  Eye,
  CalendarCheck,
  ArrowRight,
} from 'lucide-react'
import '@fontsource-variable/dm-sans'
import './style.css'
import { Avatar, HabitIcon } from './Icons'
import {
  dateKey,
  dayNames,
  dateOf,
  duration,
  planned,
  shift,
  showDate,
  stats,
  storeKey,
  toggle,
  weekOf,
  totalSets,
} from './model'
import type { Data, Log, Workout } from './model'
import { Dialogs, type Panel } from './Dialogs'
import { Auth } from './Auth'
import { useProgress } from './useProgress'
import { Friends } from './Friends'
import { useSocial } from './useSocial'
import { useNotifications } from './notifications'
import { FocusButton } from './FocusHabit'
import { useChallenges } from './Challenges'
import { AppUpdate } from './AppUpdate'

const pages = {
  Dashboard: House,
  Workouts: Dumbbell,
  Friends: Users,
  Progress: ChartNoAxesColumn,
  Profile: UserRound,
  History,
}
type Page = keyof typeof pages
const pageFromHash = () =>
  (Object.keys(pages) as Page[]).find((name) => '#' + name.toLowerCase() === location.hash.split('/')[0]) ??
  'Dashboard'
const notificationRoom = () => location.hash.match(/^#friends\/([0-9a-f-]{36})$/)?.[1]
type Controls = {
  data: Data
  today: string
  open: (panel: Panel) => void
  update: (change: Partial<Data>) => void
}
function App({
  storageKey,
  userId,
  email,
  signOut,
}: {
  storageKey: string
  userId?: string
  email?: string
  signOut?: () => Promise<void>
}) {
  const { data, update, previous, finishImport, saveFailed, ready, status, sync } = useProgress(
    storageKey,
    userId,
    email,
  )
  const [today, setToday] = useState(() => dateKey())
  const [page, setPage] = useState(pageFromHash)
  const [panel, open] = useState<Panel | null>(null)
  const social = useSocial(userId, data, update, ready && !previous && page === 'Friends')
  const challenges = useChallenges(userId, ready && !previous &&
    (page === 'Friends' || panel?.kind === 'focus' || panel?.kind === 'challenges'))
  const notifications = useNotifications(userId, data, today, ready && !previous)
  const { choose } = social
  useEffect(() => {
    const navigate = () => {
      setPage(pageFromHash())
      if (pageFromHash() === 'Friends') choose(notificationRoom())
      open(location.hash === '#focus' ? { kind: 'focus' } : null)
      window.scrollTo(0, 0)
    }
    if (notificationRoom()) choose(notificationRoom())
    if (location.hash === '#focus') open({ kind: 'focus' })
    const refreshDate = () => setToday(dateKey())
    const clock = setInterval(refreshDate, 15000)
    window.addEventListener('focus', refreshDate)
    window.addEventListener('hashchange', navigate)
    return () => {
      clearInterval(clock)
      window.removeEventListener('focus', refreshDate)
      window.removeEventListener('hashchange', navigate)
    }
  }, [choose])
  if (previous) {
    return (
      <main className="auth">
        <section className="card">
          <h2>Import existing progress?</h2>
          <p className="accountEmail">
            Copy your saved workouts, habits and plan on this device to {email}.
          </p>
          <button className="primary" onClick={() => finishImport(true)}>
            Import progress
          </button>
          <button className="textBtn" onClick={() => finishImport(false)}>
            Skip import
          </button>
        </section>
      </main>
    )
  }
  if (!ready)
    return (
      <main className="auth">
        <p role="status">Loading your progress…</p>
      </main>
    )
  const controls = { data, today, open, update }
  return (
    <>
      <header>
        <div className="container topbar">
          <a href="#dashboard" className="brand">
            <span className="mark" aria-hidden="true" />
            <span>
              Gym<b>Quest</b>
            </span>
          </a>
          <nav>
            {Object.entries(pages)
              .filter(([name]) => name !== 'History')
              .map(([name, Icon]) => (
                <a
                  key={name}
                  href={'#' + name.toLowerCase()}
                  aria-label={name === 'Dashboard' ? 'Home' : name}
                  aria-current={page === name ? 'page' : undefined}
                >
                  <Icon />
                  <span>{name === 'Dashboard' ? 'Home' : name}</span>
                </a>
              ))}
          </nav>
          <div className="headerActions">
            <a href="#history" aria-label="Workout history" className="round">
              <History />
            </a>
            <a className="profile" href="#profile" aria-label="My profile">
              <Avatar index={data.avatar} name={data.name} photo={data.photo} />
            </a>
          </div>
        </div>
      </header>
      <main className="container">
        {page === 'Dashboard' && !data.active && <AppUpdate />}
        {saveFailed && (
          <p className="note" role="alert">
            Local storage is unavailable. Keep the app open until syncing finishes.
          </p>
        )}
        {userId && status === 'Waiting to sync' && (
          <button className="secondary" role="status" onClick={sync}>
            Waiting to sync · Retry
          </button>
        )}
        {page === 'Dashboard' && (
          <>
            <div className="overview">
              <div className="greeting">
                <h1>
                  Welcome, <b>{data.name}!</b>
                </h1>
                <p>
                  {showDate(today, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                </p>
                <WorkoutSearch {...controls} />
              </div>
              <section className="snapshot">
                <div className="sectionHead">
                  <h2>Today’s stats</h2>
                  <a href="#progress">
                    View progress <ChevronRight />
                  </a>
                </div>
                <Stats {...controls} />
              </section>
              <Hero {...controls} />
            </div>
            <div className="panels">
              <Schedule {...controls} />
              <Habits {...controls} />
            </div>
          </>
        )}
        {page === 'Workouts' && <Library {...controls} />}
        {page === 'Friends' && (
          <Friends social={social} challenges={challenges} data={data} update={update} open={open} />
        )}
        {page === 'Progress' && <Progress {...controls} />}
        {page === 'History' && <HistoryList {...controls} />}
        {page === 'Profile' && (
          <Profile {...controls} email={email} status={userId ? status : undefined} notifications={notifications} />
        )}
      </main>
      {panel && (
        <Dialogs {...controls} social={social} challenges={challenges} email={email} signOut={signOut} panel={panel}
          close={() => {
            if (location.hash === '#focus') history.replaceState(null, '', '#dashboard')
            open(null)
          }} />
      )}
    </>
  )
}

function WorkoutSearch({ data, open }: Controls) {
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState(false)
  const search = query.trim().toLowerCase()
  const matches = data.workouts.filter((w) =>
    [w.name, ...w.moves.map((m) => m.name)].some((name) => name.toLowerCase().includes(search)),
  )
  return (
    <div
      className="search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setExpanded(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setExpanded(false)
      }}
    >
      <Search />
      <input
        type="search"
        aria-label="Search workouts"
        placeholder="Search workouts or exercises"
        value={query}
        onFocus={() => setExpanded(true)}
        onChange={(e) => {
          setQuery(e.target.value)
          setExpanded(true)
        }}
      />
      {query && (
        <button
          aria-label="Clear search"
          onClick={() => {
            setQuery('')
            setExpanded(false)
          }}
        >
          <X />
        </button>
      )}
      {expanded && (
        <div className="results card">
          {matches.length === 0 && <p>No matching workouts</p>}
          {matches.map((workout) => (
            <button
              key={workout.id}
              className="row option"
              onClick={() => {
                setExpanded(false)
                open({ kind: 'preview', workout })
              }}
            >
              <Dumbbell />
              <div>{workout.name}</div>
              <ChevronRight />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
function Profile(props: Controls & { email?: string; status?: string; notifications: ReturnType<typeof useNotifications> }) {
  const { data, open, email } = props
  return (
    <>
      <h1>Profile</h1>
      <section className="card profileCard">
        <button type="button" aria-label="Change profile picture" onClick={() => open({ kind: 'profile' })}>
          <Avatar index={data.avatar} name={data.name} photo={data.photo} />
        </button>
        <div>
          <h2>{data.name}</h2>
          {email && <p className="accountEmail">{email}</p>}
          {props.status && <p role="status">{props.status}</p>}
        </div>
        <button className="round" aria-label="Edit profile" onClick={() => open({ kind: 'profile' })}>
          <Pencil />
        </button>
      </section>
      <Stats {...props} />
      <h2>Account & preferences</h2>
      <section className="card settings">
          <AppUpdate profile />
          {props.notifications?.settings && (
            <button className="row" onClick={props.notifications.settings}>
              <Bell />
              Notifications · {props.notifications.status}
              <ChevronRight />
            </button>
          )}
          {props.notifications?.testSound && (
            <button className="row" onClick={props.notifications.testSound}>
              <Volume2 />
              Test notification sound
            </button>
          )}
          {props.notifications?.reminders && (
            <div className="notificationSetup">
              <h3>Daily reminders</h3>
              <p>Every 4 hours from 8 AM to 8 PM, until you finish your workout or check in.</p>
              <label className="row">
                <Dumbbell /> Planned workouts
                <input type="checkbox" checked={props.notifications.reminders.gym}
                  onChange={(event) => props.notifications?.setReminder?.('gym', event.target.checked)} />
              </label>
              <label className="row">
                <Target /> Break a habit
                <input type="checkbox" checked={props.notifications.reminders.habit}
                  onChange={(event) => props.notifications?.setReminder?.('habit', event.target.checked)} />
              </label>
            </div>
          )}
          {props.notifications?.download && (
            <div className="notificationSetup">
              <h3>Android notifications</h3>
              <p>Install the latest GymQuest APK over your current version, then allow notifications.</p>
              {props.notifications.olderApp ? (
                <>
                  <button className="secondary" onClick={props.notifications.copy}>
                    {props.notifications.copied ? 'Link copied' : 'Copy download link'}
                  </button>
                  <p>Open the link in Chrome.</p>
                  <input readOnly aria-label="APK download link" value={props.notifications.download}
                    onFocus={(event) => event.currentTarget.select()} />
                </>
              ) : (
                <a className="secondary" href={props.notifications.download}>Download GymQuest APK</a>
              )}
            </div>
          )}
        <button className="row" onClick={() => open({ kind: 'profile' })}>
          <UserRound />
          Personal information
          <ChevronRight />
        </button>
        <button className="row" onClick={() => open({ kind: 'goal' })}>
          <Target />
          Weekly goal
          <ChevronRight />
        </button>
        <button className="row" onClick={() => open({ kind: 'schedule' })}>
          <CalendarDays />
          Training plan
          <ChevronRight />
        </button>
        <button className="row" onClick={() => open({ kind: 'habits' })}>
          <ListChecks />
          Daily habits
          <ChevronRight />
        </button>
        <a className="row" href="#history">
          <History />
          Workout history
          <ChevronRight />
        </a>
      </section>
    </>
  )
}
function Hero({ data, today, open }: Controls) {
  const session = data.active
  const finished = data.logs.find((log) => log.day === today)
  const workout = session?.workout ?? finished?.workout ?? planned(data, today)
  const label = session ? 'Workout in progress' : finished ? 'Workout complete' : 'Today’s workout'
  const choose = () => open({ kind: 'swap', day: today })
  return (
    <section className="feature">
      <div className="sectionHead">
        <h2>{label}</h2>
        <a href="#workouts">
          All workouts <ChevronRight />
        </a>
      </div>
      <div className="hero">
        <div className="heroContent">
          <h1 className={(workout?.name.length ?? 0) > 13 ? 'smallTitle' : ''}>
            {workout?.name ?? 'Rest Day'}
          </h1>
          {workout ? (
            <div className="details">
              <span>
                <Dumbbell />
                {workout.moves.length} exercise{workout.moves.length === 1 ? '' : 's'}
              </span>
              <span>
                <Clock3 />
                {finished && !session ? duration(finished.seconds) : workout.minutes + ' min'}
              </span>
            </div>
          ) : (
            <p>Take a break and recharge.</p>
          )}
          <div className="actions">
            {session ? (
              <button className="primary" onClick={() => open({ kind: 'session' })}>
                <Play fill="currentColor" />
                Resume Workout
              </button>
            ) : finished ? (
              <>
                <button className="primary" onClick={() => open({ kind: 'log', log: finished })}>
                  <Check />
                  View Summary
                </button>
                <a className="secondary" href="#workouts">
                  <Plus />
                  New workout
                </a>
              </>
            ) : workout ? (
              <>
                <button
                  className="primary play"
                  aria-label="Start Workout"
                  onClick={() => open({ kind: 'preview', workout })}
                >
                  <Play fill="currentColor" />
                  <span>Start Workout</span>
                </button>
                <button className="secondary" onClick={choose}>
                  <ArrowLeftRight />
                  Swap
                </button>
              </>
            ) : (
              <button className="primary" onClick={choose}>
                <Plus />
                Choose Workout
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
function Stats({ data, today, open }: Controls) {
  const { weekly, streak, xp, level } = stats(data, today)
  return (
    <section className="stats">
      <div className="card stat">
        <span className="medal flame">
          <Flame fill="currentColor" />
        </span>
        <div>
          <h3>Streak</h3>
          <strong>
            {streak} <span>{streak === 1 ? 'day' : 'days'}</span>
          </strong>
        </div>
      </div>
      <button
        className="card stat"
        onClick={() => open({ kind: 'goal' })}
        aria-label={'Weekly goal, ' + weekly + ' of ' + data.goal + ' days. Edit goal'}
      >
        <span className="medal target">
          <Target />
        </span>
        <div>
          <h3>Weekly goal</h3>
          <strong>
            {weekly}
            <span className="slash"> / </span>
            {data.goal} <span>days</span>
          </strong>
        </div>
      </button>
      <div className="card stat level">
        <span className="medal star">
          <Star fill="currentColor" />
        </span>
        <div>
          <div className="levelText">
            <h3>Level {level}</h3>
            <strong>
              {xp} <span>XP</span>
            </strong>
          </div>
          <div className="meter">
            <div style={{ width: (xp % 500) / 5 + '%' }} />
          </div>
        </div>
      </div>
    </section>
  )
}
function Schedule({ data, today, open }: Controls) {
  const [offset, setOffset] = useState(0)
  const days = weekOf(shift(today, offset * 7))
  const range =
    showDate(days[0]) +
    ' – ' +
    showDate(days[6], days[0].slice(0, 7) === days[6].slice(0, 7) ? { day: 'numeric' } : undefined)
  return (
    <section className="card schedule">
      <div className="sectionHead">
        <h2>
          <CalendarDays />
          Weekly Schedule
        </h2>
        <div className="dateNav">
          <button aria-label="Previous week" onClick={() => setOffset(offset - 1)}>
            <ChevronLeft />
          </button>
          <button title="Go to this week" onClick={() => setOffset(0)}>
            {range}
          </button>
          <button aria-label="Next week" onClick={() => setOffset(offset + 1)}>
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="days">
        {days.map((key, i) => {
          const log = data.logs.find((l) => l.day === key)
          const workout = planned(data, key)
          const desc =
            showDate(key) +
            ' · ' +
            (log?.workout.name ?? workout?.name ?? 'Rest day') +
            (log ? ' completed' : '')
          return (
            <button
              key={key}
              className={
                'day ' + (key === today ? 'today ' : '') + (log ? 'done' : workout ? 'train' : 'rest')
              }
              title={desc}
              aria-label={desc}
              onClick={() => open(log ? { kind: 'log', log } : { kind: 'day', day: key })}
            >
              <span>{dayNames[i].slice(0, 3)}</span>
              <b>{dateOf(key).getDate()}</b>
              {log ? <CircleCheck /> : workout ? <Dumbbell /> : <Moon />}
            </button>
          )
        })}
      </div>
      <div className="scheduleFoot">
        <div className="legend">
          <span>
            <i />
            Workout
          </span>
          <span>
            <i />
            Rest
          </span>
          <span>
            <i />
            Done
          </span>
        </div>
        <button className="textBtn" onClick={() => open({ kind: 'schedule' })}>
          <Pencil />
          Edit plan
        </button>
      </div>
    </section>
  )
}
function Habits({ data, today, open, update }: Controls) {
  const checks = data.checks[today] ?? []
  return (
    <section className="card habits">
      <div className="sectionHead">
        <h2>
          <ListChecks />
          Daily Habits
        </h2>
        <div className="habitTools">
          <span>
            {data.habits.filter((h) => checks.includes(h.id)).length} / {data.habits.length}
          </span>
          <button
            aria-label="Manage habits"
            title="Manage habits"
            onClick={() => open({ kind: 'habits' })}
          >
            <Settings2 size={18} />
          </button>
        </div>
      </div>
      {data.habits.map((h) => (
        <button
          className="habit"
          key={h.id}
          role="checkbox"
          aria-checked={checks.includes(h.id)}
          onClick={() => update({ checks: { ...data.checks, [today]: toggle(checks, h.id) } })}
        >
          <HabitIcon id={h.icon} />
          <span>{h.name}</span>
          <small>+10 XP</small>
          <i>{checks.includes(h.id) && <Check />}</i>
        </button>
      ))}
      {!data.habits.length && (
        <button className="secondary" onClick={() => open({ kind: 'habits' })}>
          <Plus />
          Add a habit
        </button>
      )}
      <FocusButton habits={data.focus ?? []} today={today} onClick={() => open({ kind: 'focus' })} />
    </section>
  )
}
function Library({ data, open }: Controls) {
  return (
    <>
      <div className="pageTitle">
        <h1>Workouts</h1>
        <button className="primary" onClick={() => open({ kind: 'create' })}>
          <Plus />
          New Workout
        </button>
      </div>
      {data.active && (
        <button className="secondary" onClick={() => open({ kind: 'session' })}>
          <Play />
          Resume {data.active.workout.name}
        </button>
      )}
      <button className="secondary" onClick={() => open({ kind: 'schedule' })}>
        <CalendarDays /> Choose workout split
      </button>
      <div className="library">
        {data.workouts.map((w: Workout) => (
          <button
            className="card routine"
            key={w.id}
            onClick={() => open({ kind: 'preview', workout: w })}
          >
            <h2>
              <Dumbbell />
              {w.name}
              <ArrowRight />
            </h2>
            <p>
              {w.moves.length} exercise{w.moves.length === 1 ? '' : 's'} · {totalSets(w)} sets ·{' '}
              {w.minutes} min
            </p>
            <span>{w.moves.map((m) => m.name).join(', ')}</span>
          </button>
        ))}
      </div>
    </>
  )
}
function Progress(props: Controls) {
  const { data, today } = props
  const [metric, setMetric] = useState<'Workouts' | 'Sets' | 'Minutes'>('Workouts')
  const [offset, setOffset] = useState(0)
  const days = weekOf(shift(today, offset * 7))
  const values = days.map((day) => {
    const logs = data.logs.filter((log) => log.day === day)
    if (metric === 'Workouts') return logs.length
    if (metric === 'Sets') return logs.reduce((total, log) => total + log.done.length, 0)
    return Math.round(logs.reduce((total, log) => total + log.seconds, 0) / 60)
  })
  const { xp } = stats(data, today)
  const sets = data.logs.reduce((sum, l) => sum + l.done.length, 0)
  const time = data.logs.reduce((sum, l) => sum + l.seconds, 0)
  return (
    <>
      <h1>Progress</h1>
      <Stats {...props} />
      <div className="panels">
        <section className="card">
          <div className="metrics">
            {(['Workouts', 'Sets', 'Minutes'] as const).map((item) => (
              <button key={item} aria-pressed={item === metric} onClick={() => setMetric(item)}>
                {item}
              </button>
            ))}
          </div>
          <div className="sectionHead">
            <h2>
              <CalendarCheck />
              {values.reduce((a, b) => a + b, 0)} {metric.toLowerCase()}
            </h2>
            <div className="dateNav">
              <button aria-label="Previous week" onClick={() => setOffset(offset - 1)}>
                <ChevronLeft />
              </button>
              <button onClick={() => setOffset(0)}>
                {offset === 0 ? 'This week' : showDate(days[0])}
              </button>
              <button
                disabled={offset === 0}
                aria-label="Next week"
                onClick={() => setOffset(offset + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          </div>
          <div className="chart">
            {days.map((day, index) => {
              const count = values[index]
              return (
                <div key={day} className={day === today ? 'today' : ''}>
                  <b>{count}</b>
                  <i style={{ height: Math.max(5, (count / Math.max(1, ...values)) * 140) }} />
                  <small>{dayNames[index].slice(0, 3)}</small>
                </div>
              )
            })}
          </div>
        </section>
        <section className="card">
          <h2>
            <Trophy />
            All time
          </h2>
          {Object.entries({
            Workouts: data.logs.length,
            'Sets completed': sets,
            'Training time': duration(time),
            'Habits completed': Object.values(data.checks).flat().length,
            'Total XP': xp,
          }).map(([label, value]) => (
            <div className="row" key={label}>
              {label}
              <b>{value}</b>
            </div>
          ))}
        </section>
      </div>
      <p className="note">
        Earn 100 XP for each saved workout and 10 XP per daily habit. Every 500 XP adds a level. Your
        streak counts consecutive training days through today or yesterday.
      </p>
    </>
  )
}
function HistoryList({ data, open }: Controls) {
  return (
    <>
      <h1>History</h1>
      {data.logs.length === 0 ? (
        <div className="card empty">
          <Dumbbell size={36} />
          <h2>No workouts yet</h2>
          <p>Your completed workouts will appear here.</p>
          <a className="primary" href="#workouts">
            Browse Workouts
            <ArrowRight />
          </a>
        </div>
      ) : (
        <div className="card">
          {data.logs.map((log: Log) => (
            <button key={log.id} className="row history" onClick={() => open({ kind: 'log', log })}>
              <div>
                <b>{log.workout.name}</b>
                <small>
                  {showDate(log.day, { dateStyle: 'medium' })} · {log.done.length} sets
                </small>
              </div>
              <span>
                <Timer />
                {duration(log.seconds)}
              </span>
              <Eye />
            </button>
          ))}
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(
  <Auth
    render={({ user, signOut }) => {
      const key = user ? storeKey + ':' + user.id : storeKey
      return <App key={key} storageKey={key} userId={user?.id} email={user?.email} signOut={signOut} />
    }}
  />,
)
