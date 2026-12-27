import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { add, calculate, d20, growthTable, hitChance, mean, model, roll, saveChance } from '../src/utils/damage.mjs'

const { spells } = JSON.parse(fs.readFileSync('src/data/catalog.json', 'utf8'))
const get = (id) => spells.find((s) => s.id === id)
const close = (a, b, text) => assert.ok(Math.abs(a - b) < 1e-9, (text || '') + ' ' + a + ' is not ' + b)
const run = (id, against, at) => calculate(model(get(id), at), against)

test('dice give exact chances', () => {
  close(roll(2, 6)[7], 6 / 36)
  close(mean(roll(8, 6)), 28)
  close(add(roll(1, 4), roll(1, 6)).reduce((a, b) => a + b), 1)
  for (const mode of ['normal', 'advantage', 'disadvantage']) close(d20(mode).reduce((a, b) => a + b), 1)
})
test('attack rolls follow the natural 1 and 20', () => {
  close(hitChance(5, 15).hit, 11 / 20)
  close(hitChance(5, 15, 'advantage').hit, 1 - (9 / 20) ** 2)
  close(hitChance(5, 15, 'disadvantage').hit, (11 / 20) ** 2)
  close(hitChance(30, 10).hit, 19 / 20)
  close(hitChance(-5, 30).hit, 1 / 20)
  close(hitChance(5, 15, 'advantage').crit, 39 / 400)
})
test('saves have no automatic result', () => {
  close(saveChance(2, 15), 8 / 20)
  close(saveChance(14, 15), 1)
  assert.equal(saveChance(-6, 15), 0)
  close(saveChance(2, 15, 'advantage'), 1 - (12 / 20) ** 2)
})
test('a save for half rounds down', () => {
  const r = run('fireball', { dc: 15, save: 2 })
  assert.deepEqual([r.min, r.max, r.dice], [8, 48, 28])
  // Half of 8d6 rounded down averages 13.75, because half of all totals are odd.
  close(r.expected, 0.6 * 28 + 0.4 * 13.75)
  close(run('sacred-flame', { dc: 15, save: 2 }, { level: 5 }).expected, 0.6 * 9)
})
test('critical hits double the dice and not the bonus', () => {
  const r = run('spiritual-weapon', { attack: 5, ac: 15, mod: 3 })
  close(r.expected, 0.5 * 7.5 + 0.05 * 12)
  assert.equal(r.critMax, 19)
  close(run('fire-bolt', { attack: 7, ac: 15 }, { level: 5 }).expected, 0.6 * 11 + 0.05 * 22)
})
test('shots, extra rolls and misses that still hurt', () => {
  close(run('magic-missile', {}).expected, 10.5)
  close(run('magic-missile', {}, { slot: 3 }).expected, 17.5)
  assert.equal(model(get('scorching-ray'), { slot: 4 }).stages[0].count, 5)
  assert.equal(model(get('eldritch-blast'), { level: 11 }).stages[0].count, 3)
  close(run('melfs-acid-arrow', { attack: -20, ac: 30 }).nothing, 0)
  const knife = run('ice-knife', { attack: 5, ac: 15, dc: 13, save: 2 })
  close(knife.expected, 0.5 * 5.5 + 0.05 * 11 + 0.5 * 7)
  // Advantage on the attack doesn't help the target's save.
  close(run('ice-knife', { attack: 5, ac: 15, dc: 13, save: 2, roll: 'advantage' }).fails, 0.5)
})
test('Resistance, Vulnerability and Immunity work per damage type', () => {
  const half = run('magic-missile', { defenses: { Force: 'resistant' } })
  // Each dart is halved on its own: 2, 3, 4, 5 become 1, 1, 2, 2.
  close(half.expected, 4.5)
  close(run('magic-missile', { defenses: { Force: 'vulnerable' } }).expected, 21)
  assert.equal(run('magic-missile', { defenses: { Force: 'immune' } }).max, 0)
  const strike = run('flame-strike', { dc: 40, defenses: { Fire: 'immune' } })
  close(strike.expected, 17.5)
  assert.deepEqual(model(get('flame-strike')).types, ['Fire', 'Radiant'])
})
test('slots and character levels change the dice', () => {
  close(run('fireball', { dc: 40 }, { slot: 5 }).expected, 35)
  close(run('disintegrate', { dc: 40 }, { slot: 7 }).expected, 13 * 3.5 + 40)
  close(run('toll-the-dead', { dc: 40 }, { level: 11, variant: 1 }).expected, 19.5)
  assert.deepEqual(growthTable(get('fireball'), { dc: 40 }).map((r) => r.expected.toFixed(1)), ['28.0', '31.5', '35.0', '38.5', '42.0', '45.5', '49.0'])
  assert.equal(growthTable(get('fire-bolt'), {}).length, 4)
})
test('what can’t be calculated is refused or marked', () => {
  for (const id of ['prismatic-spray', 'wish', 'dimension-door', 'contact-other-plane', 'mage-armor', 'jims-magic-missile']) {
    const m = model(get(id))
    assert.ok(!m.ok && m.why.length > 15, id)
  }
  assert.equal(model(get('sorcerous-burst')).unsure, true)
  assert.match(model(get('hex')).notes.join(' '), /added to another attack/)
  assert.match(model(get('chain-lightning'), { slot: 8 }).notes.join(' '), /higher slot/)
})
test('every damage spell is calculated or refused, never broken', () => {
  for (const s of spells.filter((x) => x.damage?.dice))
    for (const at of [{}, { slot: 9, level: 20 }]) {
      const m = model(s, at)
      if (!m.ok) continue
      assert.ok(m.stages.length, s.id)
      for (let v = 0; v < Math.max(1, m.variants.length); v++) {
        const r = calculate(model(s, { ...at, variant: v }), { attack: 7, dc: 15, ac: 15, save: 2, mod: 4 })
        close(r.distribution.reduce((a, b) => a + b), 1, s.id)
        assert.ok(r.expected >= 0 && r.min <= r.max, s.id)
      }
      if (s.level && s.higherLevels && /damage/i.test(s.higherLevels) && /\d+d\d+/.test(s.higherLevels) && s.level < 9 && !['hunger-of-hadar', 'bestow-curse'].includes(s.id)) {
        const up = (slot) => calculate(model(s, { slot }), { attack: 7, dc: 15, ac: 15, save: 2 }).expected
        assert.ok(up(9) > up(s.level), s.id + ' gains nothing from a higher slot')
      }
    }
})
test('the lowest slot matches the dice in the record', () => {
  // Hand-written entries can drift from the library, so their first roll is compared with it.
  for (const s of spells.filter((x) => x.damage?.dice)) {
    const m = model(s, { level: 1 })
    if (!m.ok || ['booming-blade', 'green-flame-blade', 'investiture-of-flame'].includes(s.id)) continue
    const p = m.stages[0].parts[0].dice.replace(/ \+ \d+d\d+$/, ''),
      first = s.damage.dice.split('/')[0].trim().replace(/ \+ \d+d\d+$/, '')
    assert.equal(p, first, s.id)
  }
})
test('a DM’s version is read from its own record', () => {
  const own = { ...get('scorching-ray'), modified: true, damage: { dice: '3d6', type: 'Fire' } },
    m = model(own)
  assert.equal(m.stages[0].count, undefined)
  assert.equal(m.stages[0].parts[0].dice, '3d6')
  assert.equal(m.unsure, true)
  assert.equal(model({ ...own, damage: { dice: 'lots' } }).ok, false)
})
