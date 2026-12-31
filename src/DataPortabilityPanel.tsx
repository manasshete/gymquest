import { useRef, useState } from 'react'
import { Download, Upload, Copy } from 'lucide-react'
import type { Log } from './model'
import { dateKey, showDate } from './model'
import {
  exportWorkoutCsv, exportWorkoutJson, MAX_WORKOUT_IMPORT_BYTES, parseWorkoutJson, previewWorkoutImport, workoutDateRange,
} from './dataPortability'
import './data-portability.css'

type ExportFile = { name: string; mime: string; content: string; count: number }
export function DataPortabilityPanel({ logs, importLogs, signedIn }: {
  logs: Log[]; importLogs: (incoming: Log[]) => number; signedIn: boolean
}) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [prepared, setPrepared] = useState<ExportFile>()
  const [source, setSource] = useState('')
  const [incoming, setIncoming] = useState<Log[]>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reading, setReading] = useState(false)
  const generation = useRef(0)
  const exportText = useRef<HTMLTextAreaElement>(null)
  const android = Boolean(window.GymQuestUpdates || window.GymQuestNotifications)
  const preview = incoming && previewWorkoutImport(incoming, logs)
  function reset() { setError(''); setNotice('') }
  function report(err: unknown) { setError(err instanceof Error ? err.message : 'Could not prepare this workout history.') }
  function prepare(format: 'json' | 'csv') {
    reset()
    setPrepared(undefined)
    try {
      const selection = workoutDateRange(logs, from, to)
      const content = format === 'json' ? exportWorkoutJson(selection) : exportWorkoutCsv(selection)
      setPrepared({
        name:'gymquest-workouts-' + dateKey() + '.' + format, mime: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8',
        content,count:selection.length,
      })
    } catch (err) { report(err) }
  }
  function download() {
    if (!prepared || android) return
    const url = URL.createObjectURL(new Blob([prepared.content],{type:prepared.mime}))
    const a = document.createElement('a')
    a.href=url; a.download=prepared.name; document.body.appendChild(a); a.click(); a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url),10000)
    setNotice('Download requested. Keep the file somewhere private.')
  }
  async function copy() {
    if (!prepared) return
    reset()
    try {
      if (!navigator.clipboard) throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(prepared.content)
      setNotice('Copied. Save it in a private file; workout notes may contain personal information.')
    } catch {
      exportText.current?.focus()
      exportText.current?.select()
      setNotice('Select and copy the export text manually.')
    }
  }
  async function importFile(file: File | undefined) {
    if (!file) return
    reset(); setIncoming(undefined); setSource('')
    const id = ++generation.current
    if (file.size > MAX_WORKOUT_IMPORT_BYTES) {
      setError('Workout backup exceeds the 5 MB limit.')
      return
    }
    setReading(true)
    try {
      const raw = await file.text()
      if (id !== generation.current) return
      setIncoming(parseWorkoutJson(raw))
      setNotice('Backup validated. Review the preview before importing.')
    } catch (err) { if (id === generation.current) report(err) }
    finally { if (id === generation.current) setReading(false) }
  }
  function editSource(value: string) {
    generation.current++
    setReading(false); setSource(value); setIncoming(undefined); reset()
  }
  function inspect() {
    reset(); setIncoming(undefined)
    try { setIncoming(parseWorkoutJson(source)); setNotice('Backup validated. Review the preview before importing.') }
    catch (err) { report(err) }
  }
  function confirm() {
    if (!incoming || !preview?.additions.length) return
    reset()
    try {
      const count = importLogs(incoming)
      setIncoming(undefined);setSource('')
      setNotice(count + (count === 1 ? ' workout added' : ' workouts added') +
        (signedIn ? ' locally. Existing or deleted server records with matching IDs will not be overwritten.' : '. Existing history was preserved.'))
    } catch (err) { report(err) }
  }
  return <section className="card dataPortability">
    <h2><Download/> Workout data</h2>
    <p>Back up saved workouts or export completed sets. Your export excludes credentials, profile information, contacts, habits and active sessions. Workout notes are included, so keep it private.</p>
    <details>
      <summary>Export workout history</summary>
      <div className="dataDates">
        <label>From (optional)<input type="date" value={from} onChange={(event)=>{setFrom(event.target.value);setPrepared(undefined)}}/></label>
        <label>To (optional)<input type="date" value={to} onChange={(event)=>{setTo(event.target.value);setPrepared(undefined)}}/></label>
      </div>
      <div className="actions">
        <button className="secondary" type="button" onClick={()=>prepare('json')}><Download/> Prepare JSON backup</button>
        <button className="secondary" type="button" onClick={()=>prepare('csv')}><Download/> Prepare CSV</button>
      </div>
      {prepared && <div className="dataPrepared">
        <strong>{prepared.count} workout{prepared.count===1?'':'s'} · {prepared.name}</strong>
        <p>{prepared.mime==='application/json'?'JSON can be imported later.':'CSV includes one row per completed set and is for spreadsheets, not re-import.'}</p>
        {android && <p>In the Android app, copy or select the prepared text. To download a file directly, use GymQuest in your browser.</p>}
        <textarea ref={exportText} aria-label="Prepared workout export" readOnly rows={4} value={prepared.content} />
        <div className="actions">
          <button className="secondary" type="button" onClick={()=>void copy()}><Copy/> Copy export text</button>
          {!android && <button className="primary" type="button" onClick={download}><Download/> Download file</button>}
          <button className="textBtn" type="button" onClick={()=>setPrepared(undefined)}>Clear</button>
        </div>
      </div>}
    </details>
    <details>
      <summary>Import workout history</summary>
      <p>Use a GymQuest JSON backup. The import only adds missing workout IDs and never replaces existing records. Maximum 5 MB per backup.</p>
      {android ? <p>Paste the backup JSON below. Android file selection currently supports profile photos only; use the browser to choose a file.</p> :
        <label>Choose a JSON backup<input aria-label="Choose workout JSON backup" type="file" accept=".json,application/json,text/plain" disabled={reading}
          onChange={(event)=>{const file=event.target.files?.[0];event.target.value='';void importFile(file)}}/></label>}
      <label>Or paste backup JSON<textarea rows={4} value={source} maxLength={MAX_WORKOUT_IMPORT_BYTES} onChange={(event)=>editSource(event.target.value)} /></label>
      <button className="secondary" type="button" disabled={!source.trim() || reading} onClick={inspect}><Upload/> Preview import</button>
      {preview && <div className="dataPrepared" aria-label="Workout import preview">
        <strong>{preview.additions.length} new · {preview.duplicates} duplicate{preview.duplicates===1?'':'s'}</strong>
        <p>Found {incoming?.length} valid workout logs. Duplicates will be skipped{signedIn?' and matching server records are also preserved':''}.</p>
        {preview.additions.slice(0,5).map((log)=><small key={log.id} className="dataPreviewItem">{showDate(log.day,{dateStyle:'medium'})} · {log.workout.name} · {log.done.length} completed sets</small>)}
        {preview.additions.length>5&&<small>And {preview.additions.length-5} more.</small>}
        <div className="actions">
          <button className="primary" type="button" disabled={!preview.additions.length} onClick={confirm}>Import {preview.additions.length} new workout{preview.additions.length===1?'':'s'}</button>
          <button className="secondary" type="button" onClick={()=>{setIncoming(undefined);reset()}}>Cancel preview</button>
        </div>
      </div>}
    </details>
    {reading&&<p role="status">Reading backup…</p>}
    {error&&<p role="alert">{error}</p>}
    {notice&&<p role="status">{notice}</p>}
  </section>
}
