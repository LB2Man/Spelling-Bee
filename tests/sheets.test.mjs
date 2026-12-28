// Character sheets and stories in different layouts, read the way the site reads them. The files are made up
// for this test: fillable sheets, flattened boxes, labels, tables, columns, prose and Hebrew.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { clip, docxText, pdfPages } from '../src/utils/documents.mjs'
import { abilities, spellNumbers, summary } from '../src/utils/character.mjs'
import { readBoxes } from '../src/utils/boxes.mjs'
import { extract } from '../src/utils/sheet.mjs'
const { spells } = JSON.parse(readFileSync('src/data/catalog.json'))
const file = (name) => new Uint8Array(readFileSync('tests/fixtures/sheets/' + name))
const open = (name) => getDocument({ data: file(name), verbosity: 0, isEvalSupported: false }).promise
async function read(name) {
  if (name.endsWith('.docx')) return { ...clip([{ page: 0, text: await docxText(file(name).buffer) }]), fields: {} }
  const { pages, fields } = await pdfPages(await open(name))
  return { ...clip(pages), fields }
}
const sheets = {
  'official-2014.pdf': { name: 'Mira Vell', species: 'High Elf', who: 'Wizard 5 / Cleric 1', scores: '8 14 13 18 12 10', dc: 15, attack: 7, spells: 'fire-bolt light shield misty-step fireball', backstory: /lighthouse keepers/ },
  'app-export.pdf': { name: 'Bram Oakhand', species: 'Firbolg', who: 'Circle of the Moon Druid 7', scores: '12 13 15 9 18 11', dc: 15, attack: 7, spells: 'shillelagh entangle moonbeam call-lightning', backstory: /rivers turned black/ },
  'fields-2024.pdf': { name: 'Tolu', species: 'Dragonborn', who: 'Oath of the Ancients Paladin 9', scores: '18 10 14 8 12 16', dc: 15, attack: 7 },
  'flat-boxes.pdf': { name: 'Sable Quickfinger', species: 'Tiefling', who: 'College of Glamour Bard 8', scores: '8 14 12 10 13 20', dc: 17, attack: 9, spells: 'vicious-mockery charm-person suggestion hypnotic-pattern' },
  'plain-labels.pdf': { name: 'Kerris Dawnmantle', species: 'Half-Elf', who: 'Hexblade Warlock 7', scores: '8 14 14 10 11 18', dc: 15, attack: 7, spells: 'hex shield misty-step hypnotic-pattern', backstory: /drowned chapel[\s\S]*moon is thin/ },
  'printed-tables.pdf': { name: 'Juniper Ash', species: 'Wood Elf', who: 'Gloom Stalker Ranger 5 / Rogue 2', scores: '10 18 13 11 16 8', dc: 14, attack: 6, spells: 'hunters-mark goodberry pass-without-trace', backstory: /nine winters/ },
  'word-tables.docx': { name: 'Juniper Ash', species: 'Wood Elf', who: 'Gloom Stalker Ranger 5 / Rogue 2', scores: '10 18 13 11 16 8', dc: 14, attack: 6, spells: 'hunters-mark goodberry pass-without-trace', backstory: /nine winters/ },
  'word-headings.docx': { name: 'Tamsin Reed', species: 'Halfling', who: 'Light Domain Cleric 11', scores: '9 12 14 10 20 13', backstory: /temple burned/ },
  'word-hebrew.docx': { name: 'נועם', species: 'Elf', who: 'Wizard 6', scores: '8 14 13 18 12 10', backstory: /סופת שלגים/ },
  'printed-hebrew.pdf': { name: 'נועם', species: 'Elf', who: 'Wizard 6', scores: '8 14 13 18 12 10', backstory: /סופת שלגים/ },
  'story-columns.pdf': { name: 'Ondrel Vash', who: 'Sorcerer 6', backstory: /clockmaker[\s\S]*brass rib/ },
}
for (const [name, want] of Object.entries(sheets))
  test('reads ' + name, async () => {
    const { pages, fields } = await read(name)
    const { character: c, spellIds } = extract(pages.map((p) => p.text).join('\n\n'), fields, spells)
    const numbers = spellNumbers(c)
    const got = { name: c.name, species: c.species, who: summary(c), scores: abilities.map((a) => c.abilities[a] ?? '-').join(' '), dc: numbers.dc, attack: numbers.attack, spells: spellIds.sort().join(' ') }
    const { backstory, ...rest } = want
    const expected = { ...rest, ...(want.spells && { spells: want.spells.split(' ').sort().join(' ') }) }
    assert.deepEqual(Object.fromEntries(Object.keys(expected).map((k) => [k, got[k]])), expected)
    if (backstory) assert.match(c.backstory, backstory)
  })
