import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { deflateRawSync } from 'node:zlib'
import { blank, caster, importCharacter, normalize, serialize, spellNumbers } from '../src/utils/character.mjs'
import { extract } from '../src/utils/sheet.mjs'
import { chunk, clip, docxText, passages } from '../src/utils/documents.mjs'
import { recommend } from '../src/utils/assistant.mjs'
const { spells } = JSON.parse(readFileSync('src/data/catalog.json'))
const byId = new Map(spells.map((s) => [s.id, s]))
const story = 'My character was once a human who was transformed into a mechanical construct. He arrived 700 years too late to save the people he loved. He struggles with hesitation, interprets language literally and is fascinated with time. He is a level 6 Bladesinger Wizard who combines swordsmanship with magic.'

test('a fillable sheet becomes a profile the player can check', () => {
  const { character, spellIds } = extract('', { CharacterName: 'Orin', 'CLASS  LEVEL': 'Wizard 5 / Fighter 1', Race: 'Warforged', STR: '10', INT: '18', 'SpellSaveDC  27': '15', 'SpellAtkBonus 27': '+7', 'Spells 1014': 'Light', 'Spells 1015': 'Misty Step', Backstory: 'Built long ago.' }, spells)
  assert.equal(character.name, 'Orin')
  assert.deepEqual(character.classes.map((c) => [c.class, c.level]), [['Wizard', 5], ['Fighter', 1]])
  assert.equal(character.abilities.int, 18)
  assert.equal(character.saveDC, 15)
  assert.equal(character.attackBonus, 7)
  assert.deepEqual(spellIds.sort(), ['light', 'misty-step'])
})
test('labelled text and plain prose are both understood', () => {
  const { character } = extract('Name: Mira\nSpecies: Half-Elf\nClass: Cleric\nLevel: 4\nWisdom 16\n\nBackstory:\nHer village burned.\n\nEquipment: Mace', {}, spells)
  assert.deepEqual([character.name, character.species, character.classes[0].class, character.classes[0].level, character.abilities.wis, character.backstory], ['Mira', 'Half-Elf', 'Cleric', 4, 16, 'Her village burned.'])
  const prose = extract(story, {}, spells).character
  assert.deepEqual(prose.classes, [{ class: 'Wizard', level: 6, subclass: 'Bladesinger' }])
  assert.match(prose.backstory, /700 years/)
})
test('profiles survive export, and bad data is cleaned instead of stored', () => {
  const c = { ...blank('a'), name: 'Orin', classes: [{ class: 'Wizard', level: 6, subclass: 'Bladesinger' }], abilities: { int: 18 }, bookId: 'book-1' }
  const back = importCharacter(serialize(c), 'b')
  assert.equal(back.id, 'b')
  assert.equal(back.name, 'Orin')
  assert.equal(back.bookId, '', 'a spellbook link means nothing on another device')
  assert.deepEqual(spellNumbers(back), { ability: 'int', proficiency: 3, attack: 7, dc: 15 })
  const odd = normalize({ id: '<x>', name: 5, classes: [{ class: 'Hacker', level: 99 }, { class: 'Bard', level: 15 }, { class: 'Druid', level: 15 }], abilities: { str: 900 } })
  assert.deepEqual([odd.id, odd.name, odd.abilities.str], ['', '', undefined])
  assert.ok(odd.classes.reduce((n, r) => n + r.level, 0) <= 20)
  assert.throws(() => importCharacter('{"format":"spelling-bee"}', 'x'))
})
test('the active character sets the rules, and the question can still override them', async () => {
  const character = caster({ ...blank(), classes: [{ class: 'Wizard', level: 6, subclass: 'Bladesinger' }] }, spells)
  const own = await recommend({ spells, question: 'What fits my character?', character, story })
  assert.ok(own.ids.length)
  assert.ok(own.ids.every((id) => byId.get(id).level <= 3 && byId.get(id).classes.includes('Wizard')))
  assert.ok(own.ids.some((id) => ['haste', 'slow', 'shadow-blade', 'steel-wind-strike', 'booming-blade', 'animate-dead', 'tiny-servant', 'gift-of-alacrity'].includes(id)), own.ids.join())
  const other = await recommend({ spells, question: 'I am a level 3 druid, heal a friend', character, story })
  assert.ok(other.ids.every((id) => byId.get(id).level <= 2 && byId.get(id).classes.includes('Druid')))
})
test('a story leaves the device only when it is shared', async () => {
  const bodies = []
  const ask = async (body) => (bodies.push(body), { failure: 'outage' })
  const quiet = await recommend({ spells, question: 'What fits my character?', story, ask })
  assert.equal(bodies.length, 0, 'a question about the story alone is answered on the device')
  assert.ok(quiet.kept && quiet.ids.length)
  await recommend({ spells, question: 'What fits my character?', story, share: story, ask })
  assert.match(bodies[0].story, /hesitation/)
  // Even the order of the offered spells must not depend on a story the player keeps private.
  await recommend({ spells, question: 'Which spells help my character fly?', story, ask })
  await recommend({ spells, question: 'Which spells help my character fly?', ask })
  assert.deepEqual(bodies[1], bodies[2])
})
test('story links that sound like rules are not shown', async () => {
  const ask = async ({ options }) => ({ kind: 'recommend', message: '', more: [], picks: [['Haste', 'Time bends around him, as if to repay 700 lost years.'], ['Slow', 'Ticking gears fill the air around his enemies.'], ['Blur', 'It gives him a bonus to every attack.']].map(([name, link]) => ({ index: options.findIndex((o) => o[0] === name), why: byId.get(name.toLowerCase()).summary, quote: byId.get(name.toLowerCase()).summary, link })) })
  const { links } = await recommend({ spells, question: 'level 6 wizard, what fits my character?', story, share: story, ask })
  assert.deepEqual(links, [undefined, 'Ticking gears fill the air around his enemies.', undefined])
})
test('passages match the question and keep their page', () => {
  const doc = { id: 'd', name: 'lore.pdf', kind: 'pdf', added: 0, ...clip([{ page: 1, text: 'The city of Vael trades silk.\u200b It is rich.' }, { page: 2, text: 'Orin fears deep water after the shipwreck.' }, { page: 3, text: 'The market opens at dawn.' }]) }
  assert.ok(!doc.pages[0].text.includes('\u200b'))
  assert.equal(passages([doc], 'What is Orin afraid of in the water?', 1)[0].page, 2)
  assert.ok(chunk({ ...doc, pages: [{ page: 1, text: 'word '.repeat(2000) }] }).every((c) => c.text.length <= 1400))
})
test('Word files give their text, without deleted or hidden parts', async () => {
  const xml = '<w:document><w:p><w:r><w:t>Orin &amp; the bees</w:t></w:r></w:p><w:p><w:del><w:delText>secret</w:delText></w:del><w:r><w:t>Second</w:t></w:r></w:p></w:document>'
  const name = Buffer.from('word/document.xml'), data = deflateRawSync(Buffer.from(xml))
  const local = Buffer.alloc(30), central = Buffer.alloc(46), end = Buffer.alloc(22)
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(name.length, 26)
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(8, 10); central.writeUInt32LE(data.length, 20); central.writeUInt16LE(name.length, 28)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 10); end.writeUInt32LE(30 + name.length + data.length, 16)
  const zip = Buffer.concat([local, name, data, central, name, end])
  const buffer = zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.length)
  assert.equal((await docxText(buffer)).trim(), 'Orin & the bees\nSecond')
  await assert.rejects(docxText(new ArrayBuffer(40)))
})
