import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { buildTrio, conflict, findCombos, has, kinds, misleading, partners, plan, purposes, together } from '../src/utils/combos.mjs'
import { classics, myths, pairs, trios } from '../src/utils/combo-list.mjs'
import { find } from '../src/utils/finder.mjs'
import { answer, coverage, member, partyCombos, readParty, understand, describe } from '../src/utils/party.mjs'

const { spells } = JSON.parse(fs.readFileSync('src/data/catalog.json', 'utf8'))
const get = (id) => spells.find((s) => s.id === id)
const all = (options) => findCombos(spells, { limit: 5000, ...options }).combos
const names = (options) => all(options).map((c) => c.spells.join('+'))

test('every spell named in the rules is in the library', () => {
  const source = fs.readFileSync('src/utils/combos.mjs', 'utf8') + fs.readFileSync('src/utils/party.mjs', 'utf8')
  const ids = [...source.matchAll(/ids:set\('([^']+)'\)/g)].flatMap((m) => m[1].split(' '))
  const single = [...source.matchAll(/\bid\(([^)(]*)\)/g)].flatMap((m) => [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]))
  assert.ok(ids.length > 100 && single.length > 60 && pairs.length > 70)
  const named = [...ids, ...single, ...pairs.flatMap((p) => p.slice(0, 2)), ...trios.flatMap((t) => t.ids), ...myths.flatMap((m) => m.slice(0, 2)), ...[...classics].flatMap((c) => c.split('+'))]
  assert.deepEqual([...new Set(named)].filter((id) => !get(id)), [])
})
test('no combination asks one caster to concentrate twice', () => {
  for (const casters of [0, 1, 2]) for (const c of all({ casters })) {
    for (const n of new Set(c.by)) assert.ok(c.spells.filter((id, i) => c.by[i] === n && get(id).concentration).length <= 1, c.id)
    assert.equal(new Set(c.spells).size, c.spells.length)
    if (casters) assert.equal(c.casters, casters)
  }
})
test('one caster means a class that has all the spells', () => {
  for (const c of all({ casters: 1 })) {
    assert.ok(c.classes[0].length, c.id)
    const who = c.classes[0][0].split(' · ')[0].replace(' (Azeroth)', '')
    for (const s of c.spells.map(get)) assert.ok([...s.classes, ...(s.settingClasses || []), ...(s.subclasses || []).map((x) => x.split(' · ')[0])].includes(who), c.id)
  }
  assert.ok(together(get('armor-of-agathys'), get('eldritch-blast')).includes('Warlock'))
})
test('every combination explains itself', () => {
  for (const c of all()) {
    assert.equal(purposes[c.purpose], c.kind)
    assert.ok(kinds.includes(c.kind) && c.benefit.length > 20 && c.benefit.length < 190 && c.order.length && c.edition && c.classes.every((x) => x.length), c.id)
    assert.ok(!/undefined|null|NaN|\{\d\}|  /.test(JSON.stringify([c.benefit, c.order, c.limits, c.rules, c.weaknesses, c.dm])), c.id)
    // Rules of different editions are never mixed without saying so.
    const old = c.spells.map(get).filter((s) => s.edition === '2014')
    assert.equal(/2014/.test(c.edition), old.length > 0, c.id)
    for (const s of old) if (old.length < c.spells.length) assert.ok(c.edition.includes(s.name))
  }
})
test('each checked pair and plan really passes the checks', () => {
  for (const [a, b, purpose, who] of pairs) {
    assert.ok(purposes[purpose], a)
    assert.equal(conflict(get(a), get(b)), undefined, a + '+' + b)
    assert.ok(names({ spell: a, purpose, casters: who === 'one' ? 1 : who === 'two' ? 2 : 0 }).some((n) => [a + '+' + b, b + '+' + a].includes(n)), a + '+' + b)
  }
  const by = new Map(spells.map((s) => [s.id, s]))
  for (const t of trios) assert.ok(buildTrio(t, by), t.ids.join('+'))
  // Two concentration spells for one caster, or spells nobody has together, are refused.
  assert.equal(buildTrio({ ...trios[0], ids: ['plant-growth', 'spike-growth', 'moonbeam'] }, by), null)
  assert.equal(buildTrio({ ...trios[0], ids: ['divine-smite', 'eldritch-blast', 'shield'] }, by), null)
})
test('popular advice that the texts contradict is refused, with the reason', () => {
  const found = new Set(all().map((c) => [...c.spells].sort().join('+')))
  for (const [a, b, why] of myths) {
    assert.ok(!found.has([a, b].sort().join('+')), a + '+' + b)
    assert.ok(why.length > 20 && misleading(spells, a).some((m) => m.why === why))
  }
  assert.match(get('dissonant-whispers').description, /safest route/)
  assert.match(get('command').description, /Approach.*shortest and most direct route/s)
  assert.match(get('grease').description, /Nonflammable/)
  assert.deepEqual(get('counterspell').savingThrow, ['Constitution'])
})
test('conflicts are found in either order', () => {
  for (const [a, b, id] of [['darkness', 'moonbeam', 'dark'], ['silence', 'thunderwave', 'mute'], ['web', 'wall-of-fire', 'burn'], ['fog-cloud', 'gust-of-wind', 'wind'], ['sleet-storm', 'wall-of-fire', 'douse'], ['sanctuary', 'fireball', 'peace'], ['magic-weapon', 'elemental-weapon', 'weapon']])
    for (const [x, y] of [[a, b], [b, a]]) assert.equal(conflict(get(x), get(y))?.id, id, x + '+' + y)
  assert.equal(conflict(get('hypnotic-pattern'), get('fireball')).id, 'wake')
  assert.equal(conflict(get('darkness'), get('daylight')), undefined, 'a stronger light is not ended by Darkness')
})
test('spells with real interactions offer several ideas, and the best known comes first', () => {
  for (const id of ['spike-growth', 'web', 'hold-person', 'spirit-guardians', 'eldritch-blast', 'invisibility', 'silence', 'fireball', 'moonbeam', 'telekinesis', 'plant-growth', 'grease', 'haste', 'command', 'detect-magic', 'disguise-self', 'find-familiar', 'shield', 'fly', 'cloudkill'])
    assert.ok(all({ spell: id }).length >= 3, id + ' ' + all({ spell: id }).length)
  assert.equal(all({ spell: 'spike-growth' })[0].name, 'Spike Growth + Thorn Whip')
  assert.equal(all({ spell: 'hex' })[0].name, 'Hex + Eldritch Blast')
  for (const purpose of Object.keys(purposes)) assert.ok(all({ purpose }).length >= 5, purpose)
  assert.ok(all({ count: 3 }).every((c) => c.spells.length === 3) && all({ count: 3 }).length === trios.length)
})
test('interchangeable spells share one card, and none is lost', () => {
  const single = (c) => !['pair', 'trio'].includes(c.recipe)
  for (const id of ['web', 'hold-person', 'fireball', 'cloudkill', 'fire-bolt', 'spike-growth']) {
    const { combos, total } = findCombos(spells, { spell: id, each: 2, limit: 500 })
    assert.equal(total, combos.length)
    assert.ok(total <= 20, id + ' ' + total)
    const shown = combos.flatMap((c) => [c, ...(c.also || [])]).map((c) => c.id)
    assert.equal(new Set(shown).size, shown.length)
    assert.deepEqual(shown.sort(), all({ spell: id }).map((c) => c.id).sort())
    for (const c of combos) for (const x of c.also || []) assert.ok(x.recipe === c.recipe && x.spells.indexOf(id) === c.spells.indexOf(id), x.id)
  }
  assert.ok(findCombos(spells, { spell: 'spike-growth', each: 2 }).combos.some((c) => c.spells.includes('telekinesis')))
  // Without a spell, every rule counts once. This is the number the documents give.
  const ideas = findCombos(spells, { each: 1, limit: 500 })
  assert.equal(ideas.total, new Set(ideas.combos.filter(single).map((c) => c.recipe)).size + pairs.length + trios.length)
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

test('a combination that needs a class feature says so on its face', () => {
  const pushes = all({}).filter((c) => c.recipe === 'push' && c.spells[1] === 'eldritch-blast')
  assert.ok(pushes.length && pushes.every((c) => /^With Repelling Blast: /.test(c.benefit)))
})
