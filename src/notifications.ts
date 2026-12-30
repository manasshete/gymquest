import { useEffect, useState } from 'react'
import { client } from './client'
import { reminderPlan, type Data } from './model'

type Reminder = 'gym' | 'habit'

declare global {
  interface Window {
    GymQuestNotifications?: {
      installationId(): string
      token(): string
      allowed(): boolean
      signIn(userId: string): void
      signOut(): void
      settings(): void
      testSound?(): void
      reminderEnabled?(kind: Reminder): boolean
      setReminder?(kind: Reminder, enabled: boolean): void
      setReminderPlan?(userId: string, plan: string): void
    }
  }
}

const android = window.GymQuestNotifications
const androidDownload = 'https://github.com/manasshete/gymquest/releases/latest/download/GymQuest.apk'
const olderApp = location.hostname === 'appassets.androidplatform.net' && !android

async function register(token: string | null) {
  if (!android || !client) return
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 8000)
  try {
    const { error } = await client.rpc('gymquest_device', {
      installation_id: android.installationId(),
      push_token: token,
    }).abortSignal(controller.signal)
    if (error) throw error
  } finally {
    window.clearTimeout(timeout)
  }
}

export async function disconnectNotifications() {
  if (!android) return
  // Stop displaying notifications locally even when the phone has lost connectivity.
  android.signOut()
  await register(null).catch(() => {})
}

export function useNotifications(userId: string | undefined, data: Data, today: string, ready: boolean) {
  const [status, setStatus] = useState('Connecting…')
  const [copied, setCopied] = useState(false)
  const [reminders, setReminders] = useState(() => ({
    gym: android?.reminderEnabled?.('gym') ?? false,
    habit: android?.reminderEnabled?.('habit') ?? false,
  }))
  const plan = ready && userId && android?.setReminderPlan ? JSON.stringify(reminderPlan(data, today)) : ''
  useEffect(() => {
    if (!android || !userId) return
    let stopped = false
    let lastToken: string | undefined
    let syncing = false
    let lastAttempt = 0
    let registeredAt = 0
    const sync = async () => {
      if (stopped || syncing) return
      const token = android.token()
      const allowed = android.allowed()
      if (allowed && !token) {
        setStatus('Waiting for Google Play services')
        if (!document.hidden && Date.now() - lastAttempt >= 30000) {
          lastAttempt = Date.now()
          android.signIn(userId)
        }
        return
      }
      if (lastToken === token && Date.now() - registeredAt < 3600000) return
      syncing = true
      try {
        await register(token || null)
        lastToken = token
        registeredAt = Date.now()
        if (!stopped) setStatus(allowed ? 'On' : 'Off')
      } catch {
        if (!stopped) setStatus(allowed ? 'Waiting to connect' : 'Off')
      } finally {
        syncing = false
        if (!stopped && android.token() !== token) void sync()
      }
    }
    lastAttempt = Date.now()
    android.signIn(userId)
    window.addEventListener('gymquest-notifications', sync)
    const timer = window.setInterval(sync, 30000)
    const reconnect = () => {
      lastAttempt = 0
      registeredAt = 0
      void sync()
    }
    window.addEventListener('online', reconnect)
    document.addEventListener('visibilitychange', sync)
    void sync()
    return () => {
      stopped = true
      window.clearInterval(timer)
      window.removeEventListener('gymquest-notifications', sync)
      window.removeEventListener('online', reconnect)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [userId])
  useEffect(() => {
    if (userId && plan) android?.setReminderPlan?.(userId, plan)
  }, [userId, plan])
  if (!userId) return
  if (android) return {
    status,
    settings: () => android.settings(),
    testSound: android.testSound ? () => android.testSound?.() : undefined,
    reminders: android.setReminder ? reminders : undefined,
    setReminder: (kind: Reminder, enabled: boolean) => {
      android.setReminder?.(kind, enabled)
      setReminders((current) => ({ ...current, [kind]: enabled }))
    },
  }
  if (olderApp || /Android/i.test(navigator.userAgent)) {
    return {
      status: 'Install the latest APK',
      download: androidDownload,
      olderApp,
      copied,
      copy: async () => {
        try {
          await navigator.clipboard.writeText(androidDownload)
          setCopied(true)
        } catch {
          setCopied(false)
        }
      },
    }
  }
}
