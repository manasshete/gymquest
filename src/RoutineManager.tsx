import { useRef, useState, type ChangeEvent } from 'react'
import { ArrowRight, Copy, Dumbbell, Folder, FolderPlus, Share2 } from 'lucide-react'
import type { Data, Workout } from './model'
import { totalSets, uid } from './model'
import {
  createFolder, duplicateRoutine, exportRoutine, importRoutine, MAX_ROUTINE_IMPORT_BYTES,
  removeFolder, type RoutineMetadata,
} from './routineLibrary'
import { ExercisePicker } from './ExercisePicker'
import './routine-library.css'

type RoutineData = Data & RoutineMetadata
export function RoutineManager({ data, update, preview }: {
  data: RoutineData
  update: (change: Partial<RoutineData>) => void
  preview: (workout: Workout) => void
}) {
  const folders=data.routineFolders??[]
  const assignments=data.routineAssignments??{}
  const [folder,setFolder]=useState('all')
  const [name,setName]=useState('')
  const [query,setQuery]=useState('')
  const [creating,setCreating]=useState(false)
  const [browsing,setBrowsing]=useState(false)
  const [renaming,setRenaming]=useState(false)
  const [importing,setImporting]=useState(false)
  const [importText,setImportText]=useState('')
  const [exporting,setExporting]=useState<Workout>()
  const [error,setError]=useState('')
  const [message,setMessage]=useState('')
  const [deleteFolder,setDeleteFolder]=useState(false)
  const exportArea=useRef<HTMLTextAreaElement>(null)
  const currentFolder=folders.find(f=>f.id===folder)
  const folderFor=(w:Workout)=>folders.some(f=>f.id===assignments[w.id])?assignments[w.id]:''
  const filtered=data.workouts.filter(w=>(folder==='all'||folderFor(w)===(folder==='none'?'':folder))&&
    (w.name+' '+w.moves.map(m=>m.name).join(' ')).toLowerCase().includes(query.trim().toLowerCase()))
  function fail(e:unknown) { setError(e instanceof Error?e.message:'Something went wrong.');setMessage('') }
  function notify(text:string) { setError('');setMessage(text) }
  function saveFolder(){
    try{
      const next=createFolder(renaming?folders.filter(f=>f.id!==folder):folders,name,uid)
      if(renaming&&currentFolder){
        update({routineFolders:folders.map(f=>f.id===folder?{...f,name:next.name}:f)})
        notify('Folder renamed.')
      }else{
        update({routineFolders:[...folders,next]});setFolder(next.id);notify('Folder created.')
      }
      setCreating(false);setRenaming(false);setName('')
    }catch(e){fail(e)}
  }
  function assign(id:string,target:string){
    const next={...assignments}
    if(target)next[id]=target
    else delete next[id]
    update({routineAssignments:next})
  }
  function duplicate(w:Workout){
    const copied=duplicateRoutine(w,uid), existing=folderFor(w)
    update({workouts:[copied,...data.workouts],...(existing&&{routineAssignments:{...assignments,[copied.id]:existing}})})
    notify('Duplicated '+w.name+'.')
  }
  function addImport(){
    try{
      const w=importRoutine(importText,uid)
      update({workouts:[w,...data.workouts],...(currentFolder&&{routineAssignments:{...assignments,[w.id]:currentFolder.id}})})
      setImporting(false);setImportText('');notify('Imported '+w.name+'.')
      preview(w)
    }catch(e){fail(e)}
  }
  async function readImport(e:ChangeEvent<HTMLInputElement>){
    const file=e.target.files?.[0]
    if(!file)return
    try{if(file.size>MAX_ROUTINE_IMPORT_BYTES)throw Error('Routine file is too large.');setImportText(await file.text());notify('File loaded. Select Import routine to add it.')}
    catch(e){fail(e)}
    finally{e.target.value=''}
  }
  async function copy(){
    if(!exporting)return
    try{
      if(!navigator.clipboard)throw Error('Clipboard unavailable')
      await navigator.clipboard.writeText(exportRoutine(exporting));notify('Routine copied. Share this text with a friend.')
    }catch{exportArea.current?.focus();exportArea.current?.select();notify('Select and copy the routine text manually.')}
  }
  async function share(){
    if(!exporting)return
    try{
      if(!navigator.share)throw Error('Sharing unavailable')
      await navigator.share({title:exporting.name,text:exportRoutine(exporting)})
    }catch(e){
      if(e instanceof DOMException&&e.name==='AbortError')return
      await copy()
    }
  }
  function download(){
    if(!exporting)return
    const url=URL.createObjectURL(new Blob([exportRoutine(exporting)],{type:'application/json'}))
    const a=document.createElement('a');a.href=url;a.download='gymquest-'+exporting.name.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'.json'
    document.body.append(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),2000)
    notify('Download requested. If your device blocks downloads, copy the text instead.')
  }
  return <section className="routineManager" aria-label="Routine library">
    <div className="sectionHead"><h2>My routines</h2><small>{data.workouts.length} saved</small></div>
    <div className="routineBar">
      <label>Folder<select aria-label="Routine folder" value={folder} onChange={e=>{setFolder(e.target.value);setDeleteFolder(false);setRenaming(false);setCreating(false)}}>
        <option value="all">All routines</option><option value="none">Unfiled</option>
        {folders.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
      </select></label>
      <button className="secondary" type="button" onClick={()=>{setCreating(!creating);setRenaming(false);setName('')}}><FolderPlus/> New folder</button>
      <button className="secondary" type="button" onClick={()=>{setImporting(!importing);setError('')}}>Import routine</button>
      <button className="secondary" type="button" aria-expanded={browsing} onClick={()=>setBrowsing(!browsing)}>Browse exercises</button>
    </div>
    {browsing&&<ExercisePicker browseOnly close={()=>setBrowsing(false)} logs={data.logs} customExercises={data.customExercises} saveCustom={customExercises=>update({customExercises})}/>}
    {currentFolder&&<div className="actions">
      <button type="button" className="textBtn" onClick={()=>{setRenaming(true);setCreating(false);setName(currentFolder.name)}}>Rename folder</button>
      <button type="button" className="textBtn" onClick={()=>setDeleteFolder(!deleteFolder)}>Delete folder</button>
    </div>}
    {deleteFolder&&currentFolder&&<div className="routineBox">
      <p>Delete “{currentFolder.name}”? Its routines will stay in your library.</p>
      <div className="actions"><button className="secondary" type="button" onClick={()=>setDeleteFolder(false)}>Cancel</button>
        <button className="danger" type="button" onClick={()=>{update(removeFolder(folders,assignments,currentFolder.id));setFolder('all');setDeleteFolder(false);notify('Folder deleted. Routines kept.')}}>Delete folder</button></div>
    </div>}
    {(creating||renaming)&&<div className="routineBox"><label>Folder name
      <input maxLength={32} value={name} onChange={e=>setName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();saveFolder()}}}/>
      </label><div className="actions"><button type="button" className="primary" disabled={!name.trim()} onClick={saveFolder}>Save folder</button>
      <button type="button" className="secondary" onClick={()=>{setCreating(false);setRenaming(false)}}>Cancel</button></div></div>}
    {importing&&<div className="routineBox">
      <p>Paste shared GymQuest routine text or choose an exported JSON file. Imported routines get their own ID and never affect your existing schedule.</p>
      <label>Routine file<input type="file" accept=".json,application/json,text/plain" onChange={readImport}/></label>
      <label>Routine text<textarea aria-label="Routine text" rows={5} maxLength={MAX_ROUTINE_IMPORT_BYTES} value={importText} onChange={e=>setImportText(e.target.value)}/></label>
      <button className="primary" type="button" disabled={!importText.trim()} onClick={addImport}>Import routine</button>
    </div>}
    {error&&<p role="alert" className="routineError">{error}</p>}
    {message&&<p role="status" className="routineNotice">{message}</p>}
    <label>Search my routines<input type="search" placeholder="Name or exercise" value={query} onChange={e=>setQuery(e.target.value)} /></label>
    {exporting&&<div className="routineBox">
      <div className="sectionHead"><h3>Share {exporting.name}</h3><button type="button" className="textBtn" onClick={()=>setExporting(undefined)}>Close</button></div>
      <p>Only the routine template is exported. Workout history, profile, notes and personal data are excluded.</p>
      <label>Routine text<textarea aria-label="Routine text" ref={exportArea} rows={5} readOnly value={exportRoutine(exporting)} onFocus={e=>e.target.select()}/></label>
      <div className="actions"><button type="button" className="secondary" onClick={()=>void copy()}><Copy/> Copy text</button>
        <button type="button" className="secondary" onClick={()=>void share()}><Share2/> Share</button>
        <button type="button" className="secondary" onClick={download}>Download JSON</button></div>
    </div>}
    {!filtered.length&&<p>No routines in this view. Create or import a routine, or move one into this folder.</p>}
    <div className="library routineGrid">
      {filtered.map(w=><article className="card routine routineManaged" key={w.id}>
        <button className="routineOpen" type="button" onClick={()=>preview(w)}>
          <h2><Dumbbell aria-hidden="true"/><span className="routineTitle">{w.name}</span><ArrowRight aria-hidden="true"/></h2>
          <p>{w.moves.length} exercise{w.moves.length===1?'':'s'} · {totalSets(w)} sets · {w.minutes} min</p>
          <span className="routineExercises">{w.moves.map(m=>m.name).join(', ')}</span>
        </button>
        <div className="routineTools">
          <button type="button" className="textBtn" onClick={()=>duplicate(w)} aria-label={'Duplicate '+w.name}><Copy/> Duplicate</button>
          <button type="button" className="textBtn" onClick={()=>{setExporting(w);setError('');setMessage('')}} aria-label={'Share '+w.name}><Share2/> Share</button>
          <label className="moveFolder"><Folder aria-hidden="true"/><span>Move to folder</span><select aria-label={'Folder for '+w.name} value={folderFor(w)} onChange={e=>assign(w.id,e.target.value)}>
            <option value="">Unfiled</option>{folders.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
          </select></label>
        </div>
      </article>)}
    </div>
    <small>Routine organization and custom exercise templates are stored on this device. Use sharing to copy a routine to another device.</small>
  </section>
}
