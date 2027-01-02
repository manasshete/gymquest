import { useId, useState } from 'react'
import { muscleHighlights, muscleIntensity, type MuscleValue, type SchematicMuscle } from './muscleMapData'
import './muscle-map.css'

type Region = { muscle: SchematicMuscle; path: string }
const bothArmsForearms: Region[] = [
  {muscle:'Forearms',path:'M27 68 36 72 29 103 20 100Z M84 72 93 68 100 100 91 103Z'},
]
const bothShoulders: Region[] = [
  {muscle:'Shoulders',path:'M39 38Q30 38 26 47L27 56 38 58 43 47Z M81 38Q90 38 94 47L93 56 82 58 77 47Z'},
]
const front: Region[] = [
  ...bothShoulders,
  {muscle:'Chest',path:'M42 40 58 43 58 59Q49 64 40 57L40 49Z M78 40 62 43 62 59Q71 64 80 57L80 49Z'},
  {muscle:'Biceps',path:'M28 56 38 58 35 72 26 70Z M82 58 92 56 94 70 85 72Z'},
  ...bothArmsForearms,
  {muscle:'Core',path:'M45 64 75 64 72 87 65 99 55 99 48 87Z'},
  {muscle:'Quadriceps',path:'M43 103 56 107 58 139 49 153 40 141Z M77 103 64 107 62 139 71 153 80 141Z'},
  {muscle:'Calves',path:'M41 159 50 159 49 180 43 184 40 174Z M79 159 70 159 71 180 77 184 80 174Z'},
]
const back: Region[] = [
  ...bothShoulders,
  {muscle:'Upper back',path:'M42 40 55 35 60 38 65 35 78 40 78 52 60 70 42 52Z'},
  {muscle:'Lats',path:'M41 54 58 72 55 85 47 88 42 70Z M79 54 62 72 65 85 73 88 78 70Z'},
  {muscle:'Lower back',path:'M58 72 62 72 70 88 68 100 52 100 50 88Z'},
  {muscle:'Triceps',path:'M28 56 38 58 35 72 26 70Z M82 58 92 56 94 70 85 72Z'},
  ...bothArmsForearms,
  {muscle:'Glutes',path:'M44 99 58 99 59 113Q50 121 41 113Z M76 99 62 99 61 113Q70 121 79 113Z'},
  {muscle:'Hamstrings',path:'M42 116 57 117 57 141 48 153 39 140Z M78 116 63 117 63 141 72 153 81 140Z'},
  {muscle:'Calves',path:'M40 157Q45 153 51 158L50 176 45 184 40 177Z M80 157Q75 153 69 158L70 176 75 184 80 177Z'},
]
function Silhouette() {
  return <g className="muscleSilhouette">
    <ellipse cx="60" cy="19" rx="13" ry="15"/>
    <path d="M53 31 67 31 70 36Q88 35 94 45L97 67 104 101 98 111 91 107 84 78 81 61
      78 79 81 100 82 136 77 154 81 174 79 187 83 194 67 194 65 181 63 154 60 117
      57 154 55 181 53 194 37 194 41 187 39 174 43 154 38 136 39 100 42 79 39 61
      36 78 29 107 22 111 16 101 23 67 26 45Q32 35 50 36Z"/>
  </g>
}
type MapProps = {
  /** Exact broad groups supplied by catalog metadata only. */
  primary?: readonly string[]
  secondary?: readonly string[]
  /** Analytics counts by explicitly cataloged broad primary group; when supplied, use intensity mode. */
  values?: readonly MuscleValue[]
  /** Optional count for records lacking catalog classification. */
  unclassified?: number
}
export function MuscleMap({primary=[], secondary=[], values, unclassified=0}:MapProps) {
  const heading=useId()
  const [picked,setPicked]=useState<string>()
  const distribution=values!==undefined
  const {main,supporting,notMapped}=muscleHighlights(primary,secondary)
  const intensity=muscleIntensity(values??[])
  const mappedSorted=[...intensity.mapped].sort((a,b)=>b[1]-a[1])
  const active=distribution?(picked??mappedSorted[0]?.[0]):undefined
  const activeCount=active?(intensity.mapped.find(([name])=>name===active)?.[1]??0):0
  const total=intensity.mapped.reduce((sum,[,count])=>sum+count,0)+intensity.notMapped.reduce((sum,[,count])=>sum+count,0)+unclassified
  const hasHighlights=distribution?intensity.mapped.length>0:main.length+supporting.length>0
  function diagram(regions:Region[],label:string) {
    return <div className="muscleMapView">
      <svg viewBox="0 0 120 200" aria-hidden="true" focusable="false">
        <Silhouette/>
        {regions.map(({muscle,path})=>{
          const ratio=intensity.ratios[muscle]??0
          const state=distribution?(ratio?'intensity':'neutral'):main.includes(muscle)?'primary':supporting.includes(muscle)?'secondary':'neutral'
          return <path key={muscle} d={path} className={'muscleRegion muscle-'+state} data-muscle={muscle}
            data-highlight={state} data-selected={distribution&&active===muscle?'true':undefined}
            onClick={distribution?()=>setPicked(muscle):undefined}
            style={state==='intensity'?{fillOpacity:0.22+ratio*0.78}:undefined}><title>{muscle}{distribution?': '+(intensity.mapped.find(([name])=>name===muscle)?.[1]??0)+' recorded sets':''}</title></path>
        })}
      </svg>
      <span>{label}</span>
    </div>
  }
  return <figure className={distribution?"muscleMap muscleHeatmap":"muscleMap"} aria-labelledby={heading}>
    <figcaption id={heading}>
      <b>{distribution?'Training distribution':'Muscle groups'}</b>
      <small>Schematic front and back views; broad regions, not anatomical precision.</small>
    </figcaption>
    <div className="muscleMapViews">{diagram(front,'Front')}{diagram(back,'Back')}</div>
    {distribution ? <div className="muscleLegend">
      {hasHighlights&&<><div className="heatScale" aria-label="Relative set count heat scale"><span>Fewer sets</span><div aria-hidden="true">{[.22,.45,.7,1].map(opacity=><i key={opacity} style={{opacity}}/>)}</div><span>More sets</span></div>
        <p className="heatSelection" aria-live="polite"><b>{active}</b><strong>{activeCount} set{activeCount===1?'':'s'}</strong><small>{total?Math.round(activeCount/total*100):0}% of recorded sets</small></p>
        <div className="heatGroups" aria-label="Muscle group counts">
          {mappedSorted.map(([group,count])=><button key={group} type="button" className="heatGroup" aria-pressed={active===group} onClick={()=>setPicked(group)}>
            <i className="muscleSwatch intensity" style={{opacity:0.22+intensity.ratios[group]*0.78}} aria-hidden="true"/><b>{group}</b><span>{count}</span></button>)}
        </div><small>Select a muscle in the figure or list. Color is relative to the highest count, not muscle activation or recovery.</small></>}
      {(intensity.notMapped.length>0||unclassified>0)&&<details className="heatOther"><summary>Other / unclassified sets</summary>
        {intensity.notMapped.map(([group,count])=><span key={group}>{group}: {count} set{count===1?'':'s'} (not a single muscle region)</span>)}
        {unclassified>0&&<span>{unclassified} unclassified set{unclassified===1?'':'s'}</span>}
      </details>}
    </div> : <div className="muscleLegend">
      {main.length>0&&<span><i className="muscleSwatch primary" aria-hidden="true"/><b>Primary</b> {main.join(', ')}</span>}
      {supporting.length>0&&<span><i className="muscleSwatch secondary" aria-hidden="true"/><b>Secondary</b> {supporting.join(', ')}</span>}
      {notMapped.length>0&&<small>{notMapped.includes('Other')?'Unclassified. ':''}{notMapped.some(group=>group!=='Other')?'Not a specific mapped muscle region: '+notMapped.filter(group=>group!=='Other').join(', ')+'.':''}</small>}
    </div>}
    {!hasHighlights&&<small>No specific muscle region highlighted. Unclassified groups are not guessed.</small>}
  </figure>
}
