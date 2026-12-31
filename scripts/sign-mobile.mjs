import { createPrivateKey, createPublicKey, sign, verify } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

const encoded = process.env.GYMQUEST_MOBILE_SIGNING_KEY
if (!encoded && process.env.VERCEL_ENV === 'production') throw Error('Missing mobile signing key')
if (encoded) {
  const key = createPrivateKey({ key: Buffer.from(encoded.trim(), 'base64'), type: 'pkcs8', format: 'der' })
  const pinned = createPublicKey({
    key: Buffer.from(readFileSync('scripts/mobile-public.txt', 'utf8').trim(), 'base64'),
    type: 'spki', format: 'der',
  })
  const html = readFileSync('dist/mobile.html')
  if (html.length + 392 > 12 * 1024 * 1024) throw Error('Signed page exceeds the Android 12 MiB update limit')
  if (!html.includes('sb_publishable_') || !html.includes('tnmwzzazoqvneoqqxepa.supabase.co'))
    throw Error('Mobile build requires the production login configuration')
  const stamp = Buffer.alloc(8)
  stamp.writeBigInt64BE(BigInt(Date.now()))
  const payload = Buffer.concat([stamp, html])
  const signature = sign('sha256', payload, key)
  if (signature.length !== 384 || !verify('sha256', payload, pinned, signature))
    throw Error('Mobile signing key does not match the Android trust anchor')
  writeFileSync('dist/mobile.gq', Buffer.concat([signature, payload]))
}
