import { useState } from 'react'
import { ArrowLeft, ArrowRight, CalendarDays, ChevronRight, Dumbbell, Flag, Hand, Layers, MoveUp, Play, Shield, Target, Trophy } from 'lucide-react'
import type { Panel } from './Dialogs'
import { currentStage, equipment, needsCoach, practiceWorkout, skills, starters, starterWorkout, updateSkill,
  type Equipment, type PracticePlan, type Skill, type SkillPlan, type Stage } from './calisthenics'
import { repLabel, showDate, toggle, type Data } from './model'
import { practiceHistory, type Performance } from './practiceHistory'
import { ExerciseMedia, hasExerciseMedia } from './ExerciseMedia'
import './calisthenics.css'

export const practiceRoute = '#workouts/calisthenics'
const icons = [MoveUp, Dumbbell, Layers, Hand, Flag, Shield]
type Props = {
  data: Data
  today: string
  open: (panel: Panel) => void
  update: (change: Partial<Data>) => void
  route: string
}

function Level({ skill, stage }: { skill: Skill; stage: Stage }) {
  const index = skill.stages.indexOf(stage)
  return <>
    <small>Level {index + 1} of {skill.stages.length}</small>
    <div className="skillTrack" aria-hidden="true">
      {skill.stages.map((item, i) => <span key={item.id} className={i === index ? 'current' : ''} />)}
    </div>
  </>
}

function Dose({ stage }: { stage: Stage }) {
  const { move } = stage
  return <small>{move.sets} × {repLabel(move)} · {move.restSeconds} sec rest</small>
}

export function PracticeGuide({ stage }: { stage: Stage }) {
  return <div className="practiceGuide">
    <b>{stage.move.name}</b>
    <Dose stage={stage} />
    <small>{stage.gear.join(' + ')}</small>
    <p>{stage.cue}</p>
    <p><strong>Easier option</strong> {stage.easier}</p>
    {hasExerciseMedia(stage.move.name)?<ExerciseMedia name={stage.move.name} title={<b>Technique</b>} group="practice-guides" showInstructions={false}/>:<small>Written guidance only. No demonstration available.</small>}
  </div>
}

function Result({ result }: { result: Performance }) {
  return <span>{result.name} · {result.value} {result.unit}</span>
}

function History({ data, today, open, skill }: Props & { skill?: Skill }) {
  const { sessions, best, days } = practiceHistory(data.logs, today, skill)
  return <section className="card skillHistory">
    <h2>Practice history</h2>
    <p>{sessions.length} {sessions.length === 1 ? 'session' : 'sessions'} · {days} {days === 1 ? 'day' : 'days'} in the last 4 weeks</p>
    {!sessions.length && <p>Finish a practice to see it here. Record reps or seconds to track your best sets.</p>}
    {best.length > 0 && <>
      <h3><Trophy /> Personal bests</h3>
      {best.map(result => <div className="skillRow" key={result.name}>
        <Result result={result} /><small>{showDate(result.day)}</small>
      </div>)}
      <p>Best set per exercise. Check the log for assistance and added weight.</p>
    </>}
    {skill && best.length > 0 && <details>
      <summary>Reps and hold trends</summary>
      {best.map(result => {
        const points = sessions.flatMap(session => session.results.filter(item => item.name === result.name)).slice(0, 8)
        return <div className="skillTrend" key={result.name}>
          <h3>{result.name}</h3>
          {points.reverse().map((point, i) => <div key={i} className="skillRow">
            <small>{showDate(point.day)}</small>
            <div className="skillBar" aria-hidden="true"><span style={{ width: point.value / result.value * 100 + '%' }} /></div>
            <b>{point.value} {point.unit}</b>
          </div>)}
        </div>
      })}
    </details>}
    {sessions.length > 0 && <details open>
      <summary>Recent sessions</summary>
      {sessions.slice(0, 8).map(({ log, results }) => <button key={log.id} className="skillRow"
        onClick={() => open({ kind: 'log', log })}>
        <div>
          <b>{log.workout.name}</b>
          <small>{showDate(log.day)} · {log.done.length} sets</small>
          {results.map(result => <small key={result.name}><Result result={result} /></small>)}
        </div>
        <ChevronRight />
      </button>)}
      {sessions.length > 8 && <a className="secondary" href="#history">All workout history</a>}
    </details>}
  </section>
}

