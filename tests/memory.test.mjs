// Longer conversations: corrections, changed minds, new topics and switched characters. Each row is one message
// and exactly what Beeatrice should show that she remembers after it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { recall, remembered, wantsOthers } from '../src/utils/conversation.mjs'
import { recommend } from '../src/utils/assistant.mjs'
import { satisfies } from '../src/utils/request.mjs'
import { blank, caster } from '../src/utils/character.mjs'
const { spells } = JSON.parse(readFileSync('src/data/catalog.json'))
const byId = new Map(spells.map((s) => [s.id, s]))
const who = (name, level) => caster({ ...blank(), classes: [{ class: name, level, subclass: '' }] }, spells)
/** `goal` is a word the topic must hold, `gone` one it must not. */
const talks = {
  'one request that keeps changing': [
    ['I am a level 9 sorcerer', 'Sorcerer 9'],
    ['I want fire damage', 'Sorcerer 9 · fire damage', { goal: 'fire' }],
    ['actually no fire', 'Sorcerer 9 · No fire', { gone: 'fire' }],
    ['something as a bonus action', 'Sorcerer 9 · No fire · Bonus Action'],
    ['bonus action is not needed anymore', 'Sorcerer 9 · No fire'],
    ['make it 3rd level spells only', 'Sorcerer 9 · No fire · Spell level 3'],
    ['what about 5th level?', 'Sorcerer 9 · No fire · Spell level 5', { goal: 'damage' }],
    ['and without verbal components', 'Sorcerer 9 · No fire · Spell level 5 · No verbal component'],
    ['I can speak again', 'Sorcerer 9 · No fire · Spell level 5', { gone: 'speak' }],
    ['okay fire is fine again', 'Sorcerer 9 · Spell level 5'],
  ],
  'a target that turns out to be immune': [
    ['I’m a level 4 bard, charm the guard', 'Bard 4', { goal: 'charm' }],
    ['he is immune to charm', 'Bard 4 · No charmed effects', { gone: 'charm' }],
    ['okay then scare him', 'Bard 4 · No charmed effects', { goal: 'scare', gone: 'guard' }],
    ['no wait, I leveled up to 5', 'Bard 5 · No charmed effects', { goal: 'scare' }],
    ['same but quieter, I cannot talk', 'Bard 5 · No charmed effects · No verbal component', { goal: 'scare', gone: 'talk' }],
  ],
  'moving from one problem to the next': [
    ['level 5 cleric, heal my friends', 'Cleric 5', { goal: 'heal' }],
    ['without concentration', 'Cleric 5 · No concentration', { goal: 'heal' }],
    ['now I need to talk to a dead body', 'Cleric 5 · No concentration', { goal: 'dead', gone: 'heal' }],
    ['no diamonds please', 'Cleric 5 · No concentration · No costly components', { goal: 'dead' }],
    ['I found some diamonds', 'Cleric 5 · No concentration', { goal: 'dead' }],
  ],
  'a multiclass character who is corrected twice': [
    ['warlock 3 / sorcerer 4 blast things', 'Warlock 3 / Sorcerer 4', { goal: 'blast' }],
    ['I meant warlock 4 / sorcerer 5', 'Warlock 4 / Sorcerer 5', { goal: 'blast' }],
    ['drop the sorcerer, just warlock 9', 'Warlock 9', { goal: 'blast' }],
    ['necrotic damage', 'Warlock 9 · necrotic damage'],
    ['forget necrotic', 'Warlock 9', { gone: 'necrotic' }],
  ],
  'questions in between that change nothing': [
    ['level 7 wizard protect my party', 'Wizard 7', { goal: 'protect' }],
    ['what is the weather in Paris today?', 'Wizard 7', { goal: 'protect', gone: 'weather' }],
    ['What does Wish do?', 'Wizard 7', { goal: 'protect', gone: 'wish' }],
    ['thanks!', 'Wizard 7', { goal: 'protect' }],
    ['without concentration', 'Wizard 7 · No concentration', { goal: 'protect' }],
    ['start over', 'Wizard 7', { gone: 'protect' }],
  ],
  'a conversation in Hebrew': [
    ['אני קוסם רמה 7 ואני אוהב קרח', 'Wizard 7', { goal: 'ice' }],
    ['בלי ריכוז', 'Wizard 7 · No concentration', { goal: 'ice' }],
    ['תשכח מהקרח, משהו עם אש', 'Wizard 7 · No concentration', { goal: 'fire', gone: 'ice' }],
    ['ועכשיו אני רוצה להגן על החברים שלי', 'Wizard 7 · No concentration', { goal: 'protect', gone: 'fire' }],
    ['רמה 9 בעצם', 'Wizard 9 · No concentration', { goal: 'protect' }],
  ],
}
for (const [name, talk] of Object.entries(talks))
  test('memory over many messages: ' + name, async () => {
    for (const [i, [question, expected, { goal = '', gone = '' } = {}]] of talk.entries()) {
      const history = talk.slice(0, i).map((row) => row[0])
      const memory = recall([...history, question], spells)
      const words = memory.goal.split(' ')
      assert.equal(remembered(memory).join(' · '), expected, question)
      if (goal) assert.ok(words.includes(goal), question + ' should keep the topic, not "' + memory.goal + '"')
      if (gone) assert.ok(!words.includes(gone), question + ' should drop "' + gone + '" from "' + memory.goal + '"')
      // Whatever she suggests has to follow every limit still in force.
      const { ids } = await recommend({ spells, question, history })
      if (/wish/i.test(question)) assert.deepEqual(ids, ['wish'])
      else assert.ok(ids.every((id) => satisfies(byId.get(id), memory.limits)), question)
    }
  })
