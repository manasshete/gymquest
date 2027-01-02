import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  House,
  UserRound,
  Users,
  Bell,
  Volume2,
  Target,
  Search,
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
  Eye,
  ArrowRight,
  BookOpen, Folder, Download, Trophy, Scale, Utensils, SlidersHorizontal, Sparkles,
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
  toggle,
  weekOf,
  uid,
} from './model'
import type { Data, Log } from './model'
import { RoutineManager } from './RoutineManager'
import { AnalyticsScreen } from './AnalyticsScreen'
import { DataPortabilityPanel } from './DataPortabilityPanel'
import { Onboarding } from './Onboarding'
import { ActivityInbox } from './ActivityInbox'
import { PreferencesContext, PreferencesPanel, useAppearance } from './PreferencesPanel'
import { normalizePreferences } from './preferences'
import { Dialogs, type Panel } from './Dialogs'
import { Auth } from './Auth'
import type { ProgressCache } from './privateCache'
import { useProgress } from './useProgress'
import { Friends } from './Friends'
import { CallOverlay, useCalls } from './Calls'
import { useSocial } from './useSocial'
import { useNotifications } from './notifications'
import { FocusButton } from './FocusHabit'
import { useChallenges } from './Challenges'
import { AppUpdate, apkUrl } from './AppUpdate'
import { Explore } from './Explore'
import { Calisthenics, practiceRoute } from './SkillTraining'
import { FitnessGoals } from './FitnessGoals'
import { BackLink, PageHeading, MenuGroup, MenuLink, MenuButton } from './FocusNavigation'
import './focus-navigation.css'
import './polish.css'

