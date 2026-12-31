import { storeKey, initial, dateKey, type Data } from './model.ts'
import { importProgress, upgradeLibraryQueue, type Pending } from './progress.ts'

type Snapshot = { data: Data; pending: Pending }
export type ProgressCache = { snapshot: Snapshot; save: (snapshot: Snapshot) => Promise<void> }
const active = 'gymquest-unlocked-v1'
const encoder = new TextEncoder()

function from64(value: string) {
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0))
}
function to64(bytes: Uint8Array) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(binary)
}

// An offline key lives only as long as the associated Supabase session.
export function lockOtherAccounts(userId?: string) {
  try {
    if (!userId || !localStorage.getItem(active)?.startsWith(userId + ':')) localStorage.removeItem(active)
  } catch {
    // Browsers that block storage cannot create a persistent unlock key.
  }
}

export function privateName(name: string, email?: string) {
  const old = email?.split('@')[0].slice(0, 20).trim().toLowerCase()
  return name.trim().toLowerCase() === old ? 'Athlete' : name.trim()
}

export async function openCache(
  userId: string | undefined,
  email: string | undefined,
  fetchKey: () => Promise<string>,
  signal: AbortSignal,
): Promise<ProgressCache> {
  // The old unowned guest slot is never read or imported in account mode.
  const slot = userId ? storeKey + ':' + userId : storeKey
  const additionalData = encoder.encode(slot)
  let secret: CryptoKey | undefined
  let unlock = ''
  if (userId) {
    const cached = localStorage.getItem(active)
    const raw = cached?.startsWith(userId + ':') ? cached.slice(userId.length + 1) : await fetchKey()
    signal.throwIfAborted()
    secret = await crypto.subtle.importKey('raw', from64(raw), 'AES-GCM', false, ['encrypt', 'decrypt'])
    unlock = userId + ':' + raw
  }
  let text = localStorage.getItem(slot)
  const migrating = !!(secret && text && !text.startsWith('gq2.'))
  if (text?.startsWith('gq2.') && secret) {
    const [, iv, ciphertext] = text.split('.')
    const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: from64(iv), additionalData },
      secret, from64(ciphertext))
    text = new TextDecoder().decode(bytes)
  }
  const saved: Data & { pending?: Pending } = text ? JSON.parse(text) : initial(dateKey())
  const { pending, ...data } = saved
  data.name = privateName(data.name, email)
  let queue = userId ? pending ?? importProgress(data) : {}
  if (userId && data.librarySyncVersion !== 1) {
    if (text) queue = upgradeLibraryQueue(data, queue)
    data.librarySyncVersion = 1
  }
  const snapshot = { data, pending: queue }
  async function encode(next: Snapshot) {
    const json = JSON.stringify({ ...next.data, pending: next.pending })
    if (!secret) return json
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const bytes = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, secret, encoder.encode(json))
    return 'gq2.' + to64(iv) + '.' + to64(new Uint8Array(bytes))
  }
  const replacement = migrating ? await encode(snapshot) : null
  signal.throwIfAborted()
  if (replacement) localStorage.setItem(slot, replacement)
  if (userId) localStorage.setItem(active, unlock)
  let revision = 0
  return {
    snapshot,
    async save(next) {
      const current = ++revision
      const value = await encode(next)
      // A delayed write cannot restore a key or overwrite a newer save.
      if (current === revision && !signal.aborted && (!userId || localStorage.getItem(active) === unlock))
        localStorage.setItem(slot, value)
    },
  }
}
