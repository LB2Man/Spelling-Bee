// Character sheets and stories in different layouts, read the way the site reads them. The files are made up
// for this test: fillable sheets, flattened boxes, labels, tables, columns, prose and Hebrew.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { clip, docxText, pdfPages } from '../src/utils/documents.mjs'
import { abilities, spellNumbers, summary } from '../src/utils/character.mjs'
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
