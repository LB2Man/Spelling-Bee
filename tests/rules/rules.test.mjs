// Every permission in firestore.rules, tried by the people who should and should not have it.
import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { start, clear, token, root, ownerUid } from './emulator.mjs'

let emulator
before(async () => { emulator = await start() })
after(() => emulator?.stop())
beforeEach(clear)

const value = (v) => v instanceof Date ? { timestampValue: v.toISOString() } : typeof v === 'boolean' ? { booleanValue: v }
  : Array.isArray(v) ? { arrayValue: { values: v.map(value) } } : typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v }
const fields = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, value(v)]))
const as = (uid, claims) => ({ 'content-type': 'application/json', ...(uid ? { authorization: 'Bearer ' + (uid === 'admin' ? 'owner' : token(uid, claims)) } : {}) })
const name = (path) => root.slice(root.indexOf('projects/')) + '/' + path
/** Writes the way the site does: one commit, with the time set by the server. */
async function write(uid, path, data, { times = [], mask, claims, exists } = {}) {
  const item = { update: { name: name(path), fields: fields(data) }, updateTransforms: times.map((fieldPath) => ({ fieldPath, setToServerValue: 'REQUEST_TIME' })) }
  if (mask) item.updateMask = { fieldPaths: mask }
  if (exists !== undefined) item.currentDocument = { exists }
  const r = await fetch(root + ':commit', { method: 'POST', headers: as(uid, claims), body: JSON.stringify({ writes: [item] }) })
  await r.text()
  return r.status
}
const read = async (uid, path) => { const r = await fetch(root + '/' + path, { headers: as(uid) }); await r.text(); return r.status }
const remove = async (uid, path) => { const r = await fetch(root + '/' + path, { method: 'DELETE', headers: as(uid) }); await r.text(); return r.status }
const mine = async (uid, dm) => {
  const r = await fetch(root + ':runQuery', { method: 'POST', headers: as(uid), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'campaigns' }], where: { fieldFilter: { field: { fieldPath: 'dm' }, op: 'EQUAL', value: value(dm) } } } }) })
  await r.text()
  return r.status
}
const yes = (status, why) => assert.equal(status, 200, why)
const no = (status, why) => assert.equal(status, 403, why)

const spell = { data: '{"spell":{},"hidden":false}' }, A = 'dm-a_abcdefghij12', B = 'dm-b_abcdefghij12', code = 'abcd1234abcd1234'
const later = () => new Date(Date.now() + 864e5), camp = (dm) => ({ name: 'Honey Coast', dm, dmName: 'Mira', closed: false })
const request = (uid) => ({ name: 'Mira', email: uid + '@example.com', campaign: 'Honey Coast', reason: 'A weekly game', status: 'pending' })
const join = (uid, campaign, given = code) => write(uid, `campaigns/${campaign}/members/${uid}`, { name: String(uid), code: given }, { times: ['joined'] })
/** Two approved DMs, each with a campaign, an invite, one player, a spell, a draft and a note. */
async function world() {
  await Promise.all([['dm-a', A, 'ann'], ['dm-b', B, 'bob']].flatMap(([dm, c, player]) => [
    write('admin', 'dms/' + dm, { name: 'Mira', email: dm + '@example.com' }, { times: ['since'] }),
    write('admin', 'campaigns/' + c, camp(dm), { times: ['created'] }),
    write('admin', `campaigns/${c}/invites/current`, { code, until: later() }),
    write('admin', `campaigns/${c}/members/${player}`, { name: player, code }, { times: ['joined'] }),
    write('admin', `campaigns/${c}/spells/fireball`, spell),
    write('admin', `campaigns/${c}/drafts/fireball`, spell),
    write('admin', `campaigns/${c}/notes/plan`, { text: 'The queen is a doppelganger.' }),
  ]))
}

