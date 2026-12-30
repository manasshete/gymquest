import { createRoot } from 'react-dom/client'
import { useFriendActivity } from '../../src/useFriendActivity'
import { FriendActivityPanel } from '../../src/FriendActivity'
import type { Social } from '../../src/useSocial'
import '../../src/style.css'
import '../../src/friends.css'
function Harness(){
 const activity=useFriendActivity('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', true, undefined)
 return <FriendActivityPanel social={{activity,userId:'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', photos:{}} as Social}/>
}
createRoot(document.getElementById('root')!).render(<Harness/>)
