import {useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {openCache,type ProgressCache} from '../../src/privateCache'
import {useProgress} from '../../src/useProgress'
import {RoutineManager} from '../../src/RoutineManager'
import '../../src/style.css'

const user='a1000000-0000-0000-0000-000000000001'
function Harness({cache}:{cache:ProgressCache}) {
  const [view,setView]=useState(location.hash.slice(1)||'routines')
  useEffect(()=>{const change=()=>setView(location.hash.slice(1)||'routines');window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change)},[])
  const {data,update,sync,status,ready}=useProgress(cache,user)
  return <main>
    <p role="status" id="sync-state">{ready?status:'Loading'}</p>
    <button onClick={sync}>Sync now</button>
    <div>{['routines','folders','import','exercises'].map(v=><a key={v} href={'#'+v}>{v}</a>)}</div>
    <RoutineManager key={view} view={view as 'routines'|'folders'|'import'|'exercises'} data={data} update={update} preview={()=>{}}/>
  </main>
}
const key=btoa(String.fromCharCode(...new Uint8Array(32).fill(1)))
void openCache(user,undefined,async()=>key,new AbortController().signal).then(cache=>createRoot(document.getElementById('root')!).render(<Harness cache={cache}/>))
