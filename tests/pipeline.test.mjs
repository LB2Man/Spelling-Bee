import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CANDIDATES, cleanIntent, slotLevel } from '../src/utils/intent.mjs'
import { checkedReason, plan } from '../src/utils/candidates.mjs'
import { recommend } from '../src/utils/assistant.mjs'
const { spells } = JSON.parse(readFileSync('src/data/catalog.json'))
const byId = (id) => spells.find((s) => s.id === id)
const eligible = (intent, settings = {}, question = 'help', list = spells) => plan(list, question, cleanIntent(intent), settings)
const every = (result, check) => assert.ok(result.eligible.length && result.eligible.every(check))

test('spell levels follow the character, including multiclass and subclass casters', () => {
  for (const [entry, max] of [
    [{ class: 'Wizard', level: 5 }, 3], [{ class: 'Paladin', level: 6 }, 2], [{ class: 'Paladin', level: 20 }, 5],
    [{ class: 'Warlock', level: 11 }, 6], [{ class: 'Warlock', level: 17 }, 9], [{ class: 'Bard' }, 9],
    [{ class: 'Wizard', level: 7, third: true }, 2], [{ class: 'Wizard', level: 2, third: true }, 0], [{ class: 'Wizard', level: 20, third: true }, 4],
  ]) assert.equal(slotLevel(entry), max, JSON.stringify(entry))
  every(eligible({ characters: [{ class: 'Sorcerer', level: 3 }, { class: 'Warlock', level: 2 }] }),
    (s) => (s.classes.includes('Sorcerer') && s.level <= 2) || (s.classes.includes('Warlock') && s.level <= 1))
  every(eligible({ level: 5 }), (s) => s.level <= 3)
})
test('every stated restriction is enforced in code', () => {
  for (const [intent, check] of [
    [{ maxSpellLevel: 2 }, (s) => s.level <= 2], [{ exactSpellLevel: 0 }, (s) => s.level === 0],
    [{ damage: 'required' }, (s) => s.damage], [{ damage: 'forbidden' }, (s) => !s.damage],
    [{ noConcentration: true }, (s) => !s.concentration], [{ noVerbal: true }, (s) => !s.components.verbal],
    [{ noSomatic: true }, (s) => !s.components.somatic], [{ noCostlyMaterials: true }, (s) => !s.components.cost],
    [{ noSavingThrow: true }, (s) => !s.savingThrow?.length], [{ ritual: true }, (s) => s.ritual],
    [{ castingTime: 'Reaction' }, (s) => s.castingTime === 'Reaction'], [{ avoidCastingTimes: ['Bonus Action'] }, (s) => s.castingTime !== 'Bonus Action'],
    [{ schools: ['Illusion'] }, (s) => s.school === 'Illusion'], [{ avoidSchools: ['Illusion', 'Enchantment'] }, (s) => !['Illusion', 'Enchantment'].includes(s.school)],
    [{ book: 'Tasha’s Cauldron of Everything' }, (s) => s.source === 'TCE' || 'TCE' in (s.alsoIn || {})],
  ]) every(eligible(intent), check)
  const noFire = eligible({ avoidDamageTypes: ['Fire'] }).eligible.map((s) => s.id)
  assert.ok(!noFire.includes('fireball') && noFire.includes('chromatic-orb'))
})
test('restrictions the AI missed are still caught from plain wording', () => {
  every(eligible({}, {}, 'escape without concentration'), (s) => !s.concentration)
  every(eligible({}, {}, 'I already used my bonus action'), (s) => s.castingTime !== 'Bonus Action')
  every(eligible({}, {}, 'I cannot speak'), (s) => !s.components.verbal)
  assert.ok(!eligible({}, {}, 'a big boom without fire').eligible.some((s) => s.id === 'fireball'))
})
test('form settings win over the AI', () => {
  const result = eligible({ characters: [{ class: 'Cleric', level: 9 }] }, { caster: 'Wizard', max: 2, focus: true, exclude: ['shatter'] })
  every(result, (s) => s.classes.includes('Wizard') && s.level <= 2 && !s.concentration && s.id !== 'shatter')
})
test('malformed AI output is reduced to known values', () => {
  assert.equal(cleanIntent(null), null)
  assert.equal(cleanIntent([]), null)
  const intent = cleanIntent({ kind: 'hack', characters: [{ class: 'Hacker', level: 5 }, { class: 'Bard', level: 99 }], schools: ['x'], maxSpellLevel: -4, damage: 'yes', ideas: [7, 'Fireball'], terms: 'boom', noVerbal: 'true' })
  assert.deepEqual([intent.kind, intent.characters, intent.schools, intent.maxSpellLevel, intent.damage, intent.ideas, intent.terms, intent.noVerbal],
    ['recommend', [{ class: 'Bard', level: undefined, third: false }], [], undefined, undefined, ['Fireball'], [], false])
})
test('about 30 candidates carry both the AI ideas and effect matches', () => {
  const { candidates } = eligible({ ideas: ['Enemies Abound', 'Crown of Madness', 'Ultra Nuke'], terms: ['enemy', 'charmed', 'allies'] })
  assert.equal(candidates.length, CANDIDATES)
  assert.deepEqual(candidates.slice(0, 2).map((s) => s.id), ['enemies-abound', 'crown-of-madness'])
  assert.equal(new Set(candidates).size, CANDIDATES)
  assert.equal(eligible({}, {}, 'What does Counterspell do?').candidates[0].id, 'counterspell')
})
test('a DM change decides eligibility, not the AI’s memory', () => {
  const changed = spells.filter((s) => s.id !== 'fireball').map((s) => (s.id === 'shatter' ? { ...s, level: 9, modified: true } : s))
  const ids = eligible({ ideas: ['Fireball', 'Shatter', 'Thunderwave'], maxSpellLevel: 3 }, {}, 'boom', changed).candidates.map((s) => s.id)
  assert.equal(ids[0], 'thunderwave')
  assert.ok(!ids.includes('fireball') && !ids.includes('shatter'))
})
test('reasons with unsupported numbers or a false concentration claim are removed', () => {
  const ok = (text, id, question = '') => assert.equal(checkedReason(text, byId(id), question), text)
  const bad = (text, id, question = '') => assert.equal(checkedReason(text, byId(id), question), '')
  ok('Deals 3d8 Thunder damage in a 10-foot sphere up to 60 ft away.', 'shatter')
  ok('It can hit all 20 goblins.', 'shatter', 'surrounded by twenty goblins')
  ok('A 2nd-level spell, so a level 5 wizard has it.', 'shatter', 'level 5 wizard')
  bad('Deals 8d6 Thunder damage.', 'shatter')
  bad('Reaches 120 feet.', 'shatter')
  bad('Works without concentration.', 'invisibility')
  bad('עובד בלי ריכוז.', 'invisibility')
  bad('Requires concentration.', 'shatter')
  ok('No concentration needed.', 'shatter')
  ok('Does not require concentration.', 'shatter')
})