test('a story about other people doesn’t make up a character', async () => {
  const { pages } = await read('word-story.docx')
  const { character } = extract(pages[0].text, {}, spells)
  assert.equal(summary(character), '')
  assert.equal(character.name, '')
  assert.match(character.backstory, /talked to storms/)
})
test('a scan has no text and a locked file says so', async () => {
  assert.equal((await read('scan.pdf')).pages.length, 0)
  await assert.rejects(open('locked.pdf'), { name: 'PasswordException' })
})
test('a printed sheet is read by position, and an empty one gives nothing', () => {
  // Boxes the way the official sheets print them: the label under its value, abilities in a column of their own.
  const at = (str, x, y, w = str.length * 5) => ({ str, width: w, height: 8, transform: [8, 0, 0, 8, x, y], hasEOL: true })
  const labels = [at('character', 30, 700, 38), at('N', 70, 700, 5), at('ame', 75, 700, 14), at('class & level', 270, 722), at('Player Name', 480, 722), at('race', 270, 696), at('Acrobatics (Dex)', 130, 480), at('Spell Save DC', 330, 90), at('Spellcasting Ability', 200, 90),
    ...['Strength', 'Dexterity', 'Constitution', 'Intelligence', 'Wisdom', 'Charisma'].map((t, i) => at(t, 40, 640 - i * 72))]
  const box = (values) => extract(values.map((i) => i.str).join('\n'), readBoxes([[...values, ...labels].reverse()]), spells)
  const scores = [8, 14, 13, 18, 12, 10].flatMap((n, i) => [at(String(n), 55, 595 - i * 72), at((n < 10 ? '−' : '+') + Math.abs(Math.floor((n - 10) / 2)), 50, 618 - i * 72), at('+5', 110, 618 - i * 72)])
  const { character: c, spellIds } = box([at('Ilsa Thorn', 30, 712), at('Wizard', 270, 732, 32), at('5', 302, 732, 5), at('Gnome', 270, 706), at('INT', 210, 102), at('15', 340, 102), at('Light', 40, 60), ...scores])
  assert.deepEqual([c.name, c.species, summary(c), c.saveDC, c.spellAbility, abilities.map((a) => c.abilities[a]).join(' '), spellIds.join()], ['Ilsa Thorn', 'Gnome', 'Wizard 5', 15, 'int', '8 14 13 18 12 10', 'light'])
  assert.deepEqual(readBoxes([labels]), {})
  const { character: empty } = extract('ATK BONUS DAMAGE/TYPE\nNAME\nCLASS & LEVEL PLAYER NAME\nRACE\nAcrobatics (Dex)\nARMOR\nPERSONALITY TRAITS\nARMOR\nEQUIPMENT\nCOINS', {}, spells)
  assert.deepEqual([empty.name, empty.species, summary(empty), empty.personality, empty.equipment, empty.backstory], ['', '', '', '', '', ''])
})
test('a ready-made character in the style of a stat block', () => {
  const { character: c } = extract('High Elf Traits\nTrance. You don’t sleep.\nElf Wizard 5\nMedium humanoid (high elf), lawful good\nSTR DEX CON\n10 (+0) 16 (+3) 12 ( +1)\nINT WIS CHA\n18 (+4) 13 (+1) 8 ( − 1)\nSpell Save DC: 15', {}, spells)
  assert.deepEqual([c.name, c.species, summary(c), abilities.map((a) => c.abilities[a]).join(' '), c.saveDC], ['', 'High Elf', 'Wizard 5', '10 16 12 18 13 8', 15])
})
test('fields in other styles', () => {
  const { character: c, spellIds } = extract('', { Class: 'Cleric', Subclass: 'Life Domain', Level: '5', WIS_Score: '18', WIS_Mod: '+4', Spell_DC: '15', Spell_Attack: '+7', Spell_Ability: 'Wisdom', Spell1_Name: 'Light', Spell1_Notes: 'Aid the party' }, spells)
  assert.deepEqual([summary(c), c.abilities.wis, c.saveDC, c.attackBonus, c.spellAbility, spellIds.join()], ['Life Domain Cleric 5', 18, 15, 7, 'wis', 'light'])
  // The modifier in the big box and the score in the small one.
  const { character: d } = extract('', { ClassLevel: 'Lvl 7 Wizard', STR: '-1', STRmod: '8', INT: '+4', INTmod: '18' }, spells)
  assert.deepEqual([summary(d), d.abilities.str, d.abilities.int], ['Wizard 7', 8, 18])
})
test('pasted sheets and stories are read too', () => {
  const read = (text) => {
    const { character: c, spellIds } = extract(clip([{ page: 0, text }]).pages[0].text, {}, spells)
    return [c.name, c.species, summary(c), abilities.map((a) => c.abilities[a] ?? '-').join(' '), spellIds.sort().join(' ')]
  }
  const none = '- - - - - -'
  assert.deepEqual(read('# Ilyra Moonwhisper\n\n**Race:** Drow  \n**Class:** Sorcerer 9 (Shadow Magic)\n\n| STR | DEX | CON | INT | WIS | CHA |\n|---|---|---|---|---|---|\n| 8 (-1) | 16 (+3) | 14 (+2) | 10 (+0) | 12 (+1) | 19 (+4) |\n\n## Spells\n- Darkness\n- Shield'), ['Ilyra Moonwhisper', 'Drow', 'Sorcerer 9', '8 16 14 10 12 19', 'darkness shield'])
  assert.deepEqual(read('Pip | Halfling Rogue (Arcane Trickster) 8\nSTR 8 DEX 18 CON 12 INT 14 WIS 10 CHA 13\nCantrips: Mage Hand\nSpells: Silent Image, Invisibility').slice(1), ['Halfling', 'Arcane Trickster Rogue 8', '8 18 12 14 10 13', 'invisibility mage-hand silent-image'])
  assert.deepEqual(read('Kaelen Stormborn is a 5th-level half-orc barbarian who grew up at sea. He hates magic but his sister, a wizard, taught him to read.'), ['Kaelen Stormborn', 'Half-Orc', 'Barbarian 5', none, ''])
  assert.deepEqual(read('קוראים לי דנה ואני דרואידית רמה 5. גדלתי ביער ואיבדתי את המשפחה שלי בשריפה.'), ['דנה', '', 'Druid 5', none, ''])
  assert.deepEqual(read('The kingdom of Vael has three rulers. Queen Sera is a level 15 paladin. Her brother is an evil warlock. The people pray for rain.'), ['', '', '', none, ''])
})
