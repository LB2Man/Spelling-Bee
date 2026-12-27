import config from '../data/firebase.json'
import type { Spell, Catalog } from '../types'

export type RecordEdit = { spell: Spell; hidden: boolean; version?: string }
export type Changes = Map<string, RecordEdit>
export const local =
  location.protocol === 'file:' ||
  (['localhost', '127.0.0.1'].includes(location.hostname) && !config.projectId)
export const ready = !!(config.projectId && config.apiKey && config.ownerUid)
const endpoint =
  'https://firestore.googleapis.com/v1/projects/' +
  config.projectId +
  '/databases/(default)/documents/spellChanges'
const key = 'bee:campaign-local-v1'
let token = ''
export function logout() {
  token = ''
}
export async function login(email: string, password: string) {
  const res = await fetch(
    'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' +
      encodeURIComponent(config.apiKey),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
      signal: AbortSignal.timeout(12000),
    },
  )
  const auth = await res.json()
  if (!res.ok || auth.localId !== config.ownerUid || !auth.idToken)
    throw Error('Sign in with the DM account for this library.')
  token = auth.idToken
}
export async function readChanges(): Promise<Changes> {
  if (local) return new Map(JSON.parse(localStorage.getItem(key) || '[]'))
  const out: Changes = new Map()
  if (!ready) return out
  let page = ''
  do {
    const response = await fetch(
      endpoint +
        '?pageSize=300' +
        (page ? '&pageToken=' + encodeURIComponent(page) : ''),
      { cache: 'no-store', signal: AbortSignal.timeout(10000) },
    )
    if (!response.ok) throw Error('Library unavailable')
    const data = await response.json()
    for (const doc of data.documents || []) {
      const item = JSON.parse(doc.fields.data.stringValue)
      if (item.spell.id !== doc.name.split('/').pop())
        throw Error('Invalid record')
      out.set(item.spell.id, { ...item, version: doc.updateTime })
    }
    page = data.nextPageToken
  } while (page)
  return out
}
const savedKey = 'bee:campaign-last-v1'
/** Keep the published rules for a visit without a connection. They are public, like the library itself. */
export function saveChanges(changes: Changes) {
  if (local) return
  try {
    localStorage.setItem(savedKey, JSON.stringify({ at: Date.now(), changes: [...changes] }))
  } catch {
    /* The library still works online. */
  }
}
export function readSaved(): { at: number; changes: Changes } | undefined {
  try {
    const { at, changes } = JSON.parse(localStorage.getItem(savedKey) || '')
    return at > 0 && Array.isArray(changes) ? { at, changes: new Map(changes) } : undefined
  } catch {
    return undefined
  }
}
export function combine(base: Catalog, edits: Changes): Catalog {
  const rows = new Map(base.spells.map((s) => [s.id, s]))
  const disabled = [...base.disabled]
  for (const [id, { hidden, spell }] of edits) {
    if (hidden) {
      rows.delete(id)
      disabled.push({ id, name: spell.name })
    } else rows.set(id, { ...spell, modified: true, original: rows.get(id) })
  }
  return { spells: [...rows.values()], disabled }
}
export async function publish(
  id: string,
  edit: RecordEdit | null,
  version?: string,
): Promise<RecordEdit | null> {
  if (!/^[a-z0-9-]{1,128}$/.test(id)) throw Error('Invalid spell ID')
  if (local) {
    const edits = await readChanges()
    if (edits.get(id)?.version !== version)
      throw Error('This spell changed elsewhere. Reload before saving.')
    const saved = edit ? { ...edit, version: crypto.randomUUID() } : null
    if (saved) edits.set(id, saved)
    else edits.delete(id)
    localStorage.setItem(key, JSON.stringify([...edits]))
    return saved
  }
  if (!ready || !token) throw Error('Sign in as DM first.')
  const condition = version
    ? 'updateTime=' + encodeURIComponent(version)
    : 'exists=false'
  const response = await fetch(
    endpoint + '/' + id + '?currentDocument.' + condition,
    {
      method: edit ? 'PATCH' : 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token,
      },
      body: edit
        ? JSON.stringify({
            fields: {
              data: {
                stringValue: JSON.stringify({
                  spell: edit.spell,
                  hidden: edit.hidden,
                }),
              },
            },
          })
        : undefined,
      signal: AbortSignal.timeout(15000),
    },
  )
  if ([401, 403].includes(response.status))
    throw Error('Access denied or session expired. Sign in again.')
  if (!response.ok)
    throw Error(
      'Could not save. The spell may have changed elsewhere. Reload and compare before retrying.',
    )
  return edit ? { ...edit, version: (await response.json()).updateTime } : null
}
