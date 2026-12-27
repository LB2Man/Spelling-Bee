// Private campaigns: who runs them, who plays in them, and which one this browser is playing in now.
import { current, signOut } from './account'
import { readChanges, type Changes } from './campaign'
import { Denied, commit, list, read, where, type Doc } from './firestore'

export type Campaign = { id: string; name: string; dm: string; dmName: string; closed: boolean; rules: string }
export type Member = { id: string; name: string; joined: string }
export type Invite = { code: string; until: string }
export type Request = { id: string; name: string; email: string; campaign: string; reason: string; status: 'pending' | 'approved' | 'rejected' | 'revoked'; at: string }
export type Report = { id: string; campaign: string; spell: string; name: string; reason: string; by: string; at: string }
/** The campaign being played, with its spells as they were last read. */
export type Active = { uid: string; campaign: Campaign; changes: Changes; at: number }

const uid = () => {
  const me = current()
  if (!me) throw Error('Sign in first.')
  return me.uid
}
/** Letters and digits that nobody can guess. */
export function random(length: number) {
  const letters = 'abcdefghijklmnopqrstuvwxyz0123456789'
  let out = ''
  // Bytes from 252 up would make some letters more likely than others.
  while (out.length < length) for (const n of crypto.getRandomValues(new Uint8Array(length))) if (n < 252 && out.length < length) out += letters[n % 36]
  return out
}
const campaign = (d: Doc<Omit<Campaign, 'id' | 'rules'> & { rules?: string }>): Campaign => ({ rules: '', ...d.data, id: d.id })

/* Playing */

const chosen = 'bee:campaign',
  copy = 'bee:campaign-active'
export function readActive(): Active | null {
  try {
    const saved = JSON.parse(localStorage.getItem(copy) || 'null')
    // A copy belongs to the account that was allowed to read it.
    return saved && saved.uid === current()?.uid && saved.campaign?.id === activeId() ? { ...saved, changes: new Map(saved.changes) } : null
  } catch {
    return null
  }
}
export const activeId = () => {
  try {
    return (current() && localStorage.getItem(chosen)) || ''
  } catch {
    return ''
  }
}
export function saveActive(active: Active) {
  try {
    localStorage.setItem(chosen, active.campaign.id)
    localStorage.setItem(copy, JSON.stringify({ ...active, changes: [...active.changes] }))
  } catch {
    try {
      // Too large to keep, so it loads from the campaign each time.
      localStorage.removeItem(copy)
    } catch {
      /* Storage is blocked. */
    }
  }
}
/** Back to the standard library. Nothing of the campaign stays in this browser. */
export function forgetActive() {
  try {
    localStorage.removeItem(chosen)
    localStorage.removeItem(copy)
  } catch {
    /* Nothing was stored. */
  }
}
export async function load(id: string): Promise<Active> {
  const [found, changes] = await Promise.all([read<Omit<Campaign, 'id'>>('campaigns/' + id), readChanges(id)])
  if (!found) throw new Denied('This campaign no longer exists.')
  return { uid: uid(), campaign: campaign(found), changes, at: Date.now() }
}
/** Opens a campaign, or the standard library. The page starts over, so nothing of the last one can remain. */
export async function enter(id: string) {
  if (id) saveActive(await load(id))
  else forgetActive()
  restart()
}
export function restart(message = '') {
  try {
    if (message) sessionStorage.setItem('bee:message', message)
    localStorage.removeItem('bee:filters')
  } catch {
    /* Only the message is lost. */
  }
  location.replace(location.pathname)
}
export function leftMessage() {
  try {
    const message = sessionStorage.getItem('bee:message') || ''
    sessionStorage.removeItem('bee:message')
    return message
  } catch {
    return ''
  }
}
export function leaveAccount() {
  const playing = activeId()
  forgetActive()
  signOut()
  if (playing) restart('Signed out. Showing the standard library.')
}

