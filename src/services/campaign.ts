import config from '../data/firebase.json'
import type { Spell, Catalog } from '../types'
import { current } from './account'
import { Denied, commit, list, where, type Write } from './firestore'

export type RecordEdit = { spell: Spell; hidden: boolean; version?: string }
export type Changes = Map<string, RecordEdit>
export const local =
  location.protocol === 'file:' ||
  (['localhost', '127.0.0.1'].includes(location.hostname) && !config.projectId)
export const ready = !!(config.projectId && config.apiKey && config.ownerUid)
const key = 'bee:campaign-local-v1'
/** Where a place keeps its changed spells: the public library, or one private campaign. */
const home = (campaign = '') => (campaign ? 'campaigns/' + campaign + '/spells' : 'spellChanges')
export async function readChanges(campaign = ''): Promise<Changes> {
  if (local) return new Map(JSON.parse(localStorage.getItem(key) || '[]'))
  const out: Changes = new Map()
  if (!ready) return out
  for (const { id, version, data } of await list<{ data: string }>(home(campaign), !campaign)) {
    const item = JSON.parse(data.data)
    if (item.spell.id !== id) throw Error('Invalid record')
    out.set(id, { ...item, version })
  }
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
/** Drafts are kept apart from the published spells, where only the DM of the place can read them. */
const drafts = (campaign = '') => (campaign ? 'campaigns/' + campaign + '/drafts' : 'spellDrafts')
const past = (campaign = '') => (campaign ? 'campaigns/' + campaign + '/history' : 'spellHistory')
const localDrafts = 'bee:drafts-local-v1',
  localPast = 'bee:history-local-v1'
export type Version = { id: string; spell: string; action: 'published' | 'hidden' | 'restored'; at: string; edit?: RecordEdit; mine: boolean }
const stored = (k: string) => JSON.parse(localStorage.getItem(k) || '[]')

export async function readDrafts(campaign = ''): Promise<Changes> {
  if (local) return new Map(stored(localDrafts))
  const out: Changes = new Map()
  for (const { id, version, data } of await list<{ data: string }>(drafts(campaign))) out.set(id, { ...JSON.parse(data.data), version })
  return out
}
/** Saves or, without an edit, deletes a draft. Players never see either. */
export async function saveDraft(id: string, edit: RecordEdit | null, version?: string, campaign = ''): Promise<RecordEdit | null> {
  if (local) {
    const rows: Changes = new Map(stored(localDrafts))
    if (edit) rows.set(id, edit)
    else rows.delete(id)
    localStorage.setItem(localDrafts, JSON.stringify([...rows]))
    return edit
  }
  const data = edit ? JSON.stringify({ spell: edit.spell, hidden: edit.hidden }) : ''
  if (data.length >= 100000) throw Error('This spell is too long to save.')
  const [saved] = await commit({ path: drafts(campaign) + '/' + id, data: edit ? { data } : undefined, expect: edit ? version || false : undefined })
  return edit ? { ...edit, version: saved } : null
}
/** Newest first. */
export async function readHistory(id: string, campaign = ''): Promise<Version[]> {
  const rows: Version[] = local
    ? stored(localPast).filter((v: Version) => v.spell === id)
    : (await where<{ spell: string; action: Version['action']; data: string; at: string; by: string }>(campaign ? 'campaigns/' + campaign : '', campaign ? 'history' : 'spellHistory', 'spell', id)).map((d) => ({
        id: d.id, spell: id, action: d.data.action, at: d.data.at, mine: d.data.by === current()?.uid, edit: d.data.data ? JSON.parse(d.data.data) : undefined,
      }))
  return rows.sort((a, b) => b.at.localeCompare(a.at))
}
/** Saves one spell for everyone in a place, together with its line in the history. */
export async function publish(
  name: string,
  id: string,
  edit: RecordEdit | null,
  version?: string,
  campaign = '',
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
    const past: Version = { id: crypto.randomUUID(), spell: id, action: edit ? (edit.hidden ? 'hidden' : 'published') : 'restored', at: new Date().toISOString(), edit: edit || undefined, mine: true }
    try {
      localStorage.setItem(localPast, JSON.stringify([past, ...stored(localPast)].slice(0, 100)))
      await saveDraft(id, null)
    } catch {
      /* The spell itself is saved. */
    }
    return saved
  }
  const me = current()
  if (!me) throw Error('Sign in as DM first.')
  const data = edit ? JSON.stringify({ spell: edit.spell, hidden: edit.hidden }) : ''
  if (data.length >= 100000) throw Error('This spell is too long to save.')
  const change: Write = { path: home(campaign) + '/' + id, data: edit ? { data } : undefined, expect: version || false }
  const entry: Write = {
    path: past(campaign) + '/' + crypto.randomUUID(),
    data: { spell: id, name: name.slice(0, 200), action: edit ? (edit.hidden ? 'hidden' : 'published') : 'restored', data, by: me.uid },
    stamp: ['at'],
  }
  const [saved] = await commit(change, entry, { path: drafts(campaign) + '/' + id }).catch((e) => {
    // The standard library had no history or drafts before the security rules of version 3.1.
    if (e instanceof Denied && !campaign && me.owner) return commit(change)
    throw e
  })
  return edit ? { ...edit, version: saved } : null
}