test('the standard library stays public, and only the owner changes it', async () => {
  yes(await write(ownerUid, 'spellChanges/fireball', spell))
  yes(await read(null, 'spellChanges/fireball'))
  yes(await read(null, 'spellChanges'))
  await world()
  for (const uid of [null, 'ann', 'dm-a']) {
    no(await write(uid, 'spellChanges/fireball', spell), uid)
    no(await remove(uid, 'spellChanges/fireball'), uid)
  }
  no(await write(ownerUid, 'spellChanges/fireball', { data: 'x', extra: 'y' }), 'unknown field')
  no(await write(ownerUid, 'spellChanges/fireball', { data: 'x'.repeat(100000) }), 'too large')
  yes(await remove(ownerUid, 'spellChanges/fireball'))
})

test('the owner’s drafts and history are private', async () => {
  yes(await write(ownerUid, 'spellDrafts/fireball', spell))
  const entry = { spell: 'fireball', name: 'Fireball', action: 'published', data: 'x', by: ownerUid }
  yes(await write(ownerUid, 'spellHistory/one', entry, { times: ['at'] }))
  await world()
  for (const uid of [null, 'ann', 'dm-a']) for (const path of ['spellDrafts/fireball', 'spellDrafts', 'spellHistory/one', 'spellHistory']) no(await read(uid, path), uid + ' ' + path)
  no(await write('dm-a', 'spellHistory/two', { ...entry, by: 'dm-a' }, { times: ['at'] }))
  no(await write(ownerUid, 'spellHistory/one', { ...entry, name: 'Changed' }, { times: ['at'] }), 'history cannot be rewritten')
})

test('a DM request needs a confirmed address and tells the truth', async () => {
  no(await write(null, 'dmRequests/zed', request('zed'), { times: ['at'] }))
  no(await write('zed', 'dmRequests/zed', request('zed'), { times: ['at'], claims: { email_verified: false } }), 'unconfirmed')
  no(await write('zed', 'dmRequests/zed', { ...request('zed'), email: 'owner@example.com' }, { times: ['at'] }), 'someone else’s address')
  no(await write('zed', 'dmRequests/zed', { ...request('zed'), status: 'approved' }, { times: ['at'] }), 'approving yourself')
  no(await write('zed', 'dmRequests/ann', request('zed'), { times: ['at'] }), 'for someone else')
  no(await write('zed', 'dmRequests/zed', { ...request('zed'), reason: 'x'.repeat(501) }, { times: ['at'] }), 'too long')
  yes(await write('zed', 'dmRequests/zed', request('zed'), { times: ['at'] }))
  yes(await read('zed', 'dmRequests/zed'))
  no(await read('ann', 'dmRequests/zed'))
  no(await read('zed', 'dmRequests'))
  yes(await read(ownerUid, 'dmRequests'))
  no(await write('zed', 'dmRequests/zed', { status: 'approved' }, { mask: ['status'] }))
  yes(await write(ownerUid, 'dmRequests/zed', { status: 'rejected' }, { mask: ['status'] }))
  no(await write(ownerUid, 'dmRequests/zed', { name: 'Someone' }, { mask: ['name'] }), 'the owner only decides')
  yes(await remove('zed', 'dmRequests/zed'))
})

test('a revoked request cannot be cleared by its writer', async () => {
  await write('admin', 'dmRequests/zed', { ...request('zed'), status: 'revoked' }, { times: ['at'] })
  no(await remove('zed', 'dmRequests/zed'))
  no(await write('zed', 'dmRequests/zed', request('zed'), { times: ['at'] }), 'nor asked again over it')
})

test('nobody but the owner makes a DM', async () => {
  await world()
  const role = { name: 'Zed', email: 'zed@example.com' }
  for (const uid of [null, 'zed', 'dm-a']) no(await write(uid, 'dms/zed', role, { times: ['since'] }), uid)
  no(await write('dm-a', 'dms/dm-a', { name: 'Boss' }, { mask: ['name'] }))
  no(await read('ann', 'dms/dm-a'))
  no(await read('dm-a', 'dms'))
  yes(await read('dm-a', 'dms/dm-a'))
  yes(await write(ownerUid, 'dms/zed', role, { times: ['since'] }))
})