/** Every campaign this person plays in or runs. One they were removed from drops off the list. */
export async function mine(): Promise<Campaign[]> {
  const me = uid()
  const [own, player] = await Promise.all([where<Omit<Campaign, 'id'>>('', 'campaigns', 'dm', me), read<{ campaigns: string[] }>('players/' + me)])
  const ids = (player?.data.campaigns || []).filter((id) => !own.some((o) => o.id === id))
  const joined = await Promise.all(ids.map((id) => read<Omit<Campaign, 'id'>>('campaigns/' + id).catch((e) => { if (e instanceof Denied) return null; throw e })))
  return [...own, ...joined.flatMap((d) => d || [])].map(campaign)
}
async function listed(change: (ids: string[]) => string[]) {
  const me = uid(),
    saved = await read<{ campaigns: string[] }>('players/' + me)
  await commit({ path: 'players/' + me, data: { campaigns: change(saved?.data.campaigns || []).slice(-20) }, expect: saved?.version || false })
}
/** An invitation is a link ending in #join=campaign.code. The bare code works too. */
export function readInvite(text: string) {
  const found = text.trim().match(/([\w-]{1,128}_[a-z0-9]{12})\.([a-z0-9]{16})$/)
  return found && { campaign: found[1], code: found[2] }
}
export const inviteLink = (id: string, invite: Invite) => location.origin + location.pathname + '#join=' + id + '.' + invite.code
export async function join(id: string, code: string, name: string) {
  const me = uid()
  if (!(await read('campaigns/' + id + '/members/' + me).catch(() => null)))
    await commit({ path: 'campaigns/' + id + '/members/' + me, data: { name, code }, stamp: ['joined'], expect: false }).catch((e) => {
      throw e instanceof Denied ? new Denied('This invitation no longer works. Ask your DM for a new one.') : e
    })
  await listed((ids) => [...ids.filter((x) => x !== id), id])
}
export async function leave(id: string) {
  await commit({ path: 'campaigns/' + id + '/members/' + uid() })
  await listed((ids) => ids.filter((x) => x !== id))
}

/* Running a campaign */

export const isDM = async () => !!current()?.owner || !!(await read('dms/' + uid()))
export async function create(name: string, dmName: string): Promise<string> {
  const id = uid() + '_' + random(12)
  await commit({ path: 'campaigns/' + id, data: { name, dm: uid(), dmName, closed: false }, stamp: ['created'], expect: false })
  return id
}
export const change = (id: string, data: { name?: string; dmName?: string; rules?: string; closed?: boolean }) => commit({ path: 'campaigns/' + id, data, merge: true })
export type Details = { invite: Invite | null; members: Member[]; blocked: { id: string; name: string }[]; notes: { text: string; version: string } }
export async function details(id: string): Promise<Details> {
  const at = 'campaigns/' + id
  const [invite, members, blocked, notes] = await Promise.all([
    read<Invite>(at + '/invites/current'),
    list<Omit<Member, 'id'>>(at + '/members'),
    list<{ name: string }>(at + '/blocked'),
    read<{ text: string }>(at + '/notes/dm'),
  ])
  return {
    invite: invite && new Date(invite.data.until).getTime() > Date.now() ? invite.data : null,
    members: members.map((m) => ({ id: m.id, name: m.data.name, joined: m.data.joined })),
    blocked: blocked.map((b) => ({ id: b.id, name: b.data.name })),
    notes: { text: notes?.data.text || '', version: notes?.version || '' },
  }
}
/** A new code replaces the last one, which stops working at once. */
export async function invite(id: string): Promise<Invite> {
  const until = new Date(Date.now() + 7 * 864e5),
    code = random(16)
  await commit({ path: 'campaigns/' + id + '/invites/current', data: { code, until } })
  return { code, until: until.toISOString() }
}
export const uninvite = (id: string) => commit({ path: 'campaigns/' + id + '/invites/current' })
/** Removing someone also stops an old invitation from letting them back in. */
export const expel = (id: string, member: Member) =>
  commit({ path: 'campaigns/' + id + '/blocked/' + member.id, data: { name: member.name } }, { path: 'campaigns/' + id + '/members/' + member.id })
