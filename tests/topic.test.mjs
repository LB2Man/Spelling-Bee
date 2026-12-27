import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { offTopic } from '../src/utils/topic.mjs'
import { recommend } from '../src/utils/assistant.mjs'
import cases from './eval/cases.mjs'
import heldout from './eval/heldout.mjs'
import set from './eval/offtopic.mjs'
const { spells } = JSON.parse(readFileSync('src/data/catalog.json'))

test('creative questions are never taken for off-topic ones', () => {
  const real = [...cases, ...heldout].filter((c) => c.kind !== 'none').map((c) => c.q)
  assert.deepEqual([...real, ...set.spells.dev, ...set.spells.test].filter((q) => offTopic(q, spells)), [])
})
test('naming any spell keeps a question on topic', () => {
  const asks = [(n) => 'How much does ' + n + ' cost?', (n) => 'What is ' + n + '?', (n) => 'Can you find me a hotel like ' + n + '?']
  assert.deepEqual(spells.flatMap((s) => asks.map((f) => f(s.name))).filter((q) => offTopic(q, spells)), [])
})
test('clear off-topic requests are recognized', () => {
  const missed = [...set.off.dev, ...set.off.test].filter((q) => !offTopic(q, spells))
  assert.ok(missed.length <= 2, missed.join(' | '))
})
test('an off-topic question costs no AI request and leaves the conversation as it was', async () => {
  const ask = () => assert.fail('no AI request needed')
  const history = ['I am a level 7 wizard who loves ice magic']
  const aside = await recommend({ spells, question: 'What’s the weather in Tel Aviv tomorrow?', history, ask })
  assert.deepEqual(aside.ids, [])
  assert.match(aside.message, /only know spells/)
  const bodies = []
  await recommend({ spells, question: 'Something without concentration', history: [...history, 'What’s the weather in Tel Aviv tomorrow?'], ask: async (b) => (bodies.push(b), { failure: 'outage' }) })
  assert.match(bodies[0].earlier, /ice/)
  const he = await recommend({ spells, question: 'מה מזג האוויר מחר בחיפה?', ask })
  assert.match(he.message, /לחשים/)
})
