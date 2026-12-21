import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compile, merge, modify, validate } from '../scripts/catalog.mjs'
const data = (f) => JSON.parse(readFileSync('src/data/' + f + '.json', 'utf8'))
const schools = data('schools')
const all = ['2024', '2014', 'expansions'].flatMap((k) => data('spells-' + k))
const { spells } = compile(all, data('spell-aliases'), [], {}, schools)
const find = (id) => spells.find((s) => s.id === id)
test('Baseline coverage and types', () => {
  assert.equal(all.length, 1053)
  assert.equal(spells.length, 664)
  assert.equal(new Set(spells.map((s) => s.id)).size, spells.length)
  assert.equal(spells.filter((s) => s.content === 'SRD 5.2.1').length, 339)
  assert.equal(all.filter((s) => s.content === 'SRD 5.1').length, 319)
  assert.equal(spells.filter((s) => s.content === 'Summary').length, 325)
  assert.equal(spells.filter((s) => s.content === 'Summary' && s.higherLevels).length, 159)
  assert.ok(!spells.some((x) => x.scalable && !x.higherLevels))
  for (const spell of spells) {
    validate(spell, schools)
    assert.ok(data('sources')[spell.source] && (spell.page > 0 || spell.publication), spell.name)
    assert.ok(spell.classes.length > 0 || spell.limitation, spell.name)
    if (spell.castingTime === 'Reaction') assert.ok(spell.trigger, spell.name)
    assert.doesNotMatch(JSON.stringify(spell), /undefined|\{@|\uFFFD/)
  }
})
test('Revised PHB priority, names and distinct settings', () => {
  assert.equal(find('cure-wounds').school, 'Abjuration')
  assert.match(find('cure-wounds').description, /2d8/)
  assert.equal(find('catnap').source, 'AU')
  assert.equal(find('blade-of-disaster').source, 'FRHoF')
  assert.equal(find('summon-dragon').aliases[0], 'Summon Draconic Spirit')
  assert.equal(find('befuddlement').aliases[0], 'Feeblemind')
  assert.equal(find('shining-smite').aliases[0], 'Branding Smite')
  assert.equal(find('mass-polymorph').range, '120 feet')
  assert.equal(find('mass-polymorph-azeroth').range, 'Self')
  assert.equal(find('fireball').damage.dice, '8d6')
  assert.deepEqual(find('fireball').classes, ['Sorcerer', 'Wizard'])
  assert.ok(find('absorb-elements').classes.includes('Artificer'))
  assert.ok(find('detect-magic').concentration && find('detect-magic').ritual)
  assert.equal(find('revivify').components.cost, 300)
  assert.equal(find('revivify').components.consumed, true)
})
test('Cross-reference discrepancies and PHB corrections', () => {
  assert.ok(find('astral-flood').classes.includes('Warlock'))
  assert.ok(find('buzzing-bee').concentration)
  assert.equal(find('goodberry').range, 'Self')
  assert.equal(find('power-word-heal').components.somatic, false)
  assert.equal(find('flaming-sphere').school, 'Evocation')
  assert.equal(find('otilukes-resilient-sphere').school, 'Abjuration')
  assert.equal(find('leomunds-secret-chest').duration, 'Until dispelled')
  for (const [name, roll] of [
    ['elemental', '1d8'],
    ['minor-elementals', '1d8'],
    ['fey', '1d12'],
    ['woodland-beings', 'above 4'],
  ])
    assert.ok(find('conjure-' + name).higherLevels.includes(roll))
  assert.match(find('giant-insect').statBlock, /above 4/)
  for (const name of ['animal-shapes', 'shapechange', 'polymorph', 'true-polymorph'])
    assert.match(find(name).description, /vanish if any remain/)
})
test('Deep changes, source preservation and conflicting edits', () => {
  const base = find('fireball')
  const out = modify(base, { range: '120 feet', damage: { dice: '6d6' }, dmNote: 'Test' })
  assert.equal(out.damage.type, 'Fire')
  assert.equal(out.original.damage.dice, '8d6')
  assert.match(out.description, /6d6/)
  assert.doesNotMatch(out.description, /8d6/)
  assert.equal(out.original.range, '150 feet')
  assert.equal(out.modified, true)
  assert.deepEqual(merge({ list: [1, 2], a: { b: 1 } }, { list: [3], a: { c: 2 } }), {
    list: [3],
    a: { b: 1, c: 2 },
  })
  assert.throws(() => modify(base, { components: { verbal: false } }), /reviewed description/)
  assert.throws(() => modify(base, { id: 'other' }))
  assert.throws(() => merge({}, JSON.parse('{"__proto__":{}}')))
})
test('Campaign additions, bans and input validation', () => {
  const base = find('fireball')
  const custom = { ...base, id: 'test-only', name: 'Test only' }
  const out = compile([base], {}, [custom], { fireball: { banned: true } }, schools)
  assert.equal(out.spells.length, 1)
  assert.equal(out.spells[0].id, 'test-only')
  assert.equal(out.disabled[0].id, 'fireball')
  assert.throws(() => compile([base], {}, [base], {}, schools))
  assert.throws(() => compile([base], {}, [], { missing: {} }, schools))
  assert.throws(() => validate({ ...base, level: 10 }, schools))
})