const pages = {
  Dashboard: House,
  Workouts: Dumbbell,
  Friends: Users,
  Progress: ChartNoAxesColumn,
  Profile: UserRound,
  History,
  Notifications: Bell,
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
  cache,
  userId,
  email,
  signOut,
}: {
  cache: ProgressCache
  userId?: string
  email?: string
  signOut?: () => Promise<void>
}) {
  const { data, update, saveFailed, ready, status, sync, importWorkoutLogs } = useProgress(cache, userId)
  const preferences = normalizePreferences(data.preferences)
  useAppearance(preferences.appearance)
  const [today, setToday] = useState(() => dateKey())
  const [route, setRoute] = useState(location.hash)
  const page = pageFromHash()
  const section = route.split('/')[1] ?? ''
  const [panel, open] = useState<Panel | null>(null)
  const social = useSocial(userId, data, update, ready && page === 'Friends')
  const calls = useCalls(ready ? userId : undefined)
  const challenges = useChallenges(userId, ready &&
    (page === 'Friends' || panel?.kind === 'focus' || panel?.kind === 'challenges'))
  const notifications = useNotifications(userId, data, today, ready)
  const { choose } = social
  useEffect(() => {
    const navigate = () => {
      setRoute(location.hash)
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
  useEffect(()=>{
    if(!ready||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const content=document.querySelector('main.container > .focusPage')
    if(!content||content.querySelector('.conversation')||typeof content.animate!=='function')return
    const animation=content.animate([{opacity:.72,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:180,easing:'cubic-bezier(.22,.7,.2,1)'})
    return ()=>animation.cancel()
  },[route,ready])
  if (!ready)
    return (
      <main className="auth">
        <p role="status">Loading your progress…</p>
      </main>
    )
  const controls = { data, today, open, update }
  return (
    <PreferencesContext.Provider value={preferences}>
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
              .filter(([name]) => name !== 'History' && name !== 'Notifications')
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
            {userId&&<a href="#notifications" aria-label="Activity notifications" className="round"><Bell/></a>}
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
        {page === 'Dashboard' && !section && !data.active && <AppUpdate />}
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
        {page === 'Dashboard' && <Dashboard {...controls} section={section} signedIn={!!userId}/>}
        {page === 'Workouts' && <WorkoutPages {...controls} section={section} route={route}/>}
        {page === 'Friends' && (
          <Friends calls={calls} social={social} challenges={challenges} data={data} update={update} open={open} section={section}/>
        )}
        {page === 'Progress' && (
          <div className="focusPage">{['goals','nutrition','target-plan'].includes(section)
            ? <FitnessGoals {...controls} key={section} section={section}/>
            : <AnalyticsScreen key={section} data={data} today={today} update={update} section={section} openLog={(log) => open({ kind: 'log', log })}/>}</div>
        )}
        {page === 'History' && <HistoryList {...controls} />}
        {page === 'Notifications' && <><h1>Notifications</h1>{userId?<ActivityInbox key={userId} userId={userId}/>:<section className="card"><p>Sign in to see your social activity and challenge invitations.</p><a className="secondary" href="#profile">Profile</a></section>}</>}
        {page === 'Profile' && (
          <Profile {...controls} section={section} importWorkoutLogs={importWorkoutLogs} email={email} status={userId ? status : undefined} notifications={notifications} />
        )}
      </main>
      <CallOverlay calls={calls} userId={userId} />
      {panel && (
        <Dialogs {...controls} social={social} challenges={challenges} email={email} signOut={signOut} panel={panel}
          close={() => {
            if (location.hash === '#focus') history.replaceState(null, '', '#dashboard')
            open(null)
          }} />
      )}
    </PreferencesContext.Provider>
  )
}

function Dashboard(props: Controls & {section:string;signedIn:boolean}) {
  const {data,today,section,signedIn,open}=props
  const {weekly,streak}=stats(data,today)
  if(section==='schedule')return <div className="focusPage"><PageHeading title="Your week" back={{to:'#dashboard',label:'Home'}}/><Schedule {...props}/></div>
  if(section==='habits')return <div className="focusPage"><PageHeading title="Habits" back={{to:'#dashboard',label:'Home'}}/><Habits {...props}/></div>
  if(section==='setup')return <div className="focusPage"><PageHeading title="Getting started" back={{to:'#dashboard',label:'Home'}}/><Onboarding data={data} update={props.update}/>{(data.onboardingSeen||data.logs.length>0||data.active)&&<a className="primary" href="#dashboard">Back to Home</a>}</div>
  return <div className="focusPage focusHome">
    <div className="homeGreeting"><p>{showDate(today,{weekday:'long',month:'long',day:'numeric'})}</p><h1>Welcome, {data.name}!</h1></div>
    <Hero {...props}/>
    <section className="focusWeek" aria-label="This week">
      <div className="sectionHead"><h2>This week</h2><a className="textBtn" href="#dashboard/schedule">Schedule <ChevronRight/></a></div>
      <h2><strong>{weekly} / {data.goal}</strong> training days</h2>
      <progress max={Math.max(1,data.goal)} value={Math.min(weekly,data.goal)} aria-label="Weekly workout progress"/>
      <p>{streak} day{streak===1?'':'s'} streak · <button type="button" className="textBtn" onClick={()=>open({kind:'goal'})}>Edit goal</button></p>
    </section>
    <MenuGroup title="Your day">
      {!data.onboardingSeen&&!data.logs.length&&!data.active&&<MenuLink to="#dashboard/setup" icon={Sparkles} title="Set up your training"/>}
      <MenuLink to="#dashboard/habits" icon={ListChecks} title="Daily habits" detail={(data.checks[today]??[]).filter(id=>data.habits.some(h=>h.id===id)).length+' of '+data.habits.length+' done'}/>
      <MenuLink to="#progress/nutrition" icon={Utensils} title="Nutrition" detail="Food diary and calorie targets"/>
      {signedIn&&<MenuLink to="#friends/feed" icon={Users} title="Friends activity"/>}
    </MenuGroup>
  </div>
}
function Profile(props: Controls & { section:string; email?: string; status?: string; importWorkoutLogs: (logs: Log[])=>number; notifications: ReturnType<typeof useNotifications> }) {
  const {data,open,email,section}=props
  const back={to:'#profile',label:'Profile'}
  if(section==='preferences')return <div className="focusPage"><PageHeading title="Preferences" back={back}/><PreferencesPanel preferences={data.preferences} change={preferences=>props.update({preferences})}/></div>
  if(section==='notifications')return <div className="focusPage"><PageHeading title="Notifications & reminders" back={back}/><section className="card settings">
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
          {!props.notifications?.settings&&!props.notifications?.download&&<p>Notification settings are available in the Android app when supported.</p>}
        </section></div>
  if(section==='data')return <div className="focusPage"><PageHeading title="Workout data" back={back}/><DataPortabilityPanel logs={data.logs} importLogs={props.importWorkoutLogs} signedIn={!!email}/></div>
  if(section==='updates')return <div className="focusPage"><PageHeading title="App updates" back={back}/><section className="card settings"><AppUpdate profile/>{!window.GymQuestUpdates&&(!window.GymQuestNotifications||location.hostname!=='appassets.androidplatform.net')&&<><p>You are using the web version. Android users can install the signed APK.</p><a className="secondary" href={apkUrl}>Download GymQuest APK</a></>}</section></div>
  if(section==='training')return <div className="focusPage"><PageHeading title="Training settings" back={back}/><MenuGroup>
    <MenuButton icon={Target} title="Weekly goal" onClick={()=>open({kind:'goal'})}/>
    <MenuButton icon={CalendarDays} title="Training plan" onClick={()=>open({kind:'schedule'})}/>
    <MenuButton icon={ListChecks} title="Daily habits" onClick={()=>open({kind:'habits'})}/>
    <MenuLink to="#progress/goals" icon={Scale} title="Fitness goals & nutrition"/>
  </MenuGroup></div>
  return <div className="focusPage"><PageHeading title="Profile"/>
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

    <MenuGroup title="Training">
      <MenuLink to="#progress/achievements" icon={Trophy} title="Achievements" detail="Your streak, level and XP"/>
      <MenuLink to="#history" icon={History} title="Workout history"/>
      <MenuLink to="#profile/training" icon={Target} title="Training settings"/>
    </MenuGroup>
    <MenuGroup title="Settings">
      <MenuButton icon={UserRound} title="Personal information" onClick={()=>open({kind:'profile'})}/>
      <MenuLink to="#profile/preferences" icon={SlidersHorizontal} title="Preferences" detail="Theme, units and rest timer"/>
      <MenuLink to="#profile/notifications" icon={Bell} title="Notifications & reminders"/>
      <MenuLink to="#profile/data" icon={Download} title="Import and export workouts"/>
      <MenuLink to="#profile/updates" icon={Settings2} title="App updates"/>
    </MenuGroup>
  </div>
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
function WorkoutPages(props:Controls & {section:string;route:string}) {
  const {data,open,update,section,route}=props
  const back={to:'#workouts',label:'Workouts'}
  if(section==='calisthenics')return <div className="focusPage"><Calisthenics {...props} route={route}/></div>
  if(['explore','program','trainer'].includes(section))return <div className="focusPage"><BackLink {...back}/><Explore data={data} update={update} standalone/></div>
  if(['folders','import','exercises'].includes(section))return <div className="focusPage"><PageHeading title={section==='folders'?'Routine folders':section==='import'?'Import routine':'Exercise library'} back={{to:'#workouts/tools',label:'Workout tools'}}/><RoutineManager data={data} update={update} view={section as 'folders'|'import'|'exercises'} key={section} preview={workout=>open({kind:'preview',workout})}/></div>
  if(section==='tools')return <div className="focusPage"><PageHeading title="Workout tools" back={back}/>
    <MenuGroup>
      <MenuButton icon={CalendarDays} title="Choose workout split" onClick={()=>open({kind:'schedule'})}/>
      <MenuLink icon={BookOpen} to="#workouts/exercises" title="Browse exercises"/>
      <MenuLink icon={Folder} to="#workouts/folders" title="Routine folders"/>
      <MenuLink icon={Download} to="#workouts/import" title="Import routine"/>
      <MenuLink icon={Sparkles} to="#workouts/trainer" title="Personalized trainer"/>
      <MenuLink icon={Target} to="#progress/target-plan" title="Goal-based training plan"/>
    </MenuGroup></div>
  return <div className="focusPage">
    <PageHeading title="Workouts" description="Your routines, ready when you are."/>
    <div className="focusQuick">
      {data.active?<button className="primary" onClick={()=>open({kind:'session'})}><Play/> Resume {data.active.workout.name}</button>:
      <button className="primary" aria-label="Start Empty Workout" onClick={()=>{
        update({active:{workout:{id:uid(),name:'Quick Workout',minutes:30,moves:[]},start:Date.now(),elapsed:0,done:[]}})
        open({kind:'session'})
      }}><Play/> Quick start</button>}
      <button className="secondary" onClick={()=>open({kind:'create'})}><Plus/> New Workout</button>
    </div>
    <div className="workoutShortcuts" aria-label="Workout shortcuts">
      <a href="#workouts/explore" aria-label="Explore Routines"><Search/>Explore</a>
      <a href={practiceRoute} className="practiceEntry" aria-label="Calisthenics"><Target/>Calisthenics</a>
      <a href="#workouts/tools" aria-label="Workout tools"><Settings2/>Tools</a>
    </div>
    <RoutineManager data={data} update={update} view="routines" preview={workout=>open({kind:'preview',workout})}/>
  </div>
}
function HistoryList({ data, open }: Controls) {
  const [limit,setLimit]=useState(20)
  return (
    <div className="focusPage">
      <PageHeading title="Workout history"/>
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
          {data.logs.slice(0,limit).map((log: Log) => (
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
      {data.logs.length>limit&&<button className="secondary" onClick={()=>setLimit(n=>n+20)}>Show more workouts ({data.logs.length-limit} remaining)</button>}
    </div>
  )
}
// Dismiss the one-shot launch animation permanently on the first interaction.
// Toggling display from :focus-visible can otherwise restart the splash on blur.
const dismissLaunch = () => {
  document.getElementById('gq-launch-splash')?.setAttribute('data-dismissed','true')
  document.removeEventListener('pointerdown', dismissLaunch, true)
  document.removeEventListener('focusin', dismissLaunch, true)
}
document.addEventListener('pointerdown', dismissLaunch, {capture:true,once:true})
document.addEventListener('focusin', dismissLaunch, {capture:true,once:true})
createRoot(document.getElementById('root')!).render(
  <Auth
    render={({ user, signOut, cache }) =>
      <App key={user?.id} cache={cache} userId={user?.id} email={user?.email} signOut={signOut} />
    }
  />,
)
