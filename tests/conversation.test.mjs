import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { listen, recall, remembered } from '../src/utils/conversation.mjs'
import { recommend } from '../src/utils/assistant.mjs'
const { spells } = JSON.parse(readFileSync('src/data/catalog.json'))
const byId = new Map(spells.map((s) => [s.id, s]))
const ice = ['I’m a level 7 Wizard who specializes in ice magic.', 'Something without concentration.', 'What if the enemy is immune to cold?', 'Actually, forget the ice theme and focus on protecting my friends.']

test('a conversation keeps the character and limits, and drops outdated themes', () => {
  const [one, two, three, four] = [1, 2, 3, 4].map((n) => recall(ice.slice(0, n), spells))
  assert.deepEqual(remembered(one), ['Wizard 7'])
  assert.match(one.goal, /ice/)
  assert.deepEqual(remembered(two), ['Wizard 7', 'No concentration'])
  assert.match(two.goal, /ice/)
  assert.deepEqual(remembered(three), ['Wizard 7', 'No concentration', 'No cold'])
  assert.doesNotMatch(three.goal, /\bice\b/)
  assert.doesNotMatch(four.goal, /\bice\b/)
  assert.match(four.goal, /protecting/)
})
test('answers follow the whole conversation, with every earlier message kept on the device', async () => {
  let sent
  await recommend({ spells, question: ice[2], history: ice.slice(0, 2), ask: async (body) => ((sent = body), { failure: 'outage' }) })
  assert.equal(sent.question, ice[2])
  assert.ok(!JSON.stringify(sent).includes(ice[0]))
  assert.equal(sent.character, 'Wizard 7')
  const { ids } = await recommend({ spells, question: ice[1], history: ice.slice(0, 1) })
  assert.ok(ids.length && ids.every((id) => byId.get(id).classes.includes('Wizard') && byId.get(id).level <= 4 && !byId.get(id).concentration))
})
test('corrections replace what was said before', () => {
  assert.deepEqual(remembered(recall(['level 5 warlock, give me damage', 'I meant level 11, sorry'], spells)), ['Warlock 11'])
  assert.deepEqual(remembered(recall(['I am a level 3 bard', 'now I am a level 5 druid'], spells)), ['Druid 5'])
  assert.deepEqual(remembered(recall(['level 5 wizard, no concentration', 'actually concentration is fine'], spells)), ['Wizard 5'])
  assert.deepEqual(remembered(recall(['אני כוהן רמה 5 ואני רוצה להגן על הקבוצה', 'ומה בלי ריכוז?'], spells)), ['Cleric 5', 'No concentration'])
})
test('a new topic keeps the character but not the old request', () => {
  const memory = recall(['Level 9 wizard, escape a castle as a bonus action'], spells)
  const next = listen(memory, 'How can our party breathe underwater near the sunken temple?', spells)
  assert.equal(next.followUp, false)
  assert.deepEqual(remembered(next.memory), ['Wizard 9'])
  assert.doesNotMatch(next.memory.goal, /escape/)
})
test('the player can remove something that was remembered', () => {
  assert.deepEqual(remembered(recall(ice.slice(0, 2), spells, ['No concentration'])), ['Wizard 7'])
  assert.deepEqual(remembered(recall(ice.slice(0, 2), spells, ['Wizard 7'])), ['No concentration'])
})
test('a complete list request starts fresh', () => {
  const { memory, followUp } = listen(recall(['what are the new spells for warlock from the new world of warcraft book'], spells), 'list wizard ritual spells', spells)
  assert.equal(followUp, false)
  assert.ok(!memory.limits.some((l) => l.type === 'book'))
})
