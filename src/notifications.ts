import { useEffect, useState } from 'react'
import { client } from './client'

declare global {
  interface Window {
    GymQuestNotifications?: {
      installationId(): string
      token(): string
      allowed(): boolean
      signIn(userId: string): void
      signOut(): void
      settings(): void
    }
  }
}

const android = window.GymQuestNotifications

async function register(token: string | null) {
  if (!android || !client) return
  const { error } = await client.rpc('gymquest_device', {
    installation_id: android.installationId(),
    push_token: token,
  }).abortSignal(AbortSignal.timeout(6000))
  if (error) throw error
}

export async function disconnectNotifications() {
  if (!android) return
  // Stop displaying notifications locally even when the phone has lost connectivity.
  android.signOut()
  await register(null).catch(() => {})
}

export function useNotifications(userId?: string) {
  const [status, setStatus] = useState('Connecting…')
  useEffect(() => {
    if (!android || !userId) return
    let stopped = false
    let lastToken: string | undefined
    let syncing = false
    const sync = async () => {
      if (stopped || syncing) return
      const token = android.token()
      const allowed = android.allowed()
      if (allowed && !token) {
        setStatus('Connecting…')
        return
      }
      if (lastToken === token) return
      syncing = true
      try {
        await register(token || null)
        lastToken = token
        if (!stopped) setStatus(allowed ? 'On' : 'Off')
      } catch {
        if (!stopped) setStatus(allowed ? 'Waiting to connect' : 'Off')
      } finally {
        syncing = false
        if (!stopped && android.token() !== token) void sync()
      }
    }
    android.signIn(userId)
    window.addEventListener('gymquest-notifications', sync)
    const timer = window.setInterval(sync, 30000)
    const reconnect = () => {
      if (!document.hidden && !android.token() && android.allowed()) android.signIn(userId)
      void sync()
    }
    window.addEventListener('online', reconnect)
    void sync()
    return () => {
      stopped = true
      window.clearInterval(timer)
      window.removeEventListener('gymquest-notifications', sync)
      window.removeEventListener('online', reconnect)
    }
  }, [userId])
  return android && userId ? { status, settings: () => android.settings() } : undefined
}
