import { useState, type ChangeEvent } from 'react'
import { ArrowRight, Dumbbell, FolderPlus } from 'lucide-react'
import type { Data, Workout } from './model'
import { totalSets, uid } from './model'
import {
  createFolder, importRoutine, MAX_ROUTINE_IMPORT_BYTES,
  removeFolder, type RoutineMetadata,
} from './routineLibrary'
import { ExercisePicker } from './ExercisePicker'
import './routine-library.css'

type RoutineData = Data & RoutineMetadata
export function RoutineManager({ data, update, preview, view='routines' }: {
  view?:'routines'|'folders'|'import'|'exercises'
  data: RoutineData
  update: (change: Partial<RoutineData>) => void
  preview: (workout: Workout) => void
}) {
  const folders=data.routineFolders??[]
  const assignments=data.routineAssignments??{}
  const [folder,setFolder]=useState('all')
  const [name,setName]=useState('')
  const [query,setQuery]=useState('')
  const [limit,setLimit]=useState(12)
  const [creating,setCreating]=useState(false)
  const [renaming,setRenaming]=useState(false)
  const [importText,setImportText]=useState('')
  const [error,setError]=useState('')
  const [message,setMessage]=useState('')
  const [deleteFolder,setDeleteFolder]=useState(false)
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
  function addImport(){
    try{
      const w=importRoutine(importText,uid)
      update({workouts:[w,...data.workouts],...(currentFolder&&{routineAssignments:{...assignments,[w.id]:currentFolder.id}})})
      setImportText('');notify('Imported '+w.name+'.')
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
  const folderFilter=<label>Folder<select aria-label="Routine folder" value={folder} onChange={e=>{setFolder(e.target.value);setDeleteFolder(false);setRenaming(false);setCreating(false);setLimit(12)}}>
      <option value="all">All routines</option><option value="none">Unfiled</option>
      {folders.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
    </select></label>
  if(view==='exercises')return <section className="card"><ExercisePicker browseOnly close={()=>location.hash='#workouts/tools'} logs={data.logs} customExercises={data.customExercises} saveCustom={customExercises=>update({customExercises})}/></section>
  return <section className="routineManager" aria-label="Routine library">
    {view==='routines'&&<><div className="sectionHead"><h2>My routines</h2><small>{data.workouts.length} saved</small></div>{folders.length>0&&folderFilter}</>}
    {view==='folders'&&<>{folderFilter}<button className="secondary" type="button" onClick={()=>{setCreating(!creating);setRenaming(false);setName('')}}><FolderPlus/> New folder</button></>}
    {view==='folders'&&currentFolder&&<div className="actions">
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
    {view==='import'&&<div className="routineBox">
      <p>Paste shared GymQuest routine text or choose an exported JSON file. Imported routines get their own ID and never affect your existing schedule.</p>
      {folders.length>0&&<label>Import into folder<select aria-label="Import into folder" value={folder} onChange={e=>setFolder(e.target.value)}><option value="all">Unfiled</option>{folders.map(f=><option value={f.id} key={f.id}>{f.name}</option>)}</select></label>}
      <label>Routine file<input type="file" accept=".json,application/json,text/plain" onChange={readImport}/></label>
      <label>Routine text<textarea aria-label="Routine text" rows={5} maxLength={MAX_ROUTINE_IMPORT_BYTES} value={importText} onChange={e=>setImportText(e.target.value)}/></label>
      <button className="primary" type="button" disabled={!importText.trim()} onClick={addImport}>Import routine</button>
    </div>}
    {error&&<p role="alert" className="routineError">{error}</p>}
    {message&&<p role="status" className="routineNotice">{message}</p>}
    {view==='routines'&&<><label>Search my routines<input type="search" placeholder="Name or exercise" value={query} onChange={e=>{setQuery(e.target.value);setLimit(12)}} /></label>
    {!filtered.length&&<p>No routines in this view. Create or import a routine.</p>}
    <div className="library routineGrid">
      {filtered.slice(0,limit).map(w=><article className="card routine routineManaged" key={w.id}>
        <button className="routineOpen" type="button" onClick={()=>preview(w)}>
          <h2><Dumbbell aria-hidden="true"/><span className="routineTitle">{w.name}</span><ArrowRight aria-hidden="true"/></h2>
          <p>{w.moves.length} exercise{w.moves.length===1?'':'s'} · {totalSets(w)} sets · {w.minutes} min</p>
          <span className="routineExercises">{w.moves.map(m=>m.name).join(', ')}</span>
        </button>
      </article>)}
    </div>
    {filtered.length>limit&&<button className="secondary" onClick={()=>setLimit(n=>n+12)}>Show more routines ({filtered.length-limit} remaining)</button>}</>}
    {view==='folders'&&<p>Use the folder filter in My routines to view workouts by folder. Your existing routines and history are unchanged.</p>}
  </section>
}
