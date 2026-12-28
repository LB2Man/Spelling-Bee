// Where answers come from: 2024 first, official books only, and never an invented page.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { answerRules, isRules, sources } from '../src/utils/rules.mjs'
import { books, rulings } from '../src/utils/rulings.mjs'
import { casts, distinct, insights, member, nameOf, support } from '../src/utils/party.mjs'

const read = (f) => JSON.parse(fs.readFileSync('src/data/' + f, 'utf8'))
const rules = read('rules.json'), { spells } = read('catalog.json')
const ask = (question, more = {}) => answerRules({ rules, spells, question, ...more })
const from = (a) => sources(a.parts[a.edition])
const questions = ['Can I concentrate on two spells at once?', 'How does surprise work?', 'Can Dispel Magic remove a skeleton from Animate Dead?', 'Can I cast two spells in one turn?', 'What breaks Concentration?', 'How do death saves work?', 'Can I Counterspell a Subtle Spell?', 'Can I identify a spell as it is being cast?', 'If I push someone into Spirit Guardians, does it take damage?', 'Can I cast while grappled?']

test('every ruling says where it comes from, and only Xanathar’s has a page', () => {
  for (const r of rulings) {
    assert.ok(books[r.from] && r.section && r.text && r.title, r.title)
    if (r.from === 'xge') assert.equal(r.page, 85)
    else {
      assert.equal(r.page, undefined, r.title)
      assert.match(r.at, r.from === 'now' ? /^SAC-/ : /^SA\d{3}/, r.title)
    }
  }
  assert.ok(rulings.length > 60)
})

test('every answer names its source, and every page is one we hold the text of', async () => {
  const pages = new Map(rules.map((r) => [r.edition + ':' + r.page, r]))
  for (const prefer of ['2024', '2014', 'both']) for (const q of questions) {
    const a = await ask(q, { prefer })
    if (a.sure === 'unknown') continue
    const list = from(a)
    assert.ok(list.length, q + ' has no source')
    for (const s of list) {
      assert.ok(s.edition === a.edition || s.kind === 'optional' || a.notes?.some((n) => /only the 2024 text/.test(n)), q + ' mixes editions: ' + s.book)
      assert.ok(s.book && s.section, q)
      if (s.page && /Player/.test(s.book)) assert.ok([...pages.keys()].some((k) => k === s.edition + ':' + s.page), q + ' cites page ' + s.page)
    }
  }
})

test('2024 comes first, 2014 on request, and both only when asked', async () => {
  const q = 'Can I cast Healing Word and Cure Wounds on the same turn?'
  assert.equal((await ask(q)).edition, '2024')
  assert.ok(!(await ask(q)).compare)
  assert.equal((await ask(q, { prefer: '2014' })).edition, '2014')
  assert.equal((await ask(q + ' (2014 rules)')).edition, '2014')
  assert.equal((await ask(q, { prefer: 'both' })).compare, true)
})

test('official clarifications, intent and common readings are told apart', async () => {
  assert.equal((await ask('Can Dispel Magic remove a skeleton from Animate Dead?')).sure, 'official')
  assert.equal((await ask('If I push someone into Spirit Guardians, does it take damage?')).sure, 'common')
  assert.equal((await ask('Is a glorb worth more than a blork?')).sure, 'unknown')
})

test('falls and jumps are worked out by the page, not by the AI', async () => {
  const short = async (q) => { const a = await ask(q); assert.equal(a.source, 'guide', q); return a.parts[a.edition].short }
  assert.match(await short('What happens when I fall 40 feet?'), /4d6 .*14 on average/)
  assert.match(await short('How much damage does a 500 foot fall deal?'), /20d6/)
  assert.match(await short('How far can I jump with Strength 14?'), /14 feet and High Jump up to 5 feet/)
  assert.match(await short('Can I hide behind a larger creature?'), /^Normally no/)
  assert.equal(isRules('Which spell stops falling damage?', '', spells), false)
  assert.equal(isRules('I want a spell to jump far', '', spells), false)
})

test('the AI can’t add a page or a source of its own', async () => {
  for (const [short, explanation] of [['Yes, see page 243.', 'It stands there.'], ['Yes.', 'The Dungeon Master’s Guide says so.'], ['Yes.', 'Jeremy Crawford confirmed it in Sage Advice.']]) {
    const a = await ask('How does the Help action work?', { ask: async () => ({ short, explanation, example: '', exceptions: [], uses: [0], certain: 'clear' }) })
    const part = a.parts[a.edition]
    assert.doesNotMatch(part.short + part.why, /243|Dungeon Master|Crawford/)
    assert.equal(a.source, 'passages')
    assert.ok(from(a).every((s) => /Player/.test(s.book)))
  }
})

const mira = member({ id: 'a', profile: { name: 'Mira', classes: [{ class: 'Cleric', level: 5, subclass: '' }] }, known: ['bless', 'spirit-guardians', 'hold-person'], prepared: [] })
const tor = member({ id: 'b', profile: { name: 'Tor', classes: [{ class: 'Wizard', level: 5, subclass: '' }] }, known: ['fireball', 'haste'], prepared: [] })
const rogue = (subclass = '') => member({ id: 'c', profile: { name: 'Kess', classes: [{ class: 'Rogue', level: 5, subclass }] }, known: [], prepared: [] })

test('only characters who cast are told to add spells', () => {
  assert.equal(casts(rogue(), spells), false)
  assert.equal(casts(rogue('Arcane Trickster'), spells), true)
  assert.equal(casts(mira, spells), true)
  assert.doesNotMatch(JSON.stringify(insights([mira, tor, rogue()], spells)), /Kess has no spells/)
  assert.match(JSON.stringify(insights([mira, tor, rogue('Arcane Trickster')], spells)), /Kess has no spells/)
})

test('party advice uses only spells the members have', () => {
  const party = [mira, tor, rogue()], own = new Set(party.flatMap((m) => m.known)), lines = JSON.stringify(insights(party, spells))
  assert.match(lines, /Concentration/)
  for (const s of support(party, spells)) for (const r of s.rows) assert.ok(own.has(r.id), r.name)
  assert.deepEqual(support([rogue(), rogue()], spells).flatMap((s) => s.rows), [])
  assert.equal(new Set(distinct([mira, { ...mira, id: 'z' }]).map(nameOf)).size, 2, 'two members never share one name')
})

test('an answer of the AI that admits a gap isn’t called the rules', async () => {
  const say = (short) => ask('Can I use two shields?', { ask: async () => ({ short, explanation: 'That is all there is.', example: '', exceptions: [], uses: [0], certain: 'clear' }) })
  assert.equal((await say('You can wield only one Shield at a time.')).sure, 'rules')
  for (const short of ['The rules do not explicitly forbid it.', 'There is no rule for two shields.', 'This isn’t covered, and the rules don’t mention it.']) assert.equal((await say(short)).sure, 'dm', short)
})

test('the text of a spell says how long it lasts, and a weapon rule names its page', async () => {
  const mage = await ask('Does Mage Armor last until a long rest?')
  assert.match(mage.parts[2024].quotes[0].text, /Duration: 8 hours/)
  const shield = await ask('Can I use two shields?')
  assert.match(shield.parts[2024].quotes[0].text, /only one Shield at a time/)
  assert.equal(from(await ask('How does Topple work?'))[0].note, 'Free Rules (SRD 5.2.1), page 90')
  assert.match(from(await ask('How does Inspiration work in 2014?'))[0].section, /Chapter 4/)
})
