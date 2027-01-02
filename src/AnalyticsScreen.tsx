import { useMemo, useState, type FormEvent } from 'react'
import { Activity, CalendarDays, ChevronLeft, ChevronRight, Clock3, Dumbbell, Medal, Plus, Scale, Trash2, TrendingUp, Target, Utensils, History, Sparkles } from 'lucide-react'
import type { Log } from './model'
import { dateOf, showDate, stats, shift, dateKey } from './model'
import type { ProgressData } from './progress'
import type { LibraryExercise } from './routineLibrary'
import {
  chartRange, completedSets, exerciseKey, exerciseNames, logsInRange, metricLabels, muscleDistribution,
  periodTimeline, personalRecords, strengthHistory, trainingSummary, type ChartPoint, type Metric,
} from './analytics'
import { measurementFields, measurementSeries, validateMeasurement, type BodyMeasurement, type MeasurementKey } from './bodyMeasurements'
import './analytics.css'
import { PageHeading, MenuGroup, MenuLink } from './FocusNavigation'
import { CoachInsights } from './CoachInsights'
import { MuscleMap } from './MuscleMap'
import { usePreferences } from './PreferencesPanel'
import { kgToDisplay, displayToKg, formatWeight, formatDistance, roundedDisplay } from './preferences'

type Props = {
  section?:string
  data: ProgressData
  today: string
  update: (values: Partial<ProgressData>) => void
  openLog: (log: Log) => void
}

const formatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const fmt = (value: number) => formatter.format(value)
const timeLabel = (seconds: number) => {
  const minutes = Math.round(seconds / 60)
  return minutes >= 60 ? Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm' : minutes + 'm'
}
const shortDay = (day: string) => showDate(day)
const periodOptions = [{ label: '7D', days: 7 }, { label: '30D', days: 30 }, { label: '90D', days: 90 }, { label: '1Y', days: 365 }]

function AnalyticsChart({ points, unit, caption, style='bar' }: { points: ChartPoint[]; unit: string; caption: string; style?:'bar'|'line' }) {
  const [picked, setPicked] = useState<number>()
  const selected = picked !== undefined && picked < points.length ? picked : points.length - 1
  const active = points[selected]
  if (!points.length) return <p className="analyticsEmpty">No recorded values for this period.</p>
  const range=chartRange(points,style)
  const ratio=(value:number)=>Math.max(0,Math.min(1,(value-range.min)/(range.max-range.min)))
  const axis=(value:number)=>new Intl.NumberFormat(undefined,{notation:'compact',maximumFractionDigits:1}).format(value)
  const x=(i:number)=>(i+.5)/points.length*1000
  const y=(value:number)=>6+(1-ratio(value))*188
  return <figure className={"analyticsChart polishedChart "+(style==='line'?'lineChart':'barChart')} aria-label={caption}>
    <figcaption className="chartSelected">
      <div className="analyticsChartValue" aria-live="polite">
        <span>{active.detail}</span>
        <strong>{fmt(active.value)} <small>{unit}</small></strong>
      </div>
      <div className="chartPointNav"><button type="button" aria-label="Previous data point" disabled={selected===0} onClick={()=>setPicked(selected-1)}><ChevronLeft/></button><button type="button" aria-label="Next data point" disabled={selected===points.length-1} onClick={()=>setPicked(selected+1)}><ChevronRight/></button></div>
    </figcaption>
    <div className="chartPlot">
      <div className="chartTicks" aria-hidden="true"><span>{axis(range.max)}</span><span>{axis((range.max+range.min)/2)}</span><span>{axis(range.min)}</span></div>
      <div className="chartArea">
        <div className="chartGrid" aria-hidden="true"><i/><i/><i/></div>
        {style==='line'&&<svg className="chartLine" viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true">
          {points.length>1&&<polyline points={points.map((p,i)=>x(i)+','+y(p.value)).join(' ')} vectorEffect="non-scaling-stroke"/>}
        </svg>}
        <div className="analyticsBars" style={{gridTemplateColumns:'repeat('+points.length+',minmax(0,1fr))'}}>
          {points.map((point,index)=><button key={index+point.detail} type="button"
            className="analyticsBar" aria-label={point.detail+': '+fmt(point.value)+' '+unit} aria-pressed={selected===index}
            onClick={()=>setPicked(index)} onKeyDown={e=>{
              if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();const next=Math.max(0,Math.min(points.length-1,index+(e.key==='ArrowLeft'?-1:1)));setPicked(next);const buttons=e.currentTarget.parentElement?.querySelectorAll('button');buttons?.[next]?.focus()}
            }}>
            <span className="analyticsTrack">
              {style==='bar'?<span className="analyticsFill" style={{height:(point.value>0?Math.max(1,ratio(point.value)*100):0)+'%'}}/>:
                <span className="chartDot" style={{top:(y(point.value)/2)+'%'}}/>}
            </span>
            <span className="analyticsAxis" aria-hidden>{point.label}</span>
          </button>)}
        </div>
      </div>
    </div>
    <p className="analyticsHint">{style==='line'?'Recorded measurements connected in order; axis is scaled to the displayed range.':'Select a bar or use the arrows to inspect its recorded value.'}</p>
  </figure>
}

