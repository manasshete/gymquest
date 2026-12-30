import { createHmac, timingSafeEqual } from 'node:crypto'
import { JWT } from 'google-auth-library'

const kinds = new Set(['request', 'message', 'workout', 'call', 'call_stop'])
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
let auth

function authorized(id, header) {
  const secret = process.env.GYMQUEST_PUSH_SECRET
  if (!secret || typeof header !== 'string') return false
  const expected = Buffer.from(createHmac('sha256', secret).update(id).digest('hex'))
  const received = Buffer.from(header)
  return received.length === expected.length && timingSafeEqual(received, expected)
}

async function claim(eventId) {
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  const url = process.env.SUPABASE_URL + '/rest/v1/rpc/gymquest_claim_push'
  const response = await fetch(url, {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ event_id: eventId }),
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) throw new Error('Unable to claim notification')
  return response.json()
}

async function send(accessToken, event, target) {
  const isCall = event.kind === 'call' || event.kind === 'call_stop'
  const call = isCall && uuid.test(event.call) ? event.call : undefined
  // Limit ringing to the original invitation's deadline, not push delivery time.
  const remaining = event.kind === 'call' && call ? Math.floor((Number(event.expires) - Date.now()) / 1000) : 45
  if (event.kind === 'call' && call && (!Number.isFinite(remaining) || remaining <= 0)) return false
  const data = { kind: event.kind, event: event.event, room: event.room, recipient: target.recipient }
  if (call) data.call = call
  if (event.kind === 'call' && call) data.expires = String(event.expires)
  const message = {
    token: target.token,
    data,
    android: { priority: 'high', ttl: isCall ? (event.kind === 'call_stop' ? '60s' : Math.min(45, remaining) + 's') : event.kind === 'workout' ? '3600s' : '86400s' },
  }
  const endpoint = 'https://fcm.googleapis.com/v1/projects/gymquest-85efa/messages:send'
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
      signal: AbortSignal.timeout(5000),
    })
    if (result.ok) return true
    if (result.status < 500) return false
  }
  return false
}

export default async function push(req, res) {
  if (req.method !== 'POST') return res.status(405).end()
  const id = req.body?.event
  if (typeof id !== 'string' || !uuid.test(id)) return res.status(400).end()
  if (!authorized(id, req.headers['x-gymquest-signature'])) return res.status(401).end()
  try {
    const event = await claim(id)
    if (!event) return res.status(204).end()
    if (!kinds.has(event.kind) || !uuid.test(event.room) || event.event !== id) return res.status(400).end()
    if (!auth) {
      const account = JSON.parse(process.env.GYMQUEST_FCM_ACCOUNT)
      auth = new JWT({
        email: account.client_email,
        key: account.private_key,
        scopes: ['https://www.googleapis.com/auth/firebase.messaging'],
      })
    }
    const { token: accessToken } = await auth.getAccessToken()
    if (!accessToken) return res.status(503).end()
    const results = await Promise.allSettled(event.targets.map((target) => send(accessToken, event, target)))
    const delivered = results.filter((r) => r.status === 'fulfilled' && r.value).length
    return res.status(delivered ? 200 : 502).json({ delivered, failed: results.length - delivered })
  } catch {
    // Keep credentials and registration tokens out of logs and responses.
    return res.status(503).end()
  }
}
