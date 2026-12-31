import { useMemo, useState } from 'react'
import { Activity, ChartNoAxesCombined, ChevronDown, Dumbbell, Info } from 'lucide-react'
import { buildCoachReport } from './coachInsights'
import { dateKey, showDate, type Log } from './model'
import './coach-insights.css'
import { usePreferences } from './PreferencesPanel'
import { formatWeight,formatDistance } from './preferences'

const whole = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 0 })
const delta = (current: number, previous: number) => current - previous === 0
  ? 'Same as prior 7 days'
  : (current > previous ? '+' : '−') + whole(Math.abs(current - previous)) + ' vs prior 7 days'

export function CoachInsights({ logs, today = dateKey() }: { logs: Log[]; today?: string }) {
  const {weightUnit,distanceUnit} = usePreferences()
  const report = useMemo(() => buildCoachReport(logs, today), [logs, today])
  const [expanded, setExpanded] = useState(false)
  const { current, previous, suggestions } = report
  const visible = expanded ? suggestions : suggestions.slice(0, 4)
  return <section className="card coachInsights" aria-label="Training insights">
    <div className="coachHeading">
      <h2><Activity/> Training insights</h2><span>Rules-based</span>
    </div>
    <p>Private recommendations based on your own completed workout records. Suggestions never change your plan automatically.</p>
    {!current.sessions && !previous.sessions && !suggestions.length ? <div className="coachEmpty">
      <Dumbbell aria-hidden="true"/><p>Finish a workout and record actual reps and load to build your training baseline.</p>
      <a className="secondary" href="#workouts">Browse workouts</a>
    </div> : <>
      <h3><ChartNoAxesCombined aria-hidden="true"/> Last 7 calendar days</h3>
      <div className="coachMetrics">
        <div><small>Training days</small><strong>{current.days}/7</strong><small>{delta(current.days, previous.days)}</small></div>
        <div><small>Completed sets</small><strong>{whole(current.checkedSets)}</strong><small>{delta(current.checkedSets, previous.checkedSets)}</small></div>
        <div><small>Workout time</small><strong>{whole(current.minutes)} min</strong><small>{delta(current.minutes, previous.minutes)}</small></div>
        <div><small>Recorded volume</small><strong>{formatWeight(current.volumeKg,weightUnit)}</strong><small>{current.weightedSets} weighted working sets</small></div>
      </div>
      <p className="coachCaption">
        Recorded volume is load × reps, counting both sides of unilateral sets. Warm-ups, unlogged loads, and bodyweight are excluded.
        {current.timedSets > 0 && ' Timed sets: ' + whole(current.durationSeconds) + ' seconds recorded.'}
        {current.distanceSets > 0 && ' Distance: ' + formatDistance(current.distanceKm,distanceUnit) + ' recorded.'}
      </p>
      <div className="coachRest"><Info aria-hidden="true"/><p>{report.recoveryNote}</p></div>
      <h3>Next-session suggestions</h3>
      {suggestions.length === 0 && <p>Record strength-training working sets to get exercise-specific progression suggestions.</p>}
      {visible.map((item, i) => <details className="coachSuggestion" key={item.exercise + item.date + i}>
        <summary><span><strong>{item.exercise}</strong><small>{item.title} · {showDate(item.date)}</small></span><ChevronDown aria-hidden="true"/></summary>
        <div className="coachSuggestionBody">
          <p>{item.explanation}</p>
          {item.comparison && <p className="coachCaption">{item.comparison}</p>}
          <p><strong>Try next:</strong> {item.action}</p>
        </div>
      </details>)}
      {suggestions.length > 4 && <button className="secondary" onClick={()=>setExpanded(!expanded)}>{expanded?'Show fewer exercises':`Show all ${suggestions.length} exercises`}</button>}
      <p className="coachCaption">No AI service or readiness sensor is used. These are general training suggestions, not medical advice; comfort, technique and your own judgment come first.</p>
    </>}
  </section>
}