test('newer wishes outrank the topic so far', async () => {
  const first = async (question, history) => (await recommend({ spells, question, history })).ids[0]
  assert.equal(await first('lightning', ['Level 6 druid, summon animals', 'something that is not summoning']), 'call-lightning')
  assert.match(await first('תשכח מהקרח, משהו עם אש', ['אני קוסם רמה 7 ואני אוהב קרח']), /fire|burn/)
  assert.ok(!(await first('not undead though', ['level 7 wizard, summon something'])).includes('undead'))
})
test('"lower level" goes one level down each time', () => {
  const caps = [1, 2, 3].map((n) => recall(['level 9 wizard, escape a castle', 'something lower level', 'even lower level'].slice(0, n), spells).limits.find((l) => l.type === 'maxSpellLevel')?.value)
  assert.deepEqual(caps, [undefined, 4, 3])
})
test('asking for other options leaves out what was just suggested', async () => {
  const history = ['level 9 wizard, escape a castle']
  const before = await recommend({ spells, question: history[0] })
  const after = await recommend({ spells, question: 'What else would work?', history, shown: before.ids })
  assert.ok(after.ids.length > 0 && !after.ids.some((id) => before.ids.includes(id)))
  assert.ok(!wantsOthers('Level 5 wizard, help me escape'))
})
test('choosing another character replaces the one described before, and a later correction still counts', async () => {
  const history = ['I am a level 3 bard, scare them', 'without concentration']
  const ask = (question, character, switched) => recommend({ spells, question, history, character, switched })
  assert.deepEqual((await ask('something funnier', who('Wizard', 5), 0)).memory, ['Bard 3', 'No concentration'])
  const cleric = await ask('something funnier', who('Cleric', 9), 2)
  assert.deepEqual(cleric.memory, ['Cleric 9', 'No concentration'])
  assert.ok(cleric.ids.every((id) => byId.get(id).classes.includes('Cleric')))
  assert.deepEqual((await ask('actually I am a level 4 druid', who('Cleric', 9), 2)).memory, ['Druid 4', 'No concentration'])
  assert.deepEqual((await ask('something funnier', [], 2)).memory, ['No concentration'])
})
