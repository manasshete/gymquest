import React from 'react'
import {createRoot} from 'react-dom/client'
import {CallOverlay,useCalls} from '../../src/Calls'
const userId=new URLSearchParams(location.search).get('user')!
function Harness(){const calls=useCalls(userId);return <><button onClick={()=>void calls.start('11111111-1111-4111-8111-111111111111','voice')}>Voice call</button><button onClick={()=>void calls.start('11111111-1111-4111-8111-111111111111','video')}>Video call</button><CallOverlay calls={calls} userId={userId}/></>}
createRoot(document.getElementById('root')!).render(<Harness/>)