function SkillDetail({ skill, plan, ...props }: Props & { skill: Skill; plan: PracticePlan }) {
  const { data, open, today, update } = props
  const saved = plan.skills[skill.id] ?? {}
  const stage = currentStage(skill, saved)
  const index = skill.stages.indexOf(stage)
  const next = skill.stages[index + 1]
  const checks = saved.checks ?? []
  const isGoal = plan.goal === skill.id
  const change = (values: SkillPlan) => update({ practice: updateSkill(plan, skill, values) })
  return <>
    <section className="skillHero">
      <h1>{skill.name}</h1>
      <p>{skill.target}</p>
      <button className="skillGoal" aria-pressed={isGoal}
        onClick={() => update({ practice: { ...plan, goal: isGoal ? undefined : skill.id } })}>
        <Target /> {isGoal ? 'Current goal · Remove' : 'Set as skill goal'}
      </button>
    </section>
    <section className="card skillCurrent">
      <Level skill={skill} stage={stage} />
      <h2>{stage.move.name}</h2>
      <Dose stage={stage} />
      <small>{stage.gear.join(' + ')}</small>
      {needsCoach(skill, stage) && <p className="skillWarning">Practise only with a qualified coach and appropriate spotting.</p>}
      <p>{stage.cue}</p>
      <p><strong>Easier option</strong> {stage.easier}</p>
      <ExerciseMedia name={stage.move.name} title={<b>Technique</b>} group="skill-stage-guides" showInstructions={false}/>
      <button className="primary" onClick={() => open(data.active ? { kind: 'session' } :
        { kind: 'preview', workout: practiceWorkout(skill, stage) })}>
        <Play /> {data.active ? 'Resume ' + data.active.workout.name : 'Open practice'}
      </button>
      <p>{next ? 'Next milestone · ' + next.move.name : 'Repeat this skill when you feel ready.'}</p>
    </section>
    <section className="card">
      <h2>Progression checklist</h2>
      <p>Use these suggested benchmarks to decide when to move on. Repeat any level until the movement feels controlled.</p>
      {skill.readiness.map(item => <label className="skillCheck" key={item.id}>
        <input type="checkbox" checked={checks.includes(item.id)} onChange={() => change({ checks: toggle(checks, item.id) })} />
        {item.text}
      </label>)}
      <details>
        <summary>Choose a level to practise</summary>
        {skill.stages.map((item, i) => <button key={item.id} className="skillRow" aria-pressed={item === stage}
          onClick={() => {
            change({ stage: item.id })
            document.getElementById('practice-top')?.scrollIntoView()
          }}>
          <div>
            <b>{i + 1}. {item.move.name}</b>
            <Dose stage={item} />
            <small>{item.gear.join(' + ')}{needsCoach(skill, item) && ' · Coach required'}</small>
          </div>
          {item === stage ? <small>Current</small> : <ChevronRight />}
        </button>)}
      </details>
      <label className="skillCheck">
        <input type="checkbox" checked={!!saved.unlocked} onChange={event => change({ unlocked: event.target.checked })} />
        I’ve unlocked this skill
      </label>
      <small>Self-reported · You decide when to mark a skill unlocked.</small>
    </section>
    <section className="card skillSchedule">
      <h2><CalendarDays /> Plan practice</h2>
      <label>Practice date
        <input type="date" min={today} value={saved.date ?? ''} onChange={event => change({ date: event.target.value })} />
      </label>
      {saved.date && <button className="secondary" onClick={() => change({ date: undefined })}>Clear date</button>}
      <p>One date per skill. Choose a short practice when fresh or use it in place of a gym session. Your split stays intact.</p>
      <small>Goals, dates and skill choices stay on this device. Signed-in workout logs sync as usual.</small>
    </section>
    <History {...props} skill={skill} />
  </>
}