function TrainingCalendar({ logs, today, openLog }: Pick<Props, 'today' | 'openLog'> & { logs: Log[] }) {
  const [month, setMonth] = useState(today.slice(0, 7))
  const [chosen, setChosen] = useState(today)
  const first = dateOf(month + '-01')
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0, 12)
  const offset = (first.getDay() + 6) % 7
  const firstKey = dateKey(first)
  const byDay = useMemo(() => {
    const map = new Map<string, Log[]>()
    for (const log of logs) map.set(log.day, [...(map.get(log.day) ?? []), log])
    return map
  }, [logs])
  const monthLogCount = logs.filter((log) => log.day.startsWith(month + '-')).length
  const selected = byDay.get(chosen) ?? []
  function navigate(delta: number) {
    const next = new Date(first.getFullYear(), first.getMonth() + delta, 1, 12)
    const nextKey = dateKey(next)
    setMonth(nextKey.slice(0, 7))
    setChosen(nextKey.slice(0, 7) === today.slice(0, 7) ? today : nextKey)
  }
  return <section className="card analyticsCard" aria-labelledby="calendar-title">
    <div className="analyticsHeader"><h2 id="calendar-title"><CalendarDays /> Training calendar</h2><span className="analyticsPill">{monthLogCount} workouts</span></div>
    <div className="analyticsMonth">
      <button type="button" aria-label="Previous month" onClick={() => navigate(-1)}><ChevronLeft /></button>
      <strong>{first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</strong>
      <button type="button" disabled={month >= today.slice(0, 7)} aria-label="Next month" onClick={() => navigate(1)}><ChevronRight /></button>
    </div>
    <div className="analyticsCalendar" aria-label="Days in month">
      {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, index) => <span key={index} className="analyticsWeekday" aria-hidden>{label}</span>)}
      {Array.from({ length: offset }, (_, index) => <span key={'empty-' + index} />)}
      {Array.from({ length: last.getDate() }, (_, index) => {
        const day = shift(firstKey, index), count = byDay.get(day)?.length ?? 0
        return <button key={day} type="button" aria-pressed={chosen === day}
          className={count ? 'hasWorkout' : ''} disabled={day > today}
          aria-current={day === today ? 'date' : undefined}
          aria-label={showDate(day, { dateStyle: 'full' }) + ', ' + count + ' workout' + (count === 1 ? '' : 's')}
          onClick={() => setChosen(day)}>
          {index + 1}{count > 0 && <span className="analyticsDayDot" aria-hidden />}
        </button>
      })}
    </div>
    <h3 className="analyticsDayHeading">{showDate(chosen, { weekday: 'long', month: 'short', day: 'numeric' })}</h3>
    {selected.length === 0 ? <p className="analyticsHint">No saved workouts for this day.</p> : selected.map((log) =>
      <button key={log.id} type="button" className="analyticsLog" onClick={() => openLog(log)}>
        <Dumbbell /><span><b>{log.workout.name}</b><small>{completedSets(log).length} completed sets · {timeLabel(log.seconds)}</small></span><ChevronRight />
      </button>)}
  </section>
}

function MuscleCard({ logs, custom }: { logs: Log[]; custom?: LibraryExercise[] }) {
  const { total, known, groups } = muscleDistribution(logs, custom)
  return <section className="card analyticsCard">
    <h2><Activity /> Muscle distribution</h2>
    <p className="analyticsHint">Completed sets by cataloged primary muscle. Unclassified exercises are not assigned a muscle by guesswork.</p>
    {!total ? <p className="analyticsEmpty">Complete and save a workout to see distribution.</p> : <>
      <MuscleMap values={groups.filter(g=>g.group!=='Unclassified')} unclassified={total-known} />
    </>}
  </section>
}

