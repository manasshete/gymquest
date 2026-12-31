import { createRoot } from 'react-dom/client'
import { ActivityInbox } from '../../src/ActivityInbox'
import '../../src/style.css'

createRoot(document.getElementById('root')!).render(<ActivityInbox userId="fixture-user" />)
