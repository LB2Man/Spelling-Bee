import test from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'
import fs from 'node:fs'
/** Loads the site's own services with a pretend network. The rules themselves are tested in tests/rules. */
function client(fetch) {
  const loaded = {},
    config = { projectId: 'test', apiKey: 'test', ownerUid: 'dm' }
  const load = (name) => {
    if (name.endsWith('firebase.json')) return { default: config }
    if (name === 'react') return { useSyncExternalStore: () => {} }
    name = name.replace('./', '')
    if (loaded[name]) return loaded[name]
    const js = ts.transpileModule(fs.readFileSync('src/services/' + name + '.ts', 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText
    const out = (loaded[name] = {})
    new Function('exports', 'require', 'location', 'fetch', js)(out, load, new URL('https://example.org'), fetch)
    return out
  }
  return { ...load('./campaign'), ...load('./account') }
}
const stored = { name: 'x/spellChanges/fireball', updateTime: 'revision1', fields: { data: { stringValue: JSON.stringify({ spell: { id: 'fireball', name: 'Test' }, hidden: false }) } } }
const signedIn = (uid) => Response.json({ localId: uid, email: 'a@example.org', idToken: 'test-token', refreshToken: 'r', expiresIn: '3600' })

test('DM client with simulated Firestore and Auth checks account, conflicts, and logout', async () => {
  let conflict = false,
    write
  const api = client(async (url, req) => {
    if (url.includes('signInWithPassword')) return JSON.parse(req.body).password === 'right' ? signedIn('dm') : Response.json({ error: { message: 'INVALID_LOGIN_CREDENTIALS' } }, { status: 400 })
    if (url.endsWith(':commit')) {
      write = { url, req, body: JSON.parse(req.body) }
      return conflict ? Response.json({ error: { status: 'FAILED_PRECONDITION' } }, { status: 400 }) : Response.json({ writeResults: [{ updateTime: 'revision2' }, {}] })
    }
    assert.equal(req.headers.Authorization, undefined, 'the public library is read without saying who asks')
    return Response.json({ documents: [stored] })
  })
  const records = await api.readChanges()
  assert.equal(records.get('fireball').version, 'revision1')
  await assert.rejects(api.signIn('test', 'wrong'), /email or password is wrong/)
  await assert.rejects(api.publish('Test', 'fireball', null, 'revision1'), /Sign in/)
  assert.equal(write, undefined)
  await api.signIn('test', 'right')
  const saved = await api.publish('Test', 'fireball', records.get('fireball'), 'revision1')
  assert.equal(saved.version, 'revision2')
  assert.deepEqual(write.body.writes[0].currentDocument, { updateTime: 'revision1' })
  assert.match(write.body.writes[0].update.name, /\/spellChanges\/fireball$/)
  assert.match(write.body.writes[1].update.name, /\/spellHistory\//)
  assert.equal(write.req.headers.Authorization, 'Bearer test-token')
  // A new spell may not replace one that appeared meanwhile.
  await api.publish('Test', 'fireball', records.get('fireball'))
  assert.deepEqual(write.body.writes[0].currentDocument, { exists: false })
  conflict = true
  await assert.rejects(api.publish('Test', 'fireball', saved, 'revision2'), /changed elsewhere/)
  api.signOut()
  await assert.rejects(api.publish('Test', 'fireball', null, 'revision2'), /Sign in/)
})

test('the owner can still publish before the new security rules are in place', async () => {
  const writes = []
  const api = client(async (url, req) => {
    if (url.includes('signInWithPassword')) return signedIn('dm')
    const body = JSON.parse(req.body)
    writes.push(body.writes.length)
    return body.writes.length > 1 ? new Response('{}', { status: 403 }) : Response.json({ writeResults: [{ updateTime: 'revision2' }] })
  })
  await api.signIn('test', 'right')
  assert.equal((await api.publish('Test', 'fireball', { spell: { id: 'fireball' }, hidden: false }, 'revision1')).version, 'revision2')
  assert.deepEqual(writes, [2, 1])
  // A campaign never falls back, because its rules and its history arrived together.
  await assert.rejects(api.publish('Test', 'fireball', null, 'revision1', 'dm_abcdefghij12'), /access/)
  assert.deepEqual(writes, [2, 1, 2])
})