function StrengthCard({ logs, openLog }: { logs: Log[]; openLog: (log: Log) => void }) {
  const {weightUnit} = usePreferences()
  const options = useMemo(() => exerciseNames(logs), [logs])
  const [exercise, chooseExercise] = useState('')
  const [metric, chooseMetric] = useState<'heaviest' | 'estimated' | 'volume'>('heaviest')
  const current = options.find((option) => option.key === exercise) ?? options[0]
  const history = useMemo(() => current ? strengthHistory(logs, current.key) : [], [logs, current])
  const records = useMemo(() => personalRecords(logs), [logs])
  const record = records.find((item) => item.key === current?.key)
  const values = history.flatMap((point) => point[metric] === null ? [] : [{ label: shortDay(point.day), detail: point.day, value: kgToDisplay(point[metric]!,weightUnit) }]).slice(-8)
  const recentLogs = current ? [...logs].filter((log) => completedSets(log).some((set) => exerciseKey(set.exercise.name) === current.key))
    .sort((a, b) => b.day.localeCompare(a.day)).slice(0, 5) : []
  return <section className="card analyticsCard">
    <h2><TrendingUp /> Strength progression</h2>

    {!current ? <p className="analyticsEmpty">Your exercise history and records will appear when you save your first workout.</p> : <>
      <label className="analyticsLabel">Exercise
        <select aria-label="Exercise" value={current.key} onChange={(event) => chooseExercise(event.target.value)}>
          {options.map(({ key, name }) => <option key={key} value={key}>{name}</option>)}
        </select>
      </label>
      <div className="analyticsSegment" role="group" aria-label="Strength metric">
        {([{ key: 'heaviest', label: 'Load' }, { key: 'estimated', label: 'Est. 1RM' }, { key: 'volume', label: 'Work volume' }] as const).map((item) =>
          <button type="button" key={item.key} aria-pressed={metric === item.key} onClick={() => chooseMetric(item.key)}>{item.label}</button>)}
      </div>
      <AnalyticsChart key={current.key + metric} points={values} unit={weightUnit} caption="Recent strength progression" style="line" />
      <div className="analyticsRecordGrid">
        {([{ label: 'Heaviest set', value: record?.weight }, { label: 'Estimated 1RM', value: record?.oneRepMax }, { label: 'Best work volume', value: record?.volume }]).map(({ label, value }) =>
          <div key={label}><span>{label}</span><b>{value ? formatWeight(value.value,weightUnit) : '—'}</b><small>{value ? showDate(value.day) : 'Not recorded'}</small></div>)}
      </div>
      <details className="analyticsMethod"><summary>How strength is calculated</summary><p className="analyticsHint">Completed sets only. Estimated 1RM uses the Epley formula for 2–10 reps and exact load for a single rep. Warm-up sets are excluded. Unilateral weight is per side.</p></details>
      <h3>Recent exercise history</h3>
      {recentLogs.map((log) => <button type="button" className="analyticsLog" key={log.id} onClick={() => openLog(log)}>
        <Dumbbell /><span><b>{log.workout.name}</b><small>{showDate(log.day)} · {completedSets(log).filter((set) => exerciseKey(set.exercise.name) === current.key).map((set) => {
          const record = set.record
          const reps = typeof record?.reps === 'number' && Number.isFinite(record.reps) ? record.reps + ' reps' : 'set done'
          return typeof record?.kg === 'number' && Number.isFinite(record.kg) ? formatWeight(record.kg,weightUnit) + ' × ' + reps : reps
        }).join(' · ')}</small></span><ChevronRight />
      </button>)}
    </>}
  </section>
}

