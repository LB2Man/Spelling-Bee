import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { areaShapes, average, averageDamage, effects, feet, targets } from '../src/utils/metadata.mjs'
const { spells } = JSON.parse(readFileSync('src/data/catalog.json'))
const get = (id) => spells.find((s) => s.id === id)
test('dice averages are calculated, and unclear dice stay unknown', () => {
  assert.equal(average('8d6'), 28)
  assert.equal(average('2d8 + 1d6'), 12.5)
  assert.equal(average('4d4+4'), 14)
  assert.equal(average('d10 - 1'), 4.5)
  for (const unclear of ['', undefined, '10', '2d6 or more', '1d4 / 1d6']) assert.equal(average(unclear), undefined)
  assert.equal(averageDamage(get('fireball')), 28)
  assert.equal(averageDamage(get('shield')), undefined)
})
test('spells are described by what their records say', () => {
  assert.ok(effects(get('misty-step')).includes('Teleportation'))
  assert.ok(effects(get('cure-wounds')).includes('Healing'))
  assert.deepEqual(areaShapes(get('fireball')), ['Sphere'])
  assert.deepEqual(areaShapes(get('burning-hands')), ['Cone'])
  assert.deepEqual(areaShapes(get('magic-missile')), [])
  assert.ok(targets(get('fireball')).includes('Multiple creatures'))
  assert.ok(targets(get('cure-wounds')).includes('Ally') && !targets(get('cure-wounds')).includes('Enemy'))
  assert.deepEqual(targets(get('shield')), ['Self'])
  assert.ok(targets(get('knock')).includes('Object'))
  assert.equal(feet({ range: '1 mile' }), 5280)
  assert.equal(feet({ range: 'Touch' }), undefined)
  assert.ok(spells.every((s) => effects(s).length), 'every published spell has an effect')
})
test('a changed spell keeps only the effects its own fields prove', () => {
  assert.deepEqual(effects({ ...get('fireball'), modified: true, damage: undefined, healing: true }), ['Healing'])
})
