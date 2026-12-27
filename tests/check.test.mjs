import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { checkSpell, differences, duplicate } from '../src/utils/check.mjs'

const { spells } = JSON.parse(fs.readFileSync('src/data/catalog.json', 'utf8'))
const get = (id, change = {}) => ({ ...structuredClone(spells.find((s) => s.id === id)), ...change })
const fields = (s) => checkSpell(s).map((f) => f.field)
const repaired = (s) => {
  for (const f of checkSpell(s)) if (f.fix) s = { ...s, ...f.fix }
  return s
}

test('spells from the library rarely raise a remark', () => {
  const noisy = spells.filter((s) => checkSpell(s).length)
  assert.ok(noisy.length <= 16, noisy.length + ' of ' + spells.length)
})
test('changing the text without the fields is noticed, and Fix settles it', () => {
  const s = get('fireball', { description: 'Each creature in a 20-foot-radius Sphere makes a Constitution saving throw, taking 6d6 Cold damage on a failed save.', summary: 'Deal 8d6 fire damage.' })
  assert.deepEqual(fields(s), ['Damage', 'Damage type', 'Saving throw'])
  const after = repaired(s)
  assert.deepEqual(after.savingThrow, ['Constitution'])
  assert.deepEqual(after.damage.type, ['Cold'])
  assert.deepEqual(fields({ ...after, damage: { dice: '6d6', type: ['Cold'] } }), ['Quick summary'])
})
test('a new spell gets its fields from its text', () => {
  const s = { ...get('fireball'), damage: undefined, savingThrow: undefined, areaOfEffect: undefined, summary: 'Burn a foe.', description: 'One creature must make a Dexterity saving throw or take 3d10 Fire damage and be Blinded. An ally regains 2d8 hit points and gains 5 temporary hit points.' }
  const after = repaired(s)
  assert.deepEqual([after.damage, after.savingThrow, after.conditions, after.healing, after.temporaryHP], [{ dice: '3d10', type: ['Fire'] }, ['Dexterity'], ['Blinded'], true, true])
  assert.deepEqual(checkSpell(after), [])
})
test('impossible combinations', () => {
  assert.ok(fields(get('fireball', { concentration: true })).includes('Concentration'))
  assert.ok(fields(get('shield', { trigger: undefined })).includes('Trigger'))
  assert.ok(fields(get('fire-bolt', { higherLevels: 'One more die for each spell slot level.' })).includes('Higher levels'))
  assert.ok(fields(get('fireball', { classes: [], subclasses: [], settingClasses: [] })).includes('Classes'))
  assert.deepEqual(repaired(get('bless', { concentration: false, duration: 'Concentration, up to 1 minute' })).duration, '1 minute')
})
test('a bonus to saves is not a save against the spell', () => {
  assert.ok(!fields(get('fireball', { damage: undefined, savingThrow: undefined, areaOfEffect: undefined, summary: 'Help an ally.', description: 'The target has Advantage on Strength saving throws and Resistance to Fire damage for a while.' })).includes('Saving throw'))
})
test('differences name only what changed', () => {
  assert.deepEqual(differences(get('fireball'), get('fireball')), [])
  assert.deepEqual(differences(get('fireball'), get('fireball', { damage: { dice: '6d6', type: ['Fire'] }, range: '60 feet' })), [
    { name: 'Range', before: '150 feet', after: '60 feet' },
    { name: 'Damage', before: '8d6', after: '6d6' },
  ])
})
test('a duplicate is a new spell without the book it came from', () => {
  const copy = duplicate(get('fireball'), 'homebrew-1')
  assert.deepEqual([copy.id, copy.name, copy.source, copy.content, copy.page, copy.alsoIn, copy.subclasses], ['homebrew-1', 'Fireball (copy)', 'Homebrew', 'Homebrew', undefined, undefined, undefined])
  copy.classes.push('Bard')
  assert.ok(!get('fireball').classes.includes('Bard'))
})
