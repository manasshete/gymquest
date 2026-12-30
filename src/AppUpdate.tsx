import { useEffect, useState } from 'react'
import { Download, RefreshCw } from 'lucide-react'

declare global {
  interface Window {
    GymQuestUpdates?: {
      version(): string
      available(): string
      status(): string
      check(): void
      install(): void
    }
  }
}

const android = window.GymQuestUpdates
export const apkUrl = 'https://gymquest-woad.vercel.app/GymQuest.apk'

export function AppUpdate({ profile = false }: { profile?: boolean }) {
  const [status, setStatus] = useState(() => android?.status())
  const [dismissed, setDismissed] = useState('')
  useEffect(() => {
    if (!android) return
    const refresh = () => setStatus(android.status())
    window.addEventListener('gymquest-update', refresh)
    refresh()
    return () => window.removeEventListener('gymquest-update', refresh)
  }, [])

  if (!android) {
    if (!profile || location.hostname !== 'appassets.androidplatform.net' || !window.GymQuestNotifications) return null
    return (
      <div className="notificationSetup">
        <h3>Set up in-app updates</h3>
        <p>Install the latest GymQuest APK once. Future Android updates will appear here.</p>
        <button className="secondary" onClick={async (event) => {
          const button = event.currentTarget
          try {
            await navigator.clipboard.writeText(apkUrl)
            button.textContent = 'Link copied'
          } catch {
            button.textContent = 'Select the link below to copy it'
          }
        }}>Copy download link</button>
        <p>Open the link in Chrome.</p>
        <input readOnly aria-label="GymQuest APK download link" value={apkUrl}
          onFocus={(event) => event.currentTarget.select()} />
      </div>
    )
  }
  const version = android.available()
  const available = status === 'available' || status === 'ready'
  const busy = status === 'checking' || status === 'downloading'
  if (!profile && (!available || dismissed === version)) return null
  return (
    <section className={profile ? 'notificationSetup' : 'card updateNotice'}>
      <h3>{available ? 'GymQuest ' + version + ' is available' : 'GymQuest ' + android.version()}</h3>
      <p role="status">
        {status === 'error' ? 'Could not get the update. Check your connection and try again.' :
          status === 'downloading' ? 'Downloading and verifying the update…' :
          status === 'checking' ? 'Checking for updates…' :
          status === 'ready' ? 'Download complete. Confirm installation in Android.' :
          available ? 'Install the update to get the latest Android features.' :
          status === 'current' ? 'Your Android app is up to date.' : 'Check for an Android update.'}
      </p>
      <div className="actions">
        <button className="primary" disabled={busy} onClick={() => available ? android.install() : android.check()}>
          {available ? <Download /> : <RefreshCw />}
          {status === 'ready' ? 'Install update' : available ? 'Update now' : 'Check for updates'}
        </button>
        {!profile && <button className="textBtn" onClick={() => setDismissed(version)}>Later</button>}
      </div>
    </section>
  )
}
