import test from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'
import fs from 'node:fs'
test('DM client with simulated Firestore and Auth checks account, conflicts, and logout', async () => {
  const js = ts.transpileModule(
    fs.readFileSync('src/services/campaign.ts', 'utf8'),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText
  const api = {}
  let owner = false,
    conflict = false,
    write
  const fetch = async (url, req) => {
    if (url.includes('signInWithPassword'))
      return Response.json({
        localId: owner ? 'dm' : 'visitor',
        idToken: 'test-token',
      })
    if (req.method === 'PATCH') {
      write = { url, req }
      if (conflict) return new Response(null, { status: 409 })
      return Response.json({ updateTime: 'revision2' })
    }
    return Response.json({
      documents: [
        {
          name: 'spellChanges/fireball',
          fields: {
            data: {
              stringValue: JSON.stringify({
                spell: { id: 'fireball', name: 'Test' },
                hidden: false,
              }),
            },
          },
          updateTime: 'revision1',
        },
      ],
    })
  }
  new Function('exports', 'require', 'location', 'fetch', js)(
    api,
    () => ({ default: { projectId: 'test', apiKey: 'test', ownerUid: 'dm' } }),
    new URL('https://example.org'),
    fetch,
  )
  const records = await api.readChanges()
  assert.equal(records.get('fireball').version, 'revision1')
  await assert.rejects(api.login('test', 'test'))
  await assert.rejects(api.publish('fireball', null, 'revision1'))
  owner = true
  await api.login('test', 'test')
  const saved = await api.publish(
    'fireball',
    records.get('fireball'),
    'revision1',
  )
  assert.equal(saved.version, 'revision2')
  assert.match(write.url, /currentDocument.updateTime=revision1/)
  assert.equal(write.req.headers.Authorization, 'Bearer test-token')
  conflict = true
  await assert.rejects(api.publish('fireball', saved, 'revision2'))
  api.logout()
  await assert.rejects(api.publish('fireball', null, 'revision2'))
})