function Directory({ plan, ...props }: Props & { plan: PracticePlan }) {
  const [filter, setFilter] = useState<Equipment | ''>('')
  const { data, today, open } = props
  const goal = skills.find(skill => skill.id === plan.goal)
  const stage = goal && currentStage(goal, plan.skills[goal.id])
  const matches = (item: Stage) => !filter || item.gear.some(gear => gear === filter)
  const scheduled = skills.filter(skill => plan.skills[skill.id]?.date)
    .sort((a, b) => plan.skills[a.id].date!.localeCompare(plan.skills[b.id].date!))
  return <>
    <section className="skillHero">
      <h1>Calisthenics</h1>
      <p>Practise when fresh. Stop if you feel pain or lose control. Logging a session never unlocks a skill automatically.</p>
      {goal && stage ? <a href={practiceRoute + '/' + goal.id} className="skillContinue">
        <div>
          <small>Continue learning</small>
          <h2>{goal.name}</h2>
          <Level skill={goal} stage={stage} />
          <b>{stage.move.name}</b>
        </div>
        <ArrowRight />
      </a> : <p>Choose a skill path to set your goal.</p>}
    </section>
    {data.active && <button className="primary" onClick={() => open({ kind: 'session' })}>
      <Play /> Resume {data.active.workout.name}
    </button>}
    {scheduled.length > 0 && <section className="card">
      <h2>Planned practice</h2>
      {scheduled.map(skill => {
        const date = plan.skills[skill.id].date!
        return <a key={skill.id} className="skillRow" href={practiceRoute + '/' + skill.id}>
          <b>{skill.name}</b>
          <small>{date === today ? 'Today' : showDate(date, { dateStyle: 'medium' })}{date < today && ' · Past'}</small>
        </a>
      })}
    </section>}
    <section>
      <div className="skillFilter">
        <h2>Skill paths</h2>
        <select aria-label="Filter by equipment" value={filter} onChange={event => setFilter(event.target.value as Equipment | '')}>
          <option value="">All equipment</option>
          {equipment.map(item => <option key={item}>{item}</option>)}
        </select>
      </div>
      {filter && <p>Paths with a matching exercise. Some levels need additional equipment.</p>}
      <div className="skillGrid">
        {skills.map((skill, index) => {
          const current = currentStage(skill, plan.skills[skill.id])
          const Icon = icons[index]
          const match = skill.stages.find(matches)
          if (!match) return null
          return <a key={skill.id} className="card skillTile" href={practiceRoute + '/' + skill.id}>
            <div className="skillRow"><Icon /><b>{skill.name}</b><ChevronRight /></div>
            <Level skill={skill} stage={current} />
            <span>{current.move.name}</span>
            <small>{current.gear.join(' + ')}</small>
            {!matches(current) && <small>Matching practice · {match.move.name} · {match.gear.join(' + ')}</small>}
            {plan.skills[skill.id]?.unlocked && <small>Unlocked · Self-reported</small>}
          </a>
        })}
      </div>
    </section>
    {(!filter || filter === 'No equipment') && <section className="card">
      <h2>Beginner workouts</h2>
      {starters.map(session => {
        const workout = starterWorkout(session)
        return <button key={session.id} className="skillRow" onClick={() => open({ kind: 'preview', workout })}>
          <div><b>{workout.name}</b><small>{workout.minutes} min · {workout.moves.length} exercises</small></div>
          <ChevronRight />
        </button>
      })}
    </section>}
    <History {...props} />
  </>
}

export function Calisthenics(props: Props) {
  const skill = skills.find(item => props.route === practiceRoute + '/' + item.id)
  const plan = props.data.practice ?? { skills: {} }
  return <div className="skillPage" id="practice-top">
    <a className="skillBack" href={skill ? practiceRoute : '#workouts'}>
      <ArrowLeft /> {skill ? 'Calisthenics' : 'Workouts'}
    </a>
    {skill ? <SkillDetail {...props} skill={skill} plan={plan} /> : <Directory {...props} plan={plan} />}
  </div>
}
