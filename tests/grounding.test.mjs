import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { catalogReason, excused, groundedReason, quoted, unsupported } from '../src/utils/claims.mjs'
import { recommend } from '../src/utils/assistant.mjs'
import { find } from '../src/utils/finder.mjs'
import { readRequest, tableFilters, writtenIn } from '../src/utils/request.mjs'
const { spells } = JSON.parse(readFileSync('src/data/catalog.json'))
const byId = (id) => spells.find((s) => s.id === id)

test('false statements seen in live answers are caught', () => {
  for (const [id, text] of [
    ['thunder-step', 'You can teleport up to 90 feet away while pushing back nearby enemies.'],
    ['thunder-step', 'מאפשר לך להשתגר עד 90 רגל תוך גרימת נזק והרחקת אויבים סביבך.'],
    ['circle-of-death', 'Deals 8d8 necrotic damage without needing concentration or expensive materials.'],
    ['wall-of-force', 'An invisible barrier that completely blocks line of sight.'],
    ['modify-memory', 'It requires the target to be incapacitated first.'],
    ['fire-storm', 'A customized explosion that targets only the enemies you choose.'],
    ['meteor-swarm', 'It strikes four areas while letting you hit foes without harming your allies.'],
  ]) assert.ok(unsupported(text, byId(id)), id + ': ' + text)
})
test('invented numbers, types, conditions, costs and certainty are caught', () => {
  for (const [id, text] of [
    ['shatter', 'Deals 8d6 thunder damage.'], ['shatter', 'Reaches 120 feet.'], ['shatter', 'Deals cold damage to everyone.'], ['shatter', 'It leaves them stunned.'], ['shatter', 'Cast it as a bonus action.'],
    ['shatter', 'It needs no saving throw.'], ['shatter', 'Requires concentration.'], ['invisibility', 'Works without concentration.'], ['invisibility', 'עובד בלי ריכוז.'], ['revivify', 'Needs no costly components.'],
    ['mirror-image', 'Five duplicates divert attacks.'], ['suggestion', 'This is guaranteed to work.'], ['fireball', 'It never misses.'], ['misty-step', 'Reposition without making any sound.'], ['fly', 'It also grants temporary hit points.'], ['shatter', 'גורם נזק אש לכולם.'],
  ]) assert.ok(unsupported(text, byId(id)), id + ': ' + text)
})
test('supported explanations pass', () => {
  for (const [id, text, q] of [
    ['shatter', 'Deals 3d8 Thunder damage in a 10-foot sphere up to 60 ft away.'], ['shatter', 'A thunderous blast that needs no concentration.'], ['fireball', 'It can catch all 20 goblins at once.', 'surrounded by twenty goblins'],
    ['misty-step', 'Teleport up to 30 feet as a bonus action, without concentration.'], ['fear', 'Creatures drop what they hold and become frightened.'], ['thunderwave', 'It pushes creatures 10 feet away from you.'],
    ['hold-person', 'A paralyzed humanoid is wide open to critical hits.'], ['counterspell', 'As a reaction, you interrupt their magic.'], ['thunder-step', 'Teleports you up to 90 feet with one willing companion.'],
    ['minor-illusion', 'A sound distracts them without dealing any damage.'], ['healing-word', 'Restores hit points from a distance as a bonus action.'], ['cone-of-cold', 'Cold damage, not fire damage, so it works on the creature.'],
    ['aid', 'מעלה את נקודות הפגיעה המקסימליות של שלושה חברים.'], ['misty-step', 'מאפשר לך להשתגר עד 30 רגל כפעולת בונוס, בלי ריכוז.'], ['lightning-bolt', 'A line of lightning that echoes the bolt that struck you as a child.'],
  ]) assert.equal(unsupported(text, byId(id), q), '', id + ': ' + text)
})
test('a state the player described may be repeated, but not claimed as an effect', () => {
  const stuck = 'I’m grappled and can’t get away'
  assert.equal(unsupported('Teleport 30 feet away, straight out of the grapple.', byId('misty-step'), stuck), '')
  assert.equal(unsupported('Attacks against the grappled enemy gain advantage.', byId('faerie-fire'), 'Our fighter grapples enemies'), '')
  assert.equal(unsupported('Every hit on the paralyzed target is a critical hit.', { ...byId('scorching-ray'), summary: 'critical' }, 'I hold them with Hold Person'), '')
  assert.ok(unsupported('It grapples the target.', byId('misty-step'), stuck))
  assert.ok(unsupported('It leaves the enemy grappled.', byId('misty-step'), stuck))
  assert.ok(unsupported('Teleport straight out of the grapple.', byId('misty-step'), 'I want to leave'))
})
test('a sentence that was cut off is replaced', () => {
  const quote = byId('shield').summary
  assert.equal(groundedReason({ why: 'לחש זה מעניק לך תוספת משמעותית של +5 לדרג', quote }, byId('shield'), '', 'Hebrew').problem, 'cut off')
  assert.equal(groundedReason({ why: 'לחש זה מעניק לך +5 ל-AC.', quote }, byId('shield'), '', 'Hebrew').problem, '')
})
test('picks the AI has to excuse are left out when a better one exists', async () => {
  assert.ok(excused('While this spell does not remove curses, it is powerful.') && excused('למרות שזה לא יוצר אוויר ישירות, אפשר ליצור מים.'))
  assert.ok(!excused('While it lasts, you can fly.') && !excused('It does not need concentration.'))
  const rows = [['power-word-heal', 'While this spell does not remove curses, it is powerful.'], ['remove-curse', 'It ends all curses on your friend.']]
  assert.deepEqual((await recommend({ spells, question: 'remove a curse from my friend', ask: ai(rows)[1] })).ids, ['remove-curse'])
  assert.equal((await recommend({ spells, question: 'remove a curse from my friend', ask: ai(rows.slice(0, 1))[1] })).ids.length, 1)
})
test('evidence must be quoted from the spell’s own record', () => {
  assert.ok(quoted('Each creature in a 20-foot-radius Sphere', byId('fireball')))
  assert.ok(!quoted('Each creature takes acid splash forever', byId('fireball')))
  assert.ok(!quoted('', byId('fireball')) && !quoted('fire', byId('fireball')) && !quoted(undefined, byId('fireball')))
})
test('a rejected explanation is replaced by the catalog, in the right language', () => {
  const quote = byId('thunder-step').summary
  assert.equal(groundedReason({ why: 'It pushes everyone away.', quote }, byId('thunder-step'), '', 'English').reason, byId('thunder-step').summary)
  const hebrew = groundedReason({ why: 'This spell lets you teleport away.', quote }, byId('thunder-step'), '', 'Hebrew')
  assert.equal(hebrew.problem, 'language')
  assert.equal(writtenIn(hebrew.reason), 'Hebrew')
  // Catalog wording has to pass its own check, in both languages.
  for (const s of spells) for (const language of ['English', 'Hebrew']) assert.equal(unsupported(catalogReason(s, language), s), '', s.id + ' ' + language)
})