test('only an approved DM creates campaigns, under their own name', async () => {
  await world()
  const id = 'zed_abcdefghij12', times = ['created']
  no(await write('zed', 'campaigns/' + id, camp('zed'), { times }), 'not approved')
  yes(await write('dm-a', 'campaigns/dm-a_zzzzzzzzzz12', camp('dm-a'), { times }))
  yes(await write(ownerUid, 'campaigns/' + ownerUid + '_abcdefghij12', camp(ownerUid), { times }))
  no(await write('dm-a', 'campaigns/dm-a_yyyyyyyyyy12', camp('dm-b'), { times }), 'in another DM’s name')
  no(await write('dm-a', 'campaigns/dm-b_yyyyyyyyyy12', camp('dm-a'), { times }), 'under another DM’s id')
  no(await write('dm-a', 'campaigns/' + A, { dm: 'dm-b' }, { mask: ['dm'] }), 'handing it over')
  yes(await write('dm-a', 'campaigns/' + A, { name: 'New name' }, { mask: ['name'] }))
  yes(await write('dm-a', 'campaigns/' + A, { rules: 'Flanking gives +2.' }, { mask: ['rules'] }))
  no(await write('dm-a', 'campaigns/' + A, { rules: 'x'.repeat(5001) }, { mask: ['rules'] }), 'too long')
  no(await write('dm-a', 'campaigns/' + A, { closed: true }, { mask: ['closed'] }), 'closing is the owner’s')
  yes(await mine('dm-a', 'dm-a'))
  no(await mine('dm-a', 'dm-b'))
  no(await read('dm-a', 'campaigns'))
  yes(await read(ownerUid, 'campaigns'))
})

test('one campaign never reaches into another', async () => {
  await world()
  for (const uid of ['dm-a', 'ann', 'zed', null]) {
    for (const path of ['', '/spells', '/spells/fireball', '/members', '/members/bob', '/invites/current', '/drafts/fireball', '/notes/plan', '/history', '/blocked']) no(await read(uid, `campaigns/${B}${path}`), `${uid} ${path}`)
    no(await write(uid, `campaigns/${B}/spells/fireball`, spell), uid)
    no(await remove(uid, `campaigns/${B}/spells/fireball`), uid)
    no(await remove(uid, 'campaigns/' + B), uid)
    no(await remove(uid, `campaigns/${B}/members/bob`), uid)
  }
})

test('a player reads their campaign’s spells and nothing private', async () => {
  await world()
  yes(await read('ann', 'campaigns/' + A))
  yes(await read('ann', `campaigns/${A}/spells`))
  yes(await read('ann', `campaigns/${A}/members/ann`))
  for (const path of ['/drafts', '/drafts/fireball', '/notes', '/notes/plan', '/history', '/invites/current', '/members', '/blocked']) no(await read('ann', `campaigns/${A}${path}`), path)
  no(await write('ann', `campaigns/${A}/spells/fireball`, spell))
  no(await write('ann', 'campaigns/' + A, { name: 'Mine now' }, { mask: ['name'] }))
})

test('drafts and notes belong to the DM, not even to the owner', async () => {
  await world()
  for (const path of ['/drafts/fireball', '/notes/plan']) {
    yes(await read('dm-a', `campaigns/${A}${path}`))
    no(await read(ownerUid, `campaigns/${A}${path}`), path)
  }
  yes(await write('dm-a', `campaigns/${A}/notes/plan`, { text: 'New plan' }))
  no(await write('dm-a', `campaigns/${A}/notes/plan`, { text: 'x'.repeat(20001) }))
})

test('joining needs the current code', async () => {
  await world()
  no(await join('zed', A, 'wrongwrongwrong1'))
  no(await join(null, A))
  no(await write('zed', `campaigns/${A}/members/eve`, { name: 'Eve', code }, { times: ['joined'] }), 'for someone else')
  yes(await join('zed', A))
  yes(await read('zed', `campaigns/${A}/spells`))
  yes(await write('zed', `campaigns/${A}/members/zed`, { name: 'Zed' }, { mask: ['name'] }))
  no(await write('zed', `campaigns/${A}/members/zed`, { code: 'x' }, { mask: ['code'] }))
})

