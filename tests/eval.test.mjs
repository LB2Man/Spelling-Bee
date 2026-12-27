import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import tuning from './eval/cases.mjs'
import heldout from './eval/heldout.mjs'
import { broken, campaign, score } from './eval/score.mjs'
import { scenarios } from './eval/scenarios.mjs'
const { spells } = JSON.parse(readFileSync('src/data/catalog.json'))

const cases = [...tuning, ...heldout]

test('the benchmark is large, varied and consistent with the catalog', () => {
  assert.ok(tuning.length >= 175 && heldout.length >= 100)
  const asked = new Set(tuning.map((c) => c.q))
  assert.ok(!heldout.some((c) => asked.has(c.q) && !c.after), 'held-out questions must not be tuned on')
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
test('documents, campaigns, conversations, outages and injected orders behave as described', async () => {
  assert.ok(scenarios.length >= 40)
  const wrong = []
  for (const [group, name, run] of scenarios) {
    const result = await run()
    if (result !== true) wrong.push(group + ': ' + name + ' (' + result + ')')
  }
  assert.deepEqual(wrong, [])
})