/** A pretend AI that returns fixed picks and records what it was asked. */
const ai = (rows, extra = {}) => {
  const sent = []
  return [sent, async (body) => {
    sent.push(body)
    return { kind: 'recommend', limits: [], message: '', ...extra, picks: rows.map(([id, why, quote]) => ({ index: body.options.findIndex((o) => o[0] === byId(id).name), why, quote: quote ?? byId(id).summary })) }
  }]
}
test('one request per question, with the character and limits already applied', async () => {
  const [sent, ask] = ai([['shatter', 'A thunderous blast in a 10-foot sphere.'], ['thunderwave', 'Deals 9d9 damage.']])
  const result = await recommend({ spells, question: 'level 3 wizard, big boom without fire', ask })
  assert.equal(sent.length, 1)
  assert.equal(sent[0].character, 'Wizard 3')
  assert.equal(sent[0].language, 'English')
  assert.ok(sent[0].options.every((o) => o[1] <= 2 && o[0] !== 'Fireball'))
  assert.deepEqual(result.reasons, ['A thunderous blast in a 10-foot sphere.', byId('thunderwave').summary])
  assert.equal(result.problems.length, 1)
})
test('even an unfiltered question stays well under the request limit', async () => {
  const [sent, ask] = ai([['fly', 'You gain a flying speed.']])
  await recommend({ spells, question: 'surprise me with something weird', ask })
  // The best matches only. Everything else would cost tokens without changing the answer.
  assert.ok(sent[0].options.length > 40 && sent[0].options.length <= 150)
  assert.ok(Buffer.byteLength(JSON.stringify(sent[0])) < 45000)
})
test('named spells, lists and impossible requests need no AI request', async () => {
  const ask = () => assert.fail('no AI request needed')
  for (const [question, id] of [['fireball', 'fireball'], ['What does Counterspell do?', 'counterspell'], ['tell me about misty step', 'misty-step'], ['מה עושה הלחש Fireball?', 'fireball']])
    assert.deepEqual((await recommend({ spells, question, ask })).ids, [id], question)
  assert.equal((await recommend({ spells, question: 'list wizard ritual spells', ask })).via, 'catalog')
  const none = await recommend({ spells, question: 'a 9th level spell for my level 1 wizard please', ask })
  assert.deepEqual(none.ids, [])
  assert.match(none.message, /Wizard 1 · ≤ 1 · Spell level 9/)
})
test('a quoted limit from the AI is enforced, an invented one is ignored', async () => {
  const rows = [['fireball', 'A fiery blast.'], ['sleep', 'They fall asleep.']]
  const question = 'level 5 wizard, stop the guards, keep it nonlethal'
  const real = await recommend({ spells, question, ask: ai(rows, { limits: [{ type: 'noDamage', quote: 'keep it nonlethal' }] })[1] })
  assert.deepEqual(real.ids, ['sleep'])
  assert.ok(real.filters.includes('No damage'))
  const invented = await recommend({ spells, question, ask: ai(rows, { limits: [{ type: 'noCost', quote: 'stop the guards' }] })[1] })
  assert.equal(invented.ids.length, 2)
  assert.ok(!invented.filters.includes('No costly components'))
})
test('a known character always gets suggestions, not only a question', async () => {
  const question = 'My level 9 sorcerer was struck by lightning as a child'
  const result = await recommend({ spells, question, ask: ai([], { kind: 'unclear', message: 'What do you need?' })[1] })
  assert.ok(result.ids.length)
  assert.ok(result.ids.some((id) => [].concat(byId(id).damage?.type).includes('Lightning')))
  const open = await recommend({ spells, question: 'help', ask: ai([], { kind: 'unclear', message: 'What should it do?' })[1] })
  assert.deepEqual([open.ids, open.message], [[], 'What should it do?'])
})
test('local answers follow the same character rules as AI answers', async () => {
  for (const question of ['Fighter 3 / Wizard 2, I need better defense', 'Sorcerer 3 Warlock 2, looking for damage', 'level 7 Eldritch Knight, protect me', 'לוחם 3 / אשף 2, צריך הגנה', 'level 11 warlock, big boom',
    'I’m a level 5 wizard fighting an evil cleric, big boom', 'Paladin 6 / Sorcerer 1, protect me', 'I can only cast up to 2nd level spells. I want big damage.']) {
    const allowed = new Set(readRequest(spells, question).eligible.map((s) => s.id))
    for (const ask of [undefined, async () => ({ failure: 'timeout' }), async () => ({ kind: 'recommend', picks: 'bad' })]) {
      const result = await recommend({ spells, question, ask })
      assert.equal(result.via, 'local')
      assert.ok(result.ids.every((id) => allowed.has(id)), question + ' → ' + result.ids)
    }
    assert.ok(find(spells, question).hits.every((id) => allowed.has(id)), question)
  }
})
test('DM changes decide what is allowed and what an explanation may say', async () => {
  const changed = spells.map((s) => (s.id === 'shatter' ? { ...s, level: 9, modified: true } : s)).filter((s) => s.id !== 'fireball')
  const [sent, ask] = ai([['thunderwave', 'A blast that pushes them 10 feet away.']])
  await recommend({ spells: changed, question: 'level 5 wizard who wants to push them away', ask })
  assert.ok(!sent[0].options.some((o) => ['Fireball', 'Shatter'].includes(o[0])))
})
test('further matches follow the same rules and carry no unchecked text', async () => {
  const ask = async (body) => {
    const at = (name) => body.options.findIndex((o) => o[0] === name)
    return { kind: 'recommend', limits: [{ type: 'noDamage', quote: 'keep it nonlethal' }], picks: [{ index: at('Sleep'), why: 'They fall asleep.', quote: byId('sleep').summary }], more: [at('Hold Person'), at('Fireball'), at('Sleep'), 99999, 'x'] }
  }
  const result = await recommend({ spells, question: 'level 5 wizard, stop the guards, keep it nonlethal', ask })
  assert.deepEqual(result.ids, ['sleep', 'hold-person'])
  assert.deepEqual(result.reasons, ['They fall asleep.'])
})
test('requests become library filters', () => {
  const table = (question) => tableFilters(readRequest(spells, question))
  assert.deepEqual(table('level 5 wizard, escape without concentration'), { Class: ['Wizard'], Level: ['Cantrip', '1', '2', '3'], Concentration: ['No'] })
  assert.deepEqual(table('What are the Warlock spells from the Warcraft book?'), { Class: ['Warlock'], Sourcebook: ['D&D: World of Warcraft'] })
  assert.deepEqual(table('Sorcerer 5 / Warlock 2, control a crowd').Class, ['Sorcerer', 'Warlock'])
  assert.deepEqual(table('something fun'), {})
})
