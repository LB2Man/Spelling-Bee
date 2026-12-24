import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { acceptLimits, readCharacters, readLimits, readRequest, replyLanguage, slotLevel } from '../src/utils/request.mjs'
const { spells } = JSON.parse(readFileSync('src/data/catalog.json'))
const who = (q) => readCharacters(q, spells).characters.map((c) => (c.subclass?.split(' · ')[1] || c.class) + (c.level ? ' ' + c.level : '')).join(', ')
const limits = (q) => readLimits(q).map((l) => l.type + (l.value === true ? '' : ':' + l.value)).join(', ')

test('the player’s own class and level are found, never an ally’s or enemy’s', () => {
  for (const [q, expected] of [
    ['I’m a level 5 Wizard who manipulates time.', 'Wizard 5'], ['My level 9 sorcerer was struck by lightning as a child', 'Sorcerer 9'],
    ['I’m a level 5 wizard fighting an evil cleric. What should I cast?', 'Wizard 5'], ['Our enemy is a level 17 warlock and I am a level 3 bard', 'Bard 3'],
    ['My druid friend keeps Spike Growth up. I’m a level 5 warlock, what do I add?', 'Warlock 5'], ['I’m a level 5 bard. Our cleric uses Spirit Guardians, how do I keep enemies near him?', 'Bard 5'],
    ['The enemy wizard keeps countering my spells, what can I do?', ''], ['Our paladin loves smiting. How do I guarantee him critical hits?', ''],
    ['patch up the barbarian before he drops', ''], ['I want to create a spell combo with my party’s Cleric.', ''], ['How do I stop a wizard from casting?', ''],
    ['wizard 5 looking for battlefield control', 'Wizard 5'], ['A paladin of level 6 sworn to protect the innocent', 'Paladin 6'], ['level 11 cleric of a sun goddess', 'Cleric 11'],
    ['best 3rd level spell for a level 5 cleric in melee', 'Cleric 5'], ['I need a cantrip that does damage at range as a cleric', 'Cleric'], ['I’m a wizard. I’m level 7 now', 'Wizard 7'],
    ['What can a level 5 wizard do about ghosts?', 'Wizard 5'], ['a 9th-level druid raised by wolves', 'Druid 9'], ['I’m not a wizard, just curious about flying', ''],
    ['I am a demon hunter at heart', ''], ['level 6 death knight', 'Death Knight 6'], ['wizard 3 spells', 'Wizard'], ['My druid was raised by wolves, level 5', 'Druid 5'], ['my cleric needs help, level 3 spells please', 'Cleric'], ['הדרואיד שלי גדל עם זאבים, רמה 5', 'Druid 5'], ['I want to feel like a wizard in a stage show', ''], ['Wizard with 2 slots left', 'Wizard'], ['What are the Warlock spells from the Warcraft book?', 'Warlock'],
  ]) assert.equal(who(q), expected, q)
})
test('multiclass and subclass characters', () => {
  for (const [q, expected] of [
    ['Fighter 3 / Wizard 2, I need better defense', 'Fighter 3, Wizard 2'], ['Sorcerer 3 Warlock 2, looking for damage', 'Sorcerer 3, Warlock 2'],
    ['I’m a cleric 1 wizard 4 and I want to heal the party', 'Cleric 1, Wizard 4'], ['Paladin 6 / Sorcerer 1, something to protect allies', 'Paladin 6, Sorcerer 1'],
    ['I’m a level 7 Eldritch Knight and want a defensive spell', 'Eldritch Knight 7'], ['level 7 Arcane Trickster who needs to sneak past guards', 'Arcane Trickster 7'],
    ['level 5 hexblade warlock', 'The Hexblade 5'], ['Tempest cleric level 5, bring the storm', 'Tempest Domain 5'], ['level 3 bard with 2 levels of warlock', 'Bard 3, Warlock 2'],
    ['I’m a level 5 sorcerer/warlock', 'Sorcerer 4, Warlock 4'],
  ]) assert.equal(who(q), expected, q)
})
test('Hebrew characters', () => {
  for (const [q, expected] of [
    ['אני אשף רמה 5, איך אני בורח בלי ריכוז?', 'Wizard 5'], ['אני קוסמת ברמה 7', 'Wizard 7'], ['אני דרואיד ברמה 3 ורוצה לעצור אויבים במקום', 'Druid 3'],
    ['אני כוהן דרגה 5, איך להגן על כל הקבוצה?', 'Cleric 5'], ['לוחם 3 / אשף 2, צריך הגנה', 'Fighter 3, Wizard 2'], ['האשף האויב מבטל לי את הלחשים', ''],
    ['אני מכשפה רמה 9 שנפגעה מברק בילדות', 'Sorcerer 9'], ['אני רוצה פיצוץ של אש', ''], ['הכוהן שלנו פצוע, איך עוזרים לו?', ''], ['אני וורלוק רמה 11', 'Warlock 11'], ['המכשפה שלי ברמה 9 נפגעה מברק כשהייתה ילדה', 'Sorcerer 9'], ['אני רוצה להרגיש כמו קוסם במופע קסמים', ''],
  ]) assert.equal(who(q), expected, q)
})
test('spell levels per class, with Pact Magic and Mystic Arcanum', () => {
  for (const [entry, max] of [
    [{ class: 'Wizard', level: 5 }, 3], [{ class: 'Paladin', level: 6 }, 2], [{ class: 'Paladin', level: 20 }, 5], [{ class: 'Paladin' }, 5], [{ class: 'Bard' }, 9],
    [{ class: 'Warlock', level: 9 }, 5], [{ class: 'Warlock', level: 10 }, 5], [{ class: 'Warlock', level: 11 }, 6], [{ class: 'Warlock', level: 12 }, 6], [{ class: 'Warlock', level: 13 }, 7], [{ class: 'Warlock', level: 15 }, 8], [{ class: 'Warlock', level: 17 }, 9],
    [{ class: 'Fighter', level: 7, third: true }, 2], [{ class: 'Fighter', level: 13, third: true }, 3], [{ class: 'Fighter', level: 20, third: true }, 4],
  ]) assert.equal(slotLevel(entry), max, JSON.stringify(entry))
  const arcanum = readRequest(spells, 'level 17 warlock, strongest spell?')
  assert.ok(arcanum.labels.some((l) => /Mystic Arcanum/.test(l)) && arcanum.eligible.some((s) => s.level === 9))
  assert.equal(readRequest(spells, 'level 17 warlock, best use of my pact slots?').cap, 5)
  assert.ok(!readRequest(spells, 'level 10 warlock').labels.some((l) => /Arcanum/.test(l)))
})
test('each multiclass entry keeps its own list and ceiling', () => {
  const both = readRequest(spells, 'Sorcerer 5 / Warlock 2, more damage').eligible
  assert.ok(both.length && both.every((s) => (s.classes.includes('Sorcerer') && s.level <= 3) || (s.classes.includes('Warlock') && s.level <= 1)))
  const knight = readRequest(spells, 'Fighter 3 / Wizard 2, I need better defense').eligible
  assert.ok(knight.length && knight.every((s) => s.classes.includes('Wizard') && s.level <= 1))
  const tempest = readRequest(spells, 'level 5 tempest cleric').eligible
  assert.ok(tempest.some((s) => s.id === 'shatter') && !readRequest(spells, 'level 5 cleric').eligible.some((s) => s.id === 'shatter'))
  const form = readRequest(spells, 'I’m a level 5 cleric', { caster: 'Wizard', max: 2, focus: true, exclude: ['shatter'] }).eligible
  assert.ok(form.every((s) => s.classes.includes('Wizard') && s.level <= 2 && !s.concentration && s.id !== 'shatter'))
})
test('stated limits are read in both languages', () => {
  for (const [q, expected] of [
    ['I can only cast up to 2nd level spells. I want big damage.', 'maxSpellLevel:2'], ['Nothing above 1st level please, I need healing', 'maxSpellLevel:1'], ['a slot below level 4', 'maxSpellLevel:3'],
    ['best 3rd level spell for a level 5 cleric', 'spellLevel:3'], ['druid cantrips', 'spellLevel:0'], ['escape as a bonus action without concentration', 'noConcentration, castingTime:Bonus Action'],
    ['I already used my bonus action. How can I escape?', 'avoidTime:Bonus Action'], ['My reaction is already spent', 'avoidTime:Reaction'], ['What goes well with Web? I’m already concentrating on it.', 'noConcentration'],
    ['I can’t speak. What can I still cast?', 'noVerbal'], ['My hands are tied, I need a spell with no somatic component', 'noSomatic'], ['but we have no diamonds or money', 'noCost'],
    ['Big necrotic damage, but I must not need a costly component', 'dealsDamage:Necrotic, noCost'], ['steady damage without a saving throw', 'noSave'], ['I’m fighting a creature immune to fire.', 'avoidDamage:Fire'],
    ['Crowd control, not an illusion or enchantment', 'avoidSchool:Illusion, avoidSchool:Enchantment'], ['scare someone without actually hurting them', 'noDamage'], ['A loud distraction that hurts nobody', 'noDamage'],
    ['אני נלחם ביצור שחסין לאש', 'avoidDamage:Fire'], ['כבר השתמשתי בפעולת הבונוס שלי, איך אני בורח?', 'avoidTime:Bonus Action'], ['להפחיד מישהו בלי לפגוע בו', 'noDamage'],
    ['איך אני בורח בלי ריכוז?', 'noConcentration'], ['לחש עד רמה 2', 'maxSpellLevel:2'], ['אין לי כסף ואין לי יהלומים', 'noCost'], ['אני לא יכול לדבר', 'noVerbal'],
  ]) assert.equal(limits(q), expected, q)
})
test('themes, goals and characters never become limits', () => {
  for (const q of ['freeze everything', 'level 5 wizard, teleport', 'My level 9 sorcerer was struck by lightning as a child', 'I am a level 7 bard, a charming liar who never fights',
    'I want to be immune to fire', 'I want to resist fire damage', 'make me look poor and broken', 'necromancer vibes', 'My reaction to the king was laughter', 'I want to go fast', 'אני רוצה להקפיא הכול'])
    assert.equal(limits(q), '', q)
})
test('an AI limit counts only when the player’s words support it', () => {
  const q = 'level 5 wizard, teleport without concentration, keep it nonlethal'
  assert.deepEqual(acceptLimits([{ type: 'noDamage', quote: 'keep it nonlethal' }], q), [{ type: 'noDamage', value: true }])
  for (const invented of [
    { type: 'noCost', quote: 'teleport without concentration' }, { type: 'school', value: 'Evocation', quote: 'teleport' }, { type: 'spellLevel', value: '5', quote: 'level 5 wizard' },
    { type: 'noVerbal', quote: 'be silent' }, { type: 'avoidDamage', value: 'Fire', quote: 'nonlethal' }, { type: 'hack', quote: 'nonlethal' }, { type: 'noSave', quote: '' }, null,
  ]) assert.deepEqual(acceptLimits([invented], q), [], JSON.stringify(invented))
  assert.deepEqual(acceptLimits('x', q), [])
})
test('answers follow the language of the question unless asked otherwise', () => {
  const words = spells.map((s) => s.name + ' ' + s.summary).join(' ').toLowerCase()
  for (const [q, expected] of [
    ['Something explosive.', 'English'], ['fireball', 'English'], ['אני אשף רמה 5, איך אני בורח בלי ריכוז?', 'Hebrew'], ['מה טוב עם Spirit Guardians?', 'Hebrew'],
    ['Soy un mago de nivel 5, quiero escapar', 'Spanish'], ['Je suis un magicien, je veux voler', 'French'], ['Ich bin ein Magier und will fliegen', 'German'],
    ['How do I escape? Please answer in Hebrew', 'Hebrew'], ['איך אני בורח? תענה באנגלית', 'English'], ['xqzv', 'the language of the question'],
  ]) assert.equal(replyLanguage(q, words), expected, q)
})
