import { useEffect, useState, type FormEvent } from 'react'
import { createClient, type User } from '@supabase/supabase-js'
import './auth.css'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const client = url && key ? createClient(url, key) : null
const redirect = 'https://gymquest-woad.vercel.app/'
type Mode = 'Sign in' | 'Create account' | 'Reset password' | 'Set new password'
type Account = { user: User | null; signOut?: () => Promise<void> }

export function Auth({ render }: { render: (account: Account) => React.ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(client ? undefined : null)
  const [mode, setMode] = useState<Mode>('Sign in')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!client) return
    const { data } = client.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null)
      if (event === 'PASSWORD_RECOVERY') setMode('Set new password')
      if (event === 'SIGNED_OUT') setMode('Sign in')
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (!client) return render({ user: null })
  if (user === undefined) return <main className="auth"><p role="status">Checking your session…</p></main>
  if (user && mode !== 'Set new password') {
    return render({
      user,
      signOut: async () => {
        const { error } = await client.auth.signOut({ scope: 'local' })
        if (error) throw error
        setMessage('')
        setMode('Sign in')
      },
    })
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