test('a replaced, expired or withdrawn code stops working', async () => {
  await world()
  yes(await write('dm-a', `campaigns/${A}/invites/current`, { code: 'zzzz1234zzzz1234', until: later() }))
  no(await join('zed', A))
  yes(await write('dm-a', `campaigns/${A}/invites/current`, { code, until: new Date(Date.now() - 1000) }))
  no(await join('zed', A))
  yes(await remove('dm-a', `campaigns/${A}/invites/current`))
  no(await join('zed', A))
  no(await write('dm-a', `campaigns/${A}/invites/current`, { code: '1234', until: later() }), 'a code that can be guessed')
})

test('a removed player loses access, and a blocked one cannot return', async () => {
  await world()
  yes(await write('dm-a', `campaigns/${A}/blocked/ann`, { name: 'ann' }))
  yes(await remove('dm-a', `campaigns/${A}/members/ann`))
  no(await read('ann', `campaigns/${A}/spells`))
  no(await join('ann', A))
  yes(await remove('dm-a', `campaigns/${A}/blocked/ann`))
  yes(await join('ann', A))
  yes(await remove('ann', `campaigns/${A}/members/ann`), 'leaving')
  no(await read('ann', 'campaigns/' + A))
})

test('a DM who loses approval loses control at once, and the players keep playing', async () => {
  await world()
  yes(await remove(ownerUid, 'dms/dm-a'))
  no(await write('dm-a', `campaigns/${A}/spells/fireball`, spell))
  no(await read('dm-a', `campaigns/${A}/notes/plan`))
  no(await read('dm-a', `campaigns/${A}/members`))
  no(await write('dm-a', 'campaigns/dm-a_zzzzzzzzzz12', camp('dm-a'), { times: ['created'] }))
  yes(await read('ann', `campaigns/${A}/spells`))
})

test('the owner can close a campaign, which stops it for its players', async () => {
  await world()
  yes(await write(ownerUid, 'campaigns/' + A, { closed: true }, { mask: ['closed'] }))
  no(await read('ann', `campaigns/${A}/spells`))
  no(await read('ann', 'campaigns/' + A))
  no(await join('zed', A))
  yes(await read('dm-a', 'campaigns/' + A), 'the DM still sees why')
  no(await write(ownerUid, 'campaigns/' + A, { dm: ownerUid }, { mask: ['dm'] }), 'taking it over')
})

test('campaign spells and history', async () => {
  await world()
  yes(await write('dm-a', `campaigns/${A}/spells/ice-knife`, spell))
  no(await write('dm-a', `campaigns/${A}/spells/ice-knife`, { ...spell, by: 'x' }))
  no(await write('dm-a', `campaigns/${A}/spells/Ice_Knife`, spell), 'not a spell id')
  const entry = { spell: 'ice-knife', name: 'Ice Knife', action: 'published', data: 'x', by: 'dm-a' }
  yes(await write('dm-a', `campaigns/${A}/history/one`, entry, { times: ['at'] }))
  no(await write('dm-a', `campaigns/${A}/history/two`, { ...entry, by: 'dm-b' }, { times: ['at'] }), 'signed by someone else')
  no(await write('dm-a', `campaigns/${A}/history/one`, { name: 'Changed' }, { mask: ['name'] }), 'rewritten')
})

test('a player’s campaign list is their own and gives no access', async () => {
  await world()
  yes(await write('zed', 'players/zed', { campaigns: [A, B] }))
  no(await read('ann', 'players/zed'))
  no(await write('ann', 'players/zed', { campaigns: [] }))
  no(await read('zed', 'campaigns/' + A))
})

test('a member reports a spell once', async () => {
  await world()
  const report = { campaign: A, spell: 'fireball', name: 'Fireball', reason: 'The dice are wrong', by: 'ann' }
  yes(await write('ann', 'reports/ann_fireball', report, { times: ['at'] }))
  no(await write('ann', 'reports/ann_fireball', report, { times: ['at'] }), 'again')
  no(await write('zed', 'reports/zed_fireball', { ...report, by: 'zed' }, { times: ['at'] }), 'not a member')
  no(await read('ann', 'reports/ann_fireball'))
  yes(await read(ownerUid, 'reports'))
})

test('anything not named in the rules is closed', async () => {
  for (const uid of [null, 'zed', ownerUid]) no(await write(uid, 'other/thing', { a: 'b' }), uid)
  no(await read(ownerUid, 'other/thing'))
})