function RecordsCard({ logs }: { logs: Log[] }) {
  const {weightUnit} = usePreferences()
  const records = useMemo(() => personalRecords(logs), [logs])
  const [expanded, setExpanded] = useState(false)
  return <section className="card analyticsCard">
    <div className="analyticsHeader"><h2><Medal /> Personal records</h2><span className="analyticsPill">{records.length} exercises</span></div>
    <p className="analyticsHint">All-time best recorded loads and estimated strength. Bodyweight-only sets and missing loads do not invent a record.</p>
    {!records.length ? <p className="analyticsEmpty">Record a load and repetitions on a completed set to establish your first baseline.</p> :
      <div className="analyticsRecords">{(expanded ? records : records.slice(0, 5)).map((record) =>
        <div className="analyticsRecordRow" key={record.key}><div><b>{record.name}</b><small>{record.weight ? 'Best weight · ' + showDate(record.weight.day, { dateStyle: 'medium' }) : 'No recorded weight'}</small></div>
          <strong>{record.weight ? formatWeight(record.weight.value,weightUnit) : '—'}</strong>
          <div className="analyticsRecordEstimate"><small>Est. 1RM</small><b>{record.oneRepMax ? formatWeight(record.oneRepMax.value,weightUnit) : '—'}</b></div>
        </div>)}</div>}
    {records.length > 5 && <button type="button" className="secondary analyticsWide" onClick={() => setExpanded(!expanded)}>{expanded ? 'Show fewer' : 'All records (' + records.length + ')'}</button>}
  </section>
}

