// Signing in, for campaigns and DMs only. Browsing, spellbooks and Beeatrice never need an account.
import { useSyncExternalStore } from 'react'
import config from '../data/firebase.json'

export type Account = { uid: string; email: string; verified: boolean; owner: boolean }
type Session = { uid: string; email: string; refresh: string }
const key = 'bee:session'
const ready = !!(config.projectId && config.apiKey && config.ownerUid)
let session: Session | null = read()
let token = ''
let expires = 0
let verified = false
let account = describe()
const listeners = new Set<() => void>()

function read(): Session | null {
  if (!ready) return null
  for (const store of [() => localStorage, () => sessionStorage])
    try {
      const saved = JSON.parse(store().getItem(key) || 'null')
      if (saved?.uid && saved.refresh) return saved
    } catch {
      /* Storage is blocked, so signing in lasts until the page closes. */
    }
  return null
}
function describe(): Account | null {
  return session && { uid: session.uid, email: session.email, verified, owner: session.uid === config.ownerUid }
}
function changed() {
  account = describe()
  for (const tell of listeners) tell()
}
function keep(remember: boolean) {
  try {
    localStorage.removeItem(key)
    sessionStorage.removeItem(key)
    if (session) (remember ? localStorage : sessionStorage).setItem(key, JSON.stringify(session))
  } catch {
    /* As above. */
  }
}
const remembered = () => {
  try {
    return !!localStorage.getItem(key)
  } catch {
    return false
  }
}
export const current = () => account
export const useAccount = () =>
  useSyncExternalStore(
    (tell) => {
      listeners.add(tell)
      return () => listeners.delete(tell)
    },
    () => account,
  )
export function signOut() {
  session = null
  token = ''
  expires = 0
  verified = false
  keep(false)
  changed()
}

const reasons: Record<string, string> = {
  EMAIL_EXISTS: 'This email already has an account. Sign in instead.',
  INVALID_LOGIN_CREDENTIALS: 'The email or password is wrong.',
  INVALID_PASSWORD: 'The email or password is wrong.',
  EMAIL_NOT_FOUND: 'The email or password is wrong.',
  INVALID_EMAIL: 'Check the email address.',
  WEAK_PASSWORD: 'Choose a password with at least 6 characters.',
  PASSWORD_DOES_NOT_MEET_REQUIREMENTS: 'Choose a longer password with letters and numbers.',
  USER_DISABLED: 'This account was turned off.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many tries. Wait a few minutes.',
  OPERATION_NOT_ALLOWED: 'New accounts are turned off for this site.',
  ADMIN_ONLY_OPERATION: 'New accounts are turned off for this site.',
  CREDENTIAL_TOO_OLD_LOGIN_AGAIN: 'Sign out, sign in again and retry.',
}
/** The server refused, as opposed to not being reachable. */
export class Refused extends Error {}
async function auth(method: string, body: object) {
  const response = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:' + method + '?key=' + encodeURIComponent(config.apiKey), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  }).catch(() => {
    throw Error('Can’t connect. Check your internet connection.')
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Refused(reasons[String(data.error?.message).split(' ')[0]] || 'That didn’t work. Try again in a moment.')
  return data
}
/** The site reads its own token only to show the right screen. The database checks the real one. */
function accept(id: string, seconds: number) {
  token = id
  expires = Date.now() + (seconds - 120) * 1000
  try {
    verified = !!JSON.parse(atob(id.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).email_verified
  } catch {
    verified = false
  }
}
export async function signIn(email: string, password: string, { create = false, remember = true } = {}) {
  const data = await auth(create ? 'signUp' : 'signInWithPassword', { email: email.trim(), password, returnSecureToken: true })
  session = { uid: data.localId, email: data.email, refresh: data.refreshToken }
  accept(data.idToken, Number(data.expiresIn) || 3600)
  keep(remember)
  changed()
}
let renewing: Promise<string> | undefined
/** A token for the database, renewed when it is about to end. Empty when nobody is signed in. */
export function idToken(fresh = false): Promise<string> {
  if (!session) return Promise.resolve('')
  if (token && !fresh && Date.now() < expires) return Promise.resolve(token)
  return (renewing ??= renew().finally(() => (renewing = undefined)))
}
async function renew() {
  const from = session!
  const response = await fetch('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(config.apiKey), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: from.refresh }),
    signal: AbortSignal.timeout(12000),
  })
  // Someone signed out, or in as someone else, while this was under way.
  if (session !== from) return idToken()
  if (response.status === 400) {
    signOut()
    throw new Refused('Your sign-in ended. Sign in again.')
  }
  if (!response.ok) throw Error('Can’t reach the sign-in service.')
  const data = await response.json()
  session = { ...from, refresh: data.refresh_token || from.refresh }
  accept(data.id_token, Number(data.expires_in) || 3600)
  keep(remembered())
  changed()
  return token
}
export const sendConfirmation = async () => auth('sendOobCode', { requestType: 'VERIFY_EMAIL', idToken: await idToken() })
/** Always answers the same way, so nobody can test which addresses have accounts. */
export const sendReset = (email: string) =>
  auth('sendOobCode', { requestType: 'PASSWORD_RESET', email: email.trim() }).catch((e) => {
    if (!(e instanceof Refused)) throw e
  })
export async function deleteAccount() {
  await auth('delete', { idToken: await idToken() })
  signOut()
}
