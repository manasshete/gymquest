import { useEffect, useState, type FormEvent } from 'react'
import type { User } from '@supabase/supabase-js'
import { client } from './client'
import { disconnectNotifications } from './notifications'
import { lockOtherAccounts, openCache, type ProgressCache } from './privateCache'
import './auth.css'

const redirect = 'https://gymquest-woad.vercel.app/'
type Mode = 'Sign in' | 'Create account' | 'Reset password' | 'Set new password'
type Account = { user: User | null; signOut?: () => Promise<void>; cache: ProgressCache }

function Startup({message}:{message:string}){
 return <section className="startup" role="status"><div className="startupMark" aria-hidden="true">GQ</div><h1>GymQuest</h1><p>{message}</p></section>
}

function Unlock({ user, signOut, render }: Omit<Account, 'cache'> & { render: (account: Account) => React.ReactNode }) {
  const [cache, setCache] = useState<ProgressCache>()
  const [failed, setFailed] = useState(false)
  const [attempt, retry] = useState(0)
  const id = user?.id
  const email = user?.email
  useEffect(() => {
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 15000)
    let stopped = false
    setFailed(false)
    void openCache(id, email, async () => {
      const { data, error } = await client!.rpc('gymquest_cache_key', { account_id: id })
        .abortSignal(controller.signal)
      if (error || typeof data !== 'string') throw Error('Could not unlock account')
      return data
    }, controller.signal).then((store) => {
      if (!stopped) setCache(store)
    }).catch(() => {
      if (!stopped) setFailed(true)
    }).finally(() => window.clearTimeout(timeout))
    return () => {
      stopped = true
      controller.abort()
      window.clearTimeout(timeout)
    }
  }, [id, email, attempt])
  if (cache) return render({ user, signOut, cache })
  return <main className="auth"><section className="card">
    {failed ? <>
      <p role="alert">Could not unlock your saved progress. Check your connection and device storage.</p>
      <button className="primary" onClick={() => retry(n => n + 1)}>Try again</button>
      {signOut && <button className="textBtn" onClick={() => void signOut().catch(() => setFailed(true))}>Sign out</button>}
    </> : <Startup message="Opening your progress…"/>}
  </section></main>
}

export function Auth({ render }: { render: (account: Account) => React.ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(client ? undefined : null)
  const [mode, setMode] = useState<Mode>('Sign in')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!client) return
    const { data } = client.auth.onAuthStateChange((event, session) => {
      lockOtherAccounts(session?.user.id)
      if (!session) window.GymQuestNotifications?.signOut()
      setUser(session?.user ?? null)
      if (event === 'PASSWORD_RECOVERY') setMode('Set new password')
      if (event === 'SIGNED_OUT') setMode('Sign in')
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (!client) return <Unlock user={null} render={render} />
  if (user === undefined) return <main className="auth"><Startup message="Checking your session…"/></main>
  if (user && mode !== 'Set new password') {
    const { auth } = client
    return <Unlock key={user.id} user={user} render={render} signOut={async () => {
        await disconnectNotifications()
        const { error } = await auth.signOut({ scope: 'local' })
        if (error) throw error
        setMessage('')
        setMode('Sign in')
      }} />
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!client || busy) return
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '').trim()
    const password = String(form.get('password') ?? '')
    setBusy(true)
    setMessage('')
    try {
      if (mode === 'Create account') {
        const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: redirect } })
        if (error) throw error
        if (!data.session) {
          setMode('Sign in')
          setMessage('Check your email to confirm your account, then sign in here.')
        }
      } else if (mode === 'Reset password') {
        const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: redirect })
        if (error) throw error
        setMode('Sign in')
        setMessage('Check your email for a link to reset your password.')
      } else if (mode === 'Set new password') {
        const { error } = await client.auth.updateUser({ password })
        if (error) throw error
        setMode('Sign in')
      } else {
        const { error } = await client.auth.signInWithPassword({ email, password })
        if (error) throw error
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not connect. Try again.')
    } finally {
      setBusy(false)
    }
  }

  function choose(next: Mode) {
    setMessage('')
    setMode(next)
  }
  return (
    <main className="auth">
      <section className="card">
        <div className="brand"><span className="mark" aria-hidden="true" /><span>Gym<b>Quest</b></span></div>
        <h2>{mode}</h2>
        <form onSubmit={submit} key={mode}>
          {mode !== 'Set new password' && (
            <label>Email<input type="email" name="email" autoComplete="email" required /></label>
          )}
          {mode !== 'Reset password' && (
            <label>{mode === 'Set new password' ? 'New password' : 'Password'}
              <input type="password" name="password" required minLength={mode === 'Sign in' ? 1 : 8}
                autoComplete={mode === 'Sign in' ? 'current-password' : 'new-password'} />
            </label>
          )}
          {message && <p role="status">{message}</p>}
          <button className="primary" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'Reset password' ? 'Send reset link' : mode}
          </button>
        </form>
        {mode !== 'Set new password' && <div className="authLinks">
          <button className="textBtn" disabled={busy} onClick={() => choose(mode === 'Sign in' ? 'Create account' : 'Sign in')}>
            {mode === 'Sign in' ? 'Create account' : 'Back to sign in'}
          </button>
          {mode === 'Sign in' && <button className="textBtn" disabled={busy} onClick={() => choose('Reset password')}>Forgot password?</button>}
        </div>}
      </section>
    </main>
  )
}
