import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  LayoutDashboard,
  Dumbbell,
  ChartNoAxesColumn,
  History,
  ChevronDown,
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
import '@fontsource/jersey-10/latin.css'
import '@fontsource/space-mono/latin-700.css'
import './style.css'
import { Avatar, Pixel } from './Pixel'
import {
  dateKey,
  dayNames,
  dateOf,
  duration,
  initial,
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

const pages = { Dashboard: LayoutDashboard, Workouts: Dumbbell, Progress: ChartNoAxesColumn, History }
type Page = keyof typeof pages
const pageFromHash = () =>
  (Object.keys(pages) as Page[]).find((name) => '#' + name.toLowerCase() === location.hash) ??
  'Dashboard'
type Controls = {
  data: Data
  today: string
  open: (panel: Panel) => void
  update: (change: Partial<Data>) => void
}
function loadData(key: string, email?: string) {
  try {
    const saved = localStorage.getItem(key)
    if (saved) return JSON.parse(saved) as Data
  } catch {
    /* Storage may be disabled. */
  }
  const data = initial(dateKey())
  if (email) data.name = email.split('@')[0].slice(0, 20)
  return data
}
function App({ storageKey, email, signOut }: {
  storageKey: string
  email?: string
  signOut?: () => Promise<void>
}) {
  const [data, setData] = useState(() => loadData(storageKey, email))
  const [previous, setPrevious] = useState<Data | null>(() => {
    if (!email) return null
    try {
      if (!localStorage.getItem(storageKey) && localStorage.getItem(storeKey)) {
        return loadData(storeKey)
      }
    } catch { /* Storage may be disabled. */ }
    return null
  })
  const [saveFailed, setSaveFailed] = useState(false)
  const [today, setToday] = useState(() => dateKey())
  const [page, setPage] = useState(pageFromHash)
  const [panel, open] = useState<Panel | null>(null)
  const update = (values: Partial<Data>) => setData((old) => ({ ...old, ...values }))
  useEffect(() => {
    if (previous) return
    try {
      localStorage.setItem(storageKey, JSON.stringify(data))
      setSaveFailed(false)
    } catch {
      setSaveFailed(true)
    }
  }, [data, storageKey, previous])
  useEffect(() => {
    const navigate = () => {
      setPage(pageFromHash())
      open(null)
      window.scrollTo(0, 0)
    }
    const refreshDate = () => setToday(dateKey())
    const clock = setInterval(refreshDate, 15000)
    window.addEventListener('focus', refreshDate)
    window.addEventListener('hashchange', navigate)
    return () => {
      clearInterval(clock)
      window.removeEventListener('focus', refreshDate)
      window.removeEventListener('hashchange', navigate)
    }
  }, [])
  if (previous) {
    return (
      <main className="auth">
        <section className="card">
          <h2>Import existing progress?</h2>
          <p>Copy your saved workouts, habits and plan on this device to {email}.</p>
          <button className="primary" onClick={() => { setData(previous); setPrevious(null) }}>Import progress</button>
          <button className="textBtn" onClick={() => setPrevious(null)}>Start fresh</button>
        </section>
      </main>
    )
  }
  const controls = { data, today, open, update }
  return (
    <>
      <header>
        <div className="container topbar">
          <a href="#dashboard" className="brand">
            <img src="/barbell.svg" alt="" />
            <span>
              Gym<b>Quest</b>
            </span>
          </a>
          <nav>
            {Object.entries(pages).map(([name, Icon]) => (
              <a
                key={name}
                href={'#' + name.toLowerCase()}
                aria-current={page === name ? 'page' : undefined}
              >
                <Icon />
                {name}
              </a>
            ))}
          </nav>
          <button className="profile" onClick={() => open({ kind: 'profile' })}>
            <Avatar index={data.avatar} />
            <span className="name">{data.name}</span>
            <ChevronDown size={16} />
          </button>
        </div>
      </header>
      <main className="container">
        {saveFailed && (
          <p role="alert">Browser storage is unavailable. Changes will be lost when you leave.</p>
        )}
        {page === 'Dashboard' && (
          <>
            <Hero {...controls} />
            <Stats {...controls} />
            <div className="panels">
              <Schedule {...controls} />
              <Habits {...controls} />
            </div>
          </>
        )}
        {page === 'Workouts' && <Library {...controls} />}
        {page === 'Progress' && <Progress {...controls} />}
        {page === 'History' && <HistoryList {...controls} />}
      </main>
      {panel && <Dialogs {...controls} email={email} signOut={signOut} panel={panel} close={() => open(null)} />}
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
    <section className="hero">
      <div className="heroContent">
        <div className="eyebrow">
          {finished && !session ? <CircleCheck size={17} /> : <Pixel id="bolt" />}
          {label}
        </div>
        <h1 className={(workout?.name.length ?? 0) > 13 ? 'smallTitle' : ''}>
          {workout?.name ?? 'Rest Day'}
        </h1>
        {workout ? (
          <div className="details">
            <span>
              <Dumbbell />
              {workout.moves.length} exercise{workout.moves.length === 1 ? '' : 's'}
            </span>
            <i />
            <span>
              <Clock3 />
              {finished && !session ? duration(finished.seconds) : workout.minutes + ' min'}
            </span>
            <i />
            <span className="gold">+100 XP</span>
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
              <button className="primary" onClick={() => open({ kind: 'preview', workout })}>
                <Play fill="currentColor" />
                Start Workout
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
    </section>
  )
}
function Stats({ data, today, open }: Controls) {
  const { weekly, streak, xp, level } = stats(data, today)
  return (
    <section className="stats">
      <div className="card stat">
        <Pixel id="flame" />
        <div>
          <h3>Current Streak</h3>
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
        <Pixel id="target" />
        <div>
          <h3>Weekly Goal</h3>
          <strong>
            {weekly}
            <span className="slash"> / </span>
            {data.goal} <span>days</span>
          </strong>
        </div>
        <Pencil className="editGoal" size={16} />
      </button>
      <div className="card stat level">
        <Pixel id="star" />
        <div>
          <div className="levelText">
            <strong>Level {level}</strong>
            <small>{xp % 500} / 500 XP</small>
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
          <Pixel id={h.icon} />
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
  const weeks = Array.from({ length: 6 }, (_, i) => weekOf(shift(today, (i - 5) * 7)))
  const { xp } = stats(data, today)
  const sets = data.logs.reduce((sum, l) => sum + l.done.length, 0)
  const time = data.logs.reduce((sum, l) => sum + l.seconds, 0)
  return (
    <>
      <h1>Progress</h1>
      <Stats {...props} />
      <div className="panels">
        <section className="card">
          <h2>
            <CalendarCheck />
            Training days per week
          </h2>
          <div className="chart">
            {weeks.map((days) => {
              const count = days.filter((d) => data.logs.some((l) => l.day === d)).length
              return (
                <div key={days[0]}>
                  <b>{count}</b>
                  <i style={{ height: Math.max(2, count * 16) }} />
                  <small>{showDate(days[0])}</small>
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
          <Pixel id="flame" />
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
  <Auth render={({ user, signOut }) => {
    const key = user ? storeKey + ':' + user.id : storeKey
    return <App key={key} storageKey={key} email={user?.email} signOut={signOut} />
  }} />,
)