function BodyCard({ data, today, update }: Pick<Props, 'data' | 'today' | 'update'>) {
  const {weightUnit} = usePreferences()
  const displayMeasurement=(key:MeasurementKey,value:number)=>key==='weightKg'?kgToDisplay(value,weightUnit):value
  const measurementUnit=(key:MeasurementKey)=>key==='weightKg'?weightUnit:'cm'
  const rows = data.measurements ?? []
  const [editing, setEditing] = useState(false)
  const [day, setDay] = useState(today)
  const [draft, setDraft] = useState<Partial<Record<MeasurementKey, string>>>({})
  const [error, setError] = useState('')
  const [metric, setMetric] = useState<MeasurementKey>('weightKg')
  const [deleting, setDeleting] = useState<string>()
  const field = measurementFields.find((item) => item.key === metric)!
  const series = measurementSeries(rows, metric)
  const latest = series.at(-1)
  function edit(next: string) {
    setDay(next)
    const row = rows.find((item) => item.day === next)
    setDraft(Object.fromEntries(measurementFields.map(({ key }) => [key, row?.[key] === undefined ? '' : String(roundedDisplay(displayMeasurement(key,row[key]!),6))])))
    setError('')
    setEditing(true)
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (day > today) return setError('Choose today or an earlier date.')
    const row = validateMeasurement({ day, ...Object.fromEntries(measurementFields.flatMap(({ key }) =>
      draft[key]?.trim() ? [[key,key==='weightKg'?(rows.find(r=>r.day===day)?.weightKg!==undefined && draft[key]===String(roundedDisplay(displayMeasurement(key,rows.find(r=>r.day===day)!.weightKg!),6)) ? rows.find(r=>r.day===day)!.weightKg : displayToKg(Number(draft[key]),weightUnit)):Number(draft[key])]] : [])) })
    if (!row) return setError('Enter at least one positive measurement within the displayed limits.')
    update({ measurements: [...rows.filter((item) => item.day !== day), row].sort((a, b) => b.day.localeCompare(a.day)) })
    setEditing(false)
  }
  return <section className="card analyticsCard bodyMeasurements">
    <div className="analyticsHeader"><h2><Scale /> Body measurements</h2><button type="button" className="secondary" onClick={() => edit(today)}><Plus /> Log</button></div>
    <p className="analyticsHint">Optional private progress records. Signed-in accounts sync across devices; guest records stay on this device. Measurements are never shared with friends or the public.</p>
    {editing && <form className="analyticsMeasurementForm" onSubmit={save}>
      <h3>{rows.some((item) => item.day === day) ? 'Edit measurement' : 'New measurement'}</h3>
      <label className="analyticsLabel">Date<input type="date" required max={today} value={day} onChange={(event) => edit(event.target.value)} /></label>
      <div className="analyticsMeasurementGrid">{measurementFields.map(({ key, label, max }) => <label className="analyticsLabel" key={key}>{label} ({measurementUnit(key)})
        <input type="number" inputMode="decimal" min="0.1" max={displayMeasurement(key,max)} step="any" placeholder="Not recorded"
          value={draft[key] ?? ''} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
      </label>)}</div>
      {error && <p role="alert" className="analyticsError">{error}</p>}
      <div className="analyticsFormActions"><button type="button" className="secondary" onClick={() => setEditing(false)}>Cancel</button><button type="submit" className="primary">Save measurement</button></div>
    </form>}
    {!rows.length && !editing && <p className="analyticsEmpty">No measurements saved yet. You can add any of the available measurements when you want.</p>}
    {rows.length > 0 && <>
      <label className="analyticsLabel">Track a measurement<select aria-label="Track a measurement" value={metric} onChange={(event) => setMetric(event.target.value as MeasurementKey)}>
        {measurementFields.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
      </select></label>
      {latest && <div className="analyticsLatest"><span>Latest · {showDate(latest.day)}</span><strong>{fmt(displayMeasurement(metric,latest.value))} {measurementUnit(metric)}</strong></div>}
      <AnalyticsChart key={metric} points={series.slice(-8).map((point) => ({ value: displayMeasurement(metric,point.value), label: shortDay(point.day), detail: point.day }))} unit={measurementUnit(metric)} caption={field.label + ' history'} style="line" />
      <h3>Saved measurements</h3>
      <div className="analyticsMeasurements">{[...rows].sort((a, b) => b.day.localeCompare(a.day)).map((row: BodyMeasurement) =>
        <div className="analyticsMeasurementRow" key={row.day}>
          <div><b>{showDate(row.day, { dateStyle: 'medium' })}</b><p>{measurementFields.flatMap((item) => row[item.key] === undefined ? [] : [item.label + ' ' + fmt(displayMeasurement(item.key,row[item.key]!)) + ' ' + measurementUnit(item.key)]).join(' · ')}</p></div>
          {deleting === row.day ? <div className="analyticsFormActions"><button type="button" className="secondary" onClick={() => setDeleting(undefined)}>Cancel</button><button type="button" className="secondary" onClick={() => {
            update({ measurements: rows.filter((item) => item.day !== row.day) }); setDeleting(undefined)
            if (editing && day === row.day) setEditing(false)
          }}>Delete</button></div> : <div className="analyticsFormActions"><button type="button" className="textBtn" onClick={() => edit(row.day)}>Edit</button><button type="button" aria-label={'Delete measurement ' + row.day} className="textBtn" onClick={() => setDeleting(row.day)}><Trash2 /></button></div>}
        </div>)}</div>
    </>}
  </section>
}

export function AnalyticsScreen({ data, today, update, openLog, section='' }: Props) {
  const {weightUnit,distanceUnit} = usePreferences()
  const [period, setPeriod] = useState(30)
  const [metric, setMetric] = useState<Metric>('workouts')
  const logs = useMemo(() => logsInRange(data.logs, shift(today, 1 - period), today), [data.logs, today, period])
  const summary = useMemo(() => trainingSummary(logs), [logs])
  const allTime = useMemo(() => trainingSummary(data.logs), [data.logs])
  const { xp, level, streak, weekly } = stats(data, today)
  const custom = (data as ProgressData & { customExercises?: LibraryExercise[] }).customExercises
  const timeline = useMemo(() => periodTimeline(logs, today, period, metric), [logs, today, period, metric])
  const back={to:'#progress',label:'Progress'}
  const titles:Record<string,string>={activity:'Training activity',calendar:'Workout calendar',strength:'Strength',muscles:'Muscle distribution',records:'Personal records',measurements:'Body measurements',achievements:'Achievements',insights:'Training insights'}
  if(!titles[section])return <div className="analyticsScreen">
    <PageHeading title="Progress" description="See how your training is going."/>
    <section className="card analyticsCard" aria-label="Last 30 days">
      <h2>Last 30 days</h2>
      <div className="focusOverviewStats">
        <div><Dumbbell/><strong>{summary.workouts}</strong><small>Workouts</small></div>
        <div><Clock3/><strong>{timeLabel(summary.seconds)}</strong><small>Training time</small></div>
        <div><Activity/><strong>{summary.sets}</strong><small>Sets</small></div>
      </div>
    </section>
    <MenuGroup title="Training">
      <MenuLink to="#progress/activity" icon={Activity} title="Training activity" detail="Volume, frequency and trends"/>
      <MenuLink to="#progress/calendar" icon={CalendarDays} title="Workout calendar"/>
      <MenuLink to="#progress/strength" icon={TrendingUp} title="Strength progression"/>
      <MenuLink to="#progress/records" icon={Medal} title="Personal records"/>
      <MenuLink to="#progress/muscles" icon={Dumbbell} title="Muscle distribution"/>
    </MenuGroup>
    <MenuGroup title="Your goals">
      <MenuLink to="#progress/measurements" icon={Scale} title="Body measurements"/>
      <MenuLink to="#progress/goals" icon={Target} title="Fitness goals & nutrition" detail="BMI, targets and training plan"/>
      <MenuLink to="#progress/nutrition" icon={Utensils} title="Food diary"/>
      <MenuLink to="#progress/insights" icon={Sparkles} title="Training insights"/>
      <MenuLink to="#progress/achievements" icon={Medal} title="Achievements"/>
      <MenuLink to="#history" icon={History} title="Workout history"/>
    </MenuGroup>
  </div>
  const range=<div className="analyticsSegment analyticsPeriods" role="group" aria-label="Date range">{periodOptions.map(({label,days})=><button key={days} type="button" aria-pressed={period===days} onClick={()=>setPeriod(days)}>{label}</button>)}</div>
  return <div className="analyticsScreen">
    <PageHeading title={titles[section]} back={back}/>
    {section==='activity'&&<>
      <section className="card analyticsCard">
        <div className="analyticsHeader"><span className="analyticsEyebrow">Last {period} days</span>{range}</div><h2><Activity /> Training activity</h2>
        <div className="analyticsSegment" role="group" aria-label="Training metric">
          {Object.entries(metricLabels).map(([key, label]) => <button type="button" key={key} aria-pressed={metric === key} onClick={() => setMetric(key as Metric)}>{key==='volume'?'Work volume ('+weightUnit+')':label}</button>)}
        </div>
        <AnalyticsChart key={period + metric} points={metric==='volume'?timeline.map(p=>({...p,value:kgToDisplay(p.value,weightUnit)})):timeline} unit={metric === 'volume' ? weightUnit : metric} caption="Training activity chart" />
      </section>
    <section className="card analyticsOverview">
      <h2>Training summary · Last {period} days</h2>
      <div className="analyticsSummary">
        <div><Dumbbell /><span>Workouts</span><strong>{summary.workouts}</strong></div>
        <div><CalendarDays /><span>Training days</span><strong>{summary.days}</strong></div>
        <div><Clock3 /><span>Time logged</span><strong>{timeLabel(summary.seconds)}</strong></div>
        <div><Activity /><span>Completed sets</span><strong>{summary.sets}</strong></div>
        <div><TrendingUp /><span>Working volume</span><strong>{summary.volumeSets ? formatWeight(summary.volume,weightUnit) : '—'}</strong></div>
        <div><Medal /><span>Avg. days / week</span><strong>{fmt(summary.days / (period / 7))}</strong></div>
      </div>
      <p className="analyticsHint">Working volume = recorded external load × repetitions × sides, excluding warm-ups. {summary.volumeSets} working sets contain enough data to calculate it. Total recorded volume (including warm-ups): {summary.totalVolumeSets ? formatWeight(summary.totalVolume,weightUnit) : 'not recorded'}.{summary.distanceKm > 0 ? ' Distance logged: ' + formatDistance(summary.distanceKm,distanceUnit) + '.' : ''}{summary.timedSeconds > 0 ? ' Timed sets: ' + timeLabel(summary.timedSeconds) + '.' : ''}</p>
    </section>
    </>}
    {section==='calendar'&&<TrainingCalendar logs={data.logs} today={today} openLog={openLog}/>}
    {section==='strength'&&<StrengthCard logs={data.logs} openLog={openLog}/>}
    {section==='muscles'&&<><section className="card analyticsCard"><span>Last {period} days</span>{range}</section><MuscleCard logs={logs} custom={custom}/></>}
    {section==='insights'&&<CoachInsights logs={data.logs} today={today}/>}
    {section==='records'&&<RecordsCard logs={data.logs}/>}
    {section==='measurements'&&<BodyCard data={data} today={today} update={update}/>}
    {section==='achievements'&&
      <section className="card analyticsCard analyticsLifetime">
        <h2><Medal /> Lifetime achievements</h2>
        {Object.entries({
          'Level': level, 'Total XP': fmt(xp), 'Training streak': streak + ' days', 'Days trained this week': weekly,
          'Saved workouts': allTime.workouts, 'Completed training sets': allTime.sets, 'Training time': timeLabel(allTime.seconds),
          'Habits completed': Object.values(data.checks).flat().length,
        }).map(([label, value]) => <div className="analyticsRecordRow" key={label}><span>{label}</span><strong>{value}</strong></div>)}
        <p className="analyticsHint">Earn 100 XP per saved workout and 10 XP per daily habit check. Each 500 XP adds a level.</p>
      </section>}
  </div>
}
