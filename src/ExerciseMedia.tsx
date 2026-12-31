import { useEffect, useState, type ReactNode } from 'react'
import { BookOpen, Play } from 'lucide-react'
import { exerciseGuide } from './exerciseGuides'
import { exerciseCatalog } from './routineLibrary'
import clipCatalog from './media/manifest.json'
import './exercise-media.css'

type Clip = typeof clipCatalog[number]
const clipAssets = import.meta.glob<string>('./media/*.mp4', {
  eager: true, query: '?inline', import: 'default',
})
const key = (name:string) => name.trim().toLowerCase().replace(/[-\s]+/g,' ')
const clips = new Map<string,Clip>()
for (const clip of clipCatalog) for (const alias of clip.aliases) clips.set(key(alias),clip)

export function exerciseClip(name:string) {
  return clips.get(key(name))
}
export function hasExerciseMedia(name:string) {
  return Boolean(exerciseClip(name)||exerciseGuide(name))
}
function ClipPlayer({clip,name,onFailure}:{clip:Clip;name:string;onFailure:()=>void}) {
  const [url,setUrl]=useState<string>()
  useEffect(()=>{
    const data=clipAssets['./media/'+clip.slug+'.mp4']
    if(!data?.startsWith('data:video/mp4;base64,')){onFailure();return}
    // Local blob is playable without HTTP requests even inside the restricted
    // Android WebView. Release it when the guide closes or changes.
    let objectUrl:string|undefined
    try {
      const bytes=Uint8Array.from(atob(data.slice(data.indexOf(',')+1)),c=>c.charCodeAt(0))
      objectUrl=URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}))
      setUrl(objectUrl)
    } catch {onFailure()}
    return ()=>{if(objectUrl)URL.revokeObjectURL(objectUrl)}
  },[clip.slug])
  return <figure className="exerciseMotion">
    {url?<video key={url} src={url} controls playsInline muted preload="metadata" aria-label={name+' exercise video'} onError={onFailure}/>:<p role="status">Preparing video…</p>}
    <figcaption><strong>{clip.kind}</strong><small>{clip.author} · {clip.license}{clip.license==='Original illustration'?'':' · resized and compressed'}</small>
      {clip.source&&<small className="exerciseSource">Source: <a href={clip.source} target="_blank" rel="noreferrer noopener">{clip.license==='CC BY-SA 4.0'?'wger':'GymPlan video collection'}</a> · <a href={clip.licenseUrl} target="_blank" rel="noreferrer noopener">License</a></small>}
      {clip.kind.startsWith('Illustrated')&&<small>Position and movement reference, not a filmed coaching session.</small>}
      {clip.kind.startsWith('AI-generated')&&<small>Illustrative synthetic clip; follow the written cues.</small>}
    </figcaption>
  </figure>
}
function StillGuide({name}:{name:string}) {
  const guide=exerciseGuide(name)
  if(!guide)return null
  return <>
    <div className="exerciseImages" role="img" aria-label={name+' starting position on the left and finishing position on the right'}
      style={{backgroundPosition:(guide.index%4)*(100/3)+'% '+Math.floor(guide.index/4)*12.5+'%'}}/>
    <div className="exerciseLabels" aria-hidden="true"><span>Start</span><span>Finish</span></div>
  </>
}
function MediaBody({name,showInstructions}:{name:string;showInstructions:boolean}) {
  const clip=exerciseClip(name)
  const guide=exerciseGuide(name)
  const [failed,setFailed]=useState(false)
  const instruction=guide?.instructions??exerciseCatalog.find(e=>key(e.name)===key(name))?.instructions
  return <>
    {clip&&!failed?<ClipPlayer clip={clip} name={name} onFailure={()=>setFailed(true)}/>:<>
      {clip&&failed&&<p role="status">Video could not play on this device. {guide?'Showing the illustrated positions instead.':'Use the written technique cues.'}</p>}
      <StillGuide name={name}/>
    </>}
    {showInstructions&&instruction&&<p>{instruction}</p>}
  </>
}

export function ExerciseMedia({name,title,group='exercise-guides',showInstructions=true}:{name:string;title?:ReactNode;group?:string;showInstructions?:boolean}) {
  const clip=exerciseClip(name)
  const [open,setOpen]=useState(false)
  return hasExerciseMedia(name)?<details className="exerciseGuide" name={group}
    onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>{title??<b>{name}</b>}<span>{clip?<Play size={15}/>:<BookOpen size={15}/>} {clip?'Watch demo':'How to'}</span></summary>
    {open&&<MediaBody key={name} name={name} showInstructions={showInstructions}/>}
  </details>:<>{title??null}</>
}
