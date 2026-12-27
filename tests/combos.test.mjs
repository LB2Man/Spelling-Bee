import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { findCombos, has, partners, plan, together } from '../src/utils/combos.mjs'
import { find } from '../src/utils/finder.mjs'
import { answer, coverage, member, partyCombos, readParty, understand, describe } from '../src/utils/party.mjs'

const { spells } = JSON.parse(fs.readFileSync('src/data/catalog.json', 'utf8'))
const get = (id) => spells.find((s) => s.id === id)
const all = (options) => findCombos(spells, { limit: 5000, ...options }).combos
const names = (options) => all(options).map((c) => c.spells.join('+'))

test('every spell named in the rules is in the library', () => {
  const source = fs.readFileSync('src/utils/combos.mjs', 'utf8') + fs.readFileSync('src/utils/party.mjs', 'utf8')
  const ids = [...source.matchAll(/ids:set\('([^']+)'\)/g)].flatMap((m) => m[1].split(' '))
  const pairs = [...source.matchAll(/^ \['([a-z-]+)','([a-z-]+)','/gm)].flatMap((m) => [m[1], m[2]])
  assert.ok(pairs.length >= 38)
  assert.deepEqual([...ids, ...pairs].filter((id) => !get(id)), [])
})
test('no combination asks one caster to concentrate twice', () => {
  for (const casters of [0, 1, 2]) for (const c of all({ casters })) {
    const [a, b] = c.spells.map(get)
    assert.ok(!(c.casters === 1 && a.concentration && b.concentration), c.id)
    assert.notEqual(a.id, b.id)
    if (casters) assert.equal(c.casters, casters)
  }
})
test('one caster means a class that has both spells', () => {
  for (const c of all({ casters: 1 })) {
    assert.ok(c.who.length, c.id)
    const [a, b] = c.spells.map(get), who = c.who[0].split(' · ')[0].replace(' (Azeroth)', '')
    for (const s of [a, b]) assert.ok([...s.classes, ...(s.settingClasses || []), ...(s.subclasses || []).map((x) => x.split(' · ')[0])].includes(who), c.id)
  }
  assert.deepEqual(together(get('armor-of-agathys'), get('eldritch-blast')), ['Warlock', 'Warlock (Azeroth)'].filter((w) => together(get('armor-of-agathys'), get('eldritch-blast')).includes(w)))
})
test('spells that undo each other are never paired', () => {
  const found = names({ casters: 2 }).concat(names({}))
  for (const bad of ['cloudkill+gust-of-wind', 'incendiary-cloud+gust-of-wind', 'web+wall-of-fire']) assert.ok(!found.includes(bad), bad)
  // Alone, thunderwave pushes enemies out of an area around the same caster. A friend's push can bring them in.
  assert.ok(!names({ casters: 1 }).includes('spirit-guardians+thunderwave'))
  assert.ok(names({ casters: 2 }).includes('spirit-guardians+thunderwave'))
})
test('well-known combinations are found from either spell', () => {
  for (const [a, b] of [['spike-growth', 'thorn-whip'], ['hold-person', 'fireball'], ['hex', 'eldritch-blast'], ['web', 'fire-bolt'], ['faerie-fire', 'scorching-ray'], ['mage-armor', 'shield'], ['bane', 'hypnotic-pattern']])
    for (const spell of [a, b]) assert.ok(names({ spell }).includes(a + '+' + b), a + '+' + b + ' from ' + spell)
  assert.ok(names({ spell: 'cloudkill', casters: 2 }).includes('cloudkill+wall-of-force'))
})
test('the order fits the casting times', () => {
  assert.deepEqual(plan(get('hex'), get('eldritch-blast'), false).order, ['Cast Hex and Eldritch Blast in the same turn.'])
  const slots = plan(get('hex'), get('scorching-ray'), false)
  assert.equal(slots.order.length, 2)
  assert.match(slots.notes[0], /only one spell cast with a slot/)
  assert.match(plan(get('mage-armor'), get('shield'), false).order.join(' '), /beforehand.*Reaction/)
  assert.equal(plan(get('web'), get('silence'), false).ok, false)
  assert.equal(plan(get('fireball'), get('fire-bolt'), false).ok, false, 'an instant leaves nothing to follow')
})
test('levels, kinds and classes narrow the list', () => {
  for (const c of all({ max: 2 })) assert.ok(c.spells.every((id) => get(id).level <= 2))
  for (const c of all({ kind: 'Creative' })) assert.equal(c.kind, 'Creative')
  const wizard = new Set(spells.filter((s) => s.classes.includes('Wizard')).map((s) => s.id))
  for (const c of all({ mine: wizard, casters: 1 })) assert.ok(c.spells.every((id) => wizard.has(id)))
})
test('a spell the DM changed is judged by its new text', () => {
  const changed = spells.map((s) => (s.id === 'hold-person' ? { ...s, modified: true, description: 'The target feels sleepy and hums a tune.' } : s))
  assert.ok(!has(changed.find((s) => s.id === 'hold-person'), 'helpless'))
  assert.ok(!findCombos(changed, { spell: 'hold-person', limit: 500 }).combos.some((c) => c.recipe.startsWith('helpless')))
  const homebrew = { ...get('hold-person'), id: 'homebrew-1', name: 'Amber Prison', source: 'Homebrew', description: 'The target makes a Wisdom saving throw or is Paralyzed for the duration.' }
  assert.ok(findCombos([...spells, homebrew], { spell: 'homebrew-1', limit: 500 }).combos.some((c) => c.spells.includes('fireball')))
})
test('no confident promises about what a DM decides', () => {
  assert.match(all({ spell: 'knock' }).find((c) => c.spells.includes('silence')).dm, /DM/)
})

const M = (id, name, cls, level, known = '', prepared = '') => member({ id, profile: { name, classes: [{ class: cls, level }] }, known: known.split(' '), prepared: prepared.split(' ') })
const party = [
  M('a', 'Mira', 'Cleric', 5, 'spirit-guardians bless hold-person silence healing-word guiding-bolt revivify sacred-flame raise-dead'),
  M('b', 'Tor', 'Wizard', 5, 'fireball web haste fly mage-armor shield misty-step thunderwave invisibility fire-bolt'),
  M('c', 'Brakk', 'Fighter', 5),
  M('d', '', 'Rogue', 5),
]
const ask = (q) => {
  const found = understand(q, party)
  return answer(party, spells, { ...found, mode: found.mode || 'ready' })
}
test('the questions from the brief', () => {
  assert.equal(understand('What works well with our Cleric?', party).about, 'a')
  assert.ok(ask('What works well with our Cleric?')[0].combos.every((c) => c.who.includes('Mira')))
  const reach = ask('How can I help our Fighter reach flying enemies?')[0].spells.map((s) => s.id)
  assert.deepEqual(reach, ['fly'], 'Misty Step moves only its caster')
  assert.ok(ask('What spell combinations can our party perform?')[0].combos.length > 5)
  assert.ok(ask('How can we protect our Rogue?')[0].spells.some((s) => s.id === 'invisibility' && s.by.includes('Tor')))
  assert.ok(ask('What can we accomplish without fighting?').every((s) => s.spells.every((r) => !get(r.id).damage)))
  assert.equal(understand('What combinations are possible using our prepared spells?', party).mode, 'ready')
  assert.equal(understand('What is the weather?', party), null)
})
test('only spells a member really has and can cast', () => {
  const [wizard] = [M('w', 'Wen', 'Wizard', 3, 'fireball web fire-bolt scorching-ray', 'web')]
  const pairs = partyCombos([wizard], spells).map((c) => c.spells.join('+'))
  assert.ok(pairs.includes('web+fire-bolt'), 'cantrips are always ready')
  assert.ok(!pairs.join().includes('scorching-ray'), 'not prepared')
  assert.ok(!partyCombos([wizard], spells, { mode: 'known' }).some((c) => c.spells.includes('fireball')), 'no level 3 slots yet')
  assert.ok(!coverage(party, spells).find((c) => c.name === 'Healing').by.includes('Tor'))
  for (const c of partyCombos(party, spells, { limit: 50 })) {
    const has = { Mira: party[0].known, Tor: party[1].known }
    if (c.casters === 2) c.spells.forEach((id, i) => assert.ok(has[c.who[i]].includes(id), c.id))
    else assert.ok(c.spells.every((id) => has[c.who[0]].includes(id)))
  }
})
test('a party never keeps a backstory, and tells Beeatrice no names', () => {
  const m = member({ id: 'x', profile: { name: 'Mira', backstory: 'secret oath', personality: 'shy', equipment: 'ring', classes: [{ class: 'Cleric', level: 5 }] } })
  assert.ok(!JSON.stringify(m).includes('secret') && !JSON.stringify(m).includes('shy'))
  assert.equal(describe(party), 'Cleric 5, Wizard 5, Fighter 5, Rogue 5')
  assert.deepEqual(readParty('not json'), [])
  assert.equal(readParty(JSON.stringify(Array(20).fill(m))).length, 8)
})

test('Beeatrice suggests partners for a spell instead of the spell itself', () => {
  const about = (q) => partners(spells, q)?.named
  assert.deepEqual(about('What goes well with Web?'), ['web'])
  assert.deepEqual(about('The wizard uses Hold Person, what do I cast?'), ['hold-person'])
  for (const q of ['Can I cast Fireball underwater?', 'Who can cast Wish?', 'How do I use Wall of Force?', 'I need a web to hold them', 'What does Haste do?'])
    assert.equal(about(q), undefined, q)
  const { hits } = find(spells, 'Our wizard keeps Spike Growth up. What do I add as a level 5 druid?', 9)
  assert.ok(hits.includes('thorn-whip'), hits.join())
  assert.ok(!hits.includes('spike-growth'))
  assert.ok(find(spells, 'Can I cast Fireball underwater?').hits.includes('fireball'))
})
