import {useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {openCache,type ProgressCache} from '../../src/privateCache'
import {useProgress} from '../../src/useProgress'
import {FitnessGoals} from '../../src/FitnessGoals'
import '../../src/style.css'

const user='a1000000-0000-0000-0000-000000000001'
function Harness({cache}:{cache:ProgressCache}) {
  const [section,setSection]=useState(location.hash.split('/')[1]||'goals')
  useEffect(()=>{const change=()=>setSection(location.hash.split('/')[1]||'goals');window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change)},[])
  const {data,update,sync,status,ready}=useProgress(cache,user)
  return <main>
    <p role="status" id="sync-state">{ready?status:'Loading'}</p>
    <button onClick={sync}>Sync now</button>
    <div><a href="#progress/goals">Profile fixture</a><a href="#progress/nutrition">Diary fixture</a></div>
    <FitnessGoals key={section} section={section} data={data} today="2026-12-31" update={update}/>
  </main>
}
const key=btoa(String.fromCharCode(...new Uint8Array(32).fill(1)))
void openCache(user,undefined,async()=>key,new AbortController().signal).then(cache=>createRoot(document.getElementById('root')!).render(<Harness cache={cache}/>))
