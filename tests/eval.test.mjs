import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import cases from './eval/cases.mjs'
import { broken, campaign, score } from './eval/score.mjs'
const { spells } = JSON.parse(readFileSync('src/data/catalog.json'))

test('the benchmark is large, varied and consistent with the catalog', () => {
  assert.ok(cases.length >= 120)
  assert.ok(cases.filter((c) => c.he).length >= 10)
  assert.equal(new Set(cases.map((c) => c.id)).size, cases.length)
  for (const c of cases) {
    const active = new Map(campaign(spells, c).map((s) => [s.id, s]))
    if (c.kind === 'rec' || c.kind === 'list') assert.ok(c.good.length, c.id)
    for (const id of c.good) {
      assert.ok(active.has(id), c.id + ' expects unknown ' + id)
      assert.deepEqual(broken(active.get(id), c.must), [], c.id + ' expects ' + id)
    }
  }
})
test('scoring catches invented spells and broken rules', () => {
  const c = { id: 'x', group: 'x', kind: 'rec', good: ['shatter'], must: { notDamage: 'Fire' } }
  const row = score(c, spells, { picks: ['fireball', 'ultra-nuke', 'shatter'], pool: ['shatter'] })
  assert.equal(row.top1, false)
  assert.equal(row.top3, true)
  assert.equal(row.invented, 1)
  assert.deepEqual(row.broke, ['fireball breaks notDamage'])
  assert.deepEqual(broken(spells.find((s) => s.id === 'chromatic-orb'), c.must), [])
})
