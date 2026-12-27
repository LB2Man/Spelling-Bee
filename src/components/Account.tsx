import { useState } from 'react'
import { sendReset, signIn } from '../services/account'

/** Runs one action at a time and shows what went wrong. */
export function useAction() {
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  async function run(action: () => Promise<unknown>) {
    if (busy) return
    wait(true)
    fail('')
    try {
      await action()
    } catch (e) {
      fail(e instanceof Error ? e.message : 'That didn’t work. Try again.')
    } finally {
      wait(false)
    }
  }
  return { busy, error, fail, run }
}
export function SignIn({ children, create: startNew = false, done }: { children?: React.ReactNode; create?: boolean; done?: () => void }) {
  const { busy, error, run, fail } = useAction()
  const [create, setCreate] = useState(startNew)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [notice, tell] = useState('')
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        tell('')
        run(async () => {
          await signIn(email, password, { create, remember })
          done?.()
        })
      }}
    >
      {children}
      <label>
        Email
        <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label>
        Password
        <input
          type="password"
          autoComplete={create ? 'new-password' : 'current-password'}
          minLength={create ? 8 : undefined}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      <label className="tick">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        Stay signed in on this device
      </label>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <div className="editBar">
        <button disabled={busy} className="btn gold">
          {busy ? 'One moment…' : create ? 'Create account' : 'Sign in'}
        </button>
        <button type="button" className="btn" disabled={busy} onClick={() => { setCreate(!create); fail(''); tell('') }}>
          {create ? 'I have an account' : 'Create an account'}
        </button>
        {!create && (
          <button
            type="button"
            className="textButton"
            disabled={busy}
            onClick={() => {
              if (!email.trim()) return fail('Enter your email first.')
              run(async () => {
                await sendReset(email)
                tell('If that address has an account, a reset link is on its way.')
              })
            }}
          >
            Forgot password?
          </button>
        )}
      </div>
      {create && <p className="hint">Your email is used only to sign in, and is shown to the site owner if you ask to become a DM.</p>}
    </form>
  )
}