export const unblock = (id: string, member: string) => commit({ path: 'campaigns/' + id + '/blocked/' + member })
export async function saveNotes(id: string, text: string, version: string) {
  const path = 'campaigns/' + id + '/notes/dm'
  const [saved] = await commit({ path, data: text.trim() ? { text } : undefined, expect: version || false })
  return text.trim() ? saved : ''
}
/** Removes a campaign and everything in it. The campaign itself goes last, because it decides who may do this. */
export async function destroy(id: string) {
  const at = 'campaigns/' + id
  for (const part of ['invites', 'members', 'blocked', 'spells', 'history', 'drafts', 'notes']) {
    const paths = part === 'invites' ? ['current'] : (await list(at + '/' + part)).map((d) => d.id)
    for (let i = 0; i < paths.length; i += 100) await commit(...paths.slice(i, i + 100).map((p) => ({ path: at + '/' + part + '/' + p })))
  }
  await commit({ path: at })
}

/** Gives a campaign its own copy of what the owner changed for everyone. The shared changes stay as they are. */
export async function copyShared(id: string) {
  const [shared, own] = await Promise.all([readChanges(), readChanges(id)])
  const missing = [...shared].filter(([spell]) => !own.has(spell))
  for (let i = 0; i < missing.length; i += 50)
    await commit(...missing.slice(i, i + 50).map(([spell, edit]) => ({ path: 'campaigns/' + id + '/spells/' + spell, data: { data: JSON.stringify({ spell: edit.spell, hidden: edit.hidden }) }, expect: false as const })))
  return missing.length
}

/* Becoming a DM */

export async function myRequest(): Promise<Request | null> {
  const found = await read<Omit<Request, 'id'>>('dmRequests/' + uid())
  return found && { ...found.data, id: found.id }
}
export async function requestAccess(data: { name: string; campaign: string; reason: string }) {
  const me = current()!
  await commit({ path: 'dmRequests/' + me.uid, data: { ...data, email: me.email, status: 'pending' }, stamp: ['at'], expect: false })
}
/** What this site keeps about an account outside its campaigns. */
export async function erase() {
  const request = await myRequest()
  await commit({ path: 'players/' + uid() }, ...(request && ['pending', 'rejected'].includes(request.status) ? [{ path: 'dmRequests/' + uid() }] : []))
}
export const withdraw = (id = uid()) => commit({ path: 'dmRequests/' + id })

/* The owner */

export async function administration() {
  const [requests, dms, campaigns, reports] = await Promise.all([
    list<Omit<Request, 'id'>>('dmRequests'),
    list<{ name: string; email: string }>('dms'),
    list<Omit<Campaign, 'id'>>('campaigns'),
    list<Omit<Report, 'id'>>('reports'),
  ])
  return {
    requests: requests.map((r) => ({ ...r.data, id: r.id })),
    dms: dms.map((d) => ({ ...d.data, id: d.id })),
    campaigns: campaigns.map(campaign),
    reports: reports.map((r) => ({ ...r.data, id: r.id })),
  }
}
export const approve = (r: Request) =>
  commit({ path: 'dms/' + r.id, data: { name: r.name, email: r.email }, stamp: ['since'] }, { path: 'dmRequests/' + r.id, data: { status: 'approved' }, merge: true })
export const reject = (r: Request) => commit({ path: 'dmRequests/' + r.id, data: { status: 'rejected' }, merge: true })
export const revoke = (id: string, asked: boolean) =>
  commit({ path: 'dms/' + id }, ...(asked ? [{ path: 'dmRequests/' + id, data: { status: 'revoked' }, merge: true }] : []))
export const report = (spell: { id: string; name: string }, campaignId: string, reason: string) =>
  commit({ path: 'reports/' + uid() + '_' + spell.id, data: { campaign: campaignId, spell: spell.id, name: spell.name, reason, by: uid() }, stamp: ['at'] })
export const dismiss = (id: string) => commit({ path: 'reports/' + id })
export const removeSpell = (campaignId: string, spell: string) => commit({ path: 'campaigns/' + campaignId + '/spells/' + spell })