// Fake both Gemini steps and record what the browser sends.
const server = (intent, pick) => {
  const sent = []
  return [sent, async (body) => (sent.push(body), body.step === 'understand' ? intent : pick(body))]
}
const choose = (...rows) => ({ options }) => ({ message: '', picks: rows.map(([name, reason]) => ({ index: options.findIndex((o) => o[0] === name), reason })) })

test('two calls: understand, then pick from a short rich list', async () => {
  const [sent, ask] = server({ kind: 'recommend', characters: [{ class: 'Wizard', level: 3 }], damage: 'required', ideas: ['Shatter', 'Fireball'] },
    choose(['Shatter', 'A 10-foot blast of thunder.'], ['Thunderwave', 'Deals 9d9 damage.']))
  const result = await recommend({ spells, question: 'level 3 wizard, big boom', ask })
  assert.deepEqual(sent.map((b) => b.step), ['understand', 'pick'])
  assert.equal(sent[0].options, undefined)
  assert.ok(sent[1].options.length <= CANDIDATES && !sent[1].options.some((o) => o[0] === 'Fireball'))
  assert.ok(Buffer.byteLength(JSON.stringify(sent[1])) < 40000)
  assert.deepEqual(result.ids, ['shatter', 'thunderwave'])
  assert.deepEqual(result.reasons, ['A 10-foot blast of thunder.', ''])
  assert.equal(result.via, 'ai')
  assert.ok(result.filters.includes('Wizard 3') && result.filters.includes('≤ 2'))
})
test('unclear and unrelated questions need one call and no spells', async () => {
  const [sent, ask] = server({ kind: 'unclear', message: 'Which class are you?' }, () => assert.fail('must not pick'))
  const result = await recommend({ spells, question: 'help', ask })
  assert.deepEqual([result.via, result.ids, result.message, sent.length], ['ai', [], 'Which class are you?', 1])
})
test('an impossible request says which limits left nothing', async () => {
  const [sent, ask] = server({ kind: 'recommend', characters: [{ class: 'Wizard', level: 1 }], exactSpellLevel: 9 }, () => assert.fail('must not pick'))
  const result = await recommend({ spells, question: 'level 9 spell for a level 1 wizard please', ask })
  assert.deepEqual([result.ids, sent.length], [[], 1])
  assert.match(result.message, /Spell level 9/)
})
test('a failure in either step falls back to local search and names the cause', async () => {
  for (const replies of [[{ failure: 'daily_quota' }], [{ kind: 'recommend' }, { failure: 'daily_quota' }]]) {
    const result = await recommend({ spells, question: 'I want a big boom', ask: async () => replies.shift() })
    assert.deepEqual([result.via, result.failure, result.ids[0]], ['local', 'daily_quota', 'fireball'])
  }
  // Local search after a failed second step keeps the limits the first step understood.
  const replies = [{ kind: 'recommend', maxSpellLevel: 2 }, { failure: 'timeout' }]
  const result = await recommend({ spells, question: 'I want a big boom', ask: async () => replies.shift() })
  assert.ok(result.ids.length && result.ids.every((id) => byId(id).level <= 2))
})
test('catalog lists still need no AI', async () => {
  const result = await recommend({ spells, question: 'list wizard ritual spells', ask: () => assert.fail('no AI needed') })
  assert.equal(result.via, 'catalog')
})
