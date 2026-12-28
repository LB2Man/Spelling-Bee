import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { allTopics, answerRules, cite, grounded, isRules, searchRules, spellsNamed } from '../src/utils/rules.mjs'
import { recommend } from '../src/utils/assistant.mjs'
import handler, { validatedRuling } from '../netlify/functions/beeatrice.mjs'
import { rulesQuestions } from './eval/rules-questions.mjs'
import * as cases from './eval/cases.mjs'
import * as heldout from './eval/heldout.mjs'
import * as offtopic from './eval/offtopic.mjs'

const read = (file) => JSON.parse(readFileSync(new URL('../src/data/' + file, import.meta.url)))
const rules = read('rules.json'), { spells } = read('catalog.json')
const answer = (question, more = {}) => answerRules({ rules, spells, question, ...more })
const spell = (name) => spells.find((s) => s.name === name)
const questions = (x) => typeof x === 'string' ? [x] : Array.isArray(x) ? x.flatMap(questions) : x?.q ? [x.q] : x && typeof x === 'object' ? Object.values(x).flatMap(questions) : []

test('every written answer quotes the documents word for word, in both editions', () => {
  for (const topic of allTopics)
    for (const edition of ['2024', '2014']) {
      const part = topic.parts[edition]
      assert.ok(part.short && part.why && part.quotes.length, topic.title + ' ' + edition)
      for (const wanted of part.quotes) {
        const quote = cite(rules, wanted)
        assert.ok(quote, topic.title + ': ' + wanted.join(' … '))
        assert.equal(quote.edition, edition)
        assert.ok(quote.page > 0 && quote.text.length > 20 && quote.text.length < 1400, topic.title + ' ' + quote.text.length)
        assert.ok(rules.find((r) => r.id === quote.rule).text.includes(quote.text))
      }
    }
  assert.equal(cite(rules, ['2024:concentration', 'words that are not there', '.']), undefined)
  assert.equal(cite(rules, ['2024:made-up', '', '']), undefined)
})

test('rules questions reach the rulebook, and spell questions never do', async () => {
  for (const [question, titles] of Object.values(rulesQuestions).flat()) {
    assert.ok(isRules(question, '', spells), question)
    const found = await answer(question), wanted = titles.split('|')
    assert.ok(found.source === 'guide' ? wanted.includes(found.title) : wanted.includes(''), question + ' → ' + found.title)
    assert.ok(found.parts[2024].quotes.length && found.parts[2014].quotes.length, question)
  }
  const all = [cases, heldout, offtopic].flatMap((m) => questions({ ...m }))
  assert.ok(all.length > 350)
  assert.deepEqual(all.filter((q) => isRules(q, '', spells)), [])
})

test('an answer uses the records of the spells it names', async () => {
  const short = async (q, edition = 2024) => (await answer(q)).parts[edition].short
  assert.match(await short('Can I cast Healing Word and Cure Wounds on the same turn?'), /don’t fit/)
  assert.match(await short('Can I cast Healing Word and Sacred Flame on the same turn?'), /fit in one turn\. Sacred Flame is a cantrip/)
  assert.match(await short('Can I cast Fireball and Fire Bolt on the same turn?'), /Each takes your action/)
  assert.match(await short('Can I cast Fly while concentrating on Haste?'), /spell you hold ends/)
  assert.match(await short('Can I cast Fireball while concentrating on Haste?'), /keep the spell you hold/)
  assert.match(await short('Can I counterspell Wall of Force?', 2014), /DC 15/)
  assert.match(await short('Can I counterspell Fireball?', 2014), /without a roll/)
  assert.match(await short('Can I ready Misty Step?'), /can’t be readied/)
  // A changed spell is judged by the campaign's version.
  const mine = spells.map((s) => (s.name === 'Fly' ? { ...s, concentration: false, modified: true, dmNote: 'Lasts all day.' } : s))
  const changed = await answerRules({ rules, spells: mine, question: 'Can I cast Fly while concentrating on Haste?' })
  assert.match(changed.parts[2024].short, /doesn’t need Concentration/)
  assert.ok(changed.notes.some((n) => /Your DM changed Fly.*Lasts all day/.test(n)))
})

test('names of spells are told apart from ordinary words', () => {
  const names = (q) => spellsNamed(q, spells).map((s) => s.name)
  assert.deepEqual(names('Do I need a free hand with a shield and sword?'), [])
  assert.deepEqual(names('Can I use Shield after casting Fireball?'), ['Shield', 'Fireball'])
  assert.deepEqual(names('does it work in dim light'), [])
})

test('editions, follow-ups and house rules', async () => {
  assert.equal((await answer('Can I cast two spells in one turn in 2014?')).edition, '2014')
  const before = 'Can I counterspell Wall of Force?'
  assert.ok(isRules('and in 2014?', before, spells))
  const then = await answer('and in 2014?', { before })
  assert.equal(then.edition, '2014')
  assert.match(then.title, /Wall of Force/)
  assert.ok(isRules('What about Fireball?', 'Can I ready a spell?', spells))
  assert.match((await answer('How does surprise work?', { before })).title, /Surprise/, 'a new question stands alone')
  for (const q of ['What about something with fire?', 'and a spell to escape?', 'without concentration', 'what else would work?']) assert.ok(!isRules(q, before, spells), q)
  const house = await answer('Can I cast two spells in one turn?', { house: 'Potions are a bonus action. You may cast two leveled spells per turn!\nNo evil characters.' })
  assert.ok(house.notes.some((n) => /two leveled spells per turn/.test(n) && !/evil/.test(n)))
  assert.equal((await answer('Do verbal components work underwater?')).sure, 'dm')
  assert.equal((await answer('What changed in Fireball between 2014 and 2024?')).sure, 'unknown')
})

test('the search finds the rule a question is about', () => {
  for (const [q, title] of [['How does surprise work?', /surprise/i], ['What does the prone condition do?', /prone/i], ['How do death saving throws work?', /death saving/i], ['how long can I hold my breath', /suffocat/i], ['how far can I jump', /jump/i]])
    for (const edition of ['2024', '2014']) assert.ok(searchRules(rules, q, edition, 4).some((r) => title.test(r.title)), q + ' ' + edition)
})

test('the AI is asked only when nothing is written, and can’t invent rules', async () => {
  let sent = []
  const reply = { short: 'You have Disadvantage on Initiative.', explanation: 'A surprised combatant rolls Initiative with Disadvantage.', uses: [0], certain: 'clear', exceptions: [], example: 'You roll 37 lower.' }
  const ask = async (body) => (sent.push(body), reply)
  await answer('Can I cast two spells in one turn?', { ask, house: 'secret house rule about spells per turn' })
  assert.equal(sent.length, 0)
  const good = await answer('How does the Help action work?', { ask })
  assert.equal(good.source, 'gemini')
  assert.equal(sent[0].mode, 'rules')
  assert.ok(good.parts[2024].quotes.every((q) => rules.some((r) => r.text === q.text && r.page === q.page)))
  assert.equal(good.parts[2024].example, undefined, 'an example with a number of its own is left out')
  for (const bad of [{ ...reply, short: 'You lose 7 turns.' }, { ...reply, uses: [44] }, { ...reply, uses: [] }, { failure: 'outage' }, null]) {
    const plain = await answer('How does the Help action work?', { ask: async () => bad })
    assert.equal(plain.source, 'passages')
    assert.ok(plain.failure && plain.parts[2024].quotes.length)
  }
  assert.equal(grounded({ ...reply, uses: [], certain: 'not_covered' }, [], '').quotes.length, 0)
})

test('the chat answers rules without touching what it remembers', async () => {
  const base = { spells, history: ['I am a level 5 wizard who likes fire'], rulebook: async () => rules }
  const ruled = await recommend({ ...base, question: 'Can I cast a spell while grappled?' })
  assert.equal(ruled.via, 'rules')
  assert.ok(ruled.memory.some((m) => /Wizard 5/.test(m)))
  assert.equal((await recommend({ ...base, question: 'escape a grapple' })).via, 'local')
  assert.equal((await recommend({ ...base, question: 'How far can I jump', rules: true })).via, 'rules')
  assert.match((await recommend({ ...base, rulebook: async () => { throw Error('offline') }, question: 'How does surprise work?' })).message, /rulebook/)
  const about = await recommend({ ...base, question: 'Can I ready this spell?', about: spell('Misty Step').id })
  assert.match(about.answer.parts[2024].short, /Misty Step can’t/)
})

test('the function accepts rules questions and checks what comes back', async (t) => {
  const old = process.env.GEMINI_API_KEY
  process.env.GEMINI_API_KEY = 'test-secret'
  t.after(() => (old === undefined ? delete process.env.GEMINI_API_KEY : (process.env.GEMINI_API_KEY = old)))
  t.mock.method(console, 'log', () => {})
  let body
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    body = JSON.parse(init.body)
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ short: 'Yes, you can.', explanation: 'The passage says so.', uses: [0, 9], certain: 'clear' }) }] } }] })
  })
  const post = (more) => handler(new Request('https://bee.test/api/beeatrice', { method: 'POST', headers: { origin: 'https://bee.test', 'content-type': 'application/json' }, body: JSON.stringify({ mode: 'rules', question: 'May I?', language: 'English', edition: '2024', passages: [['Title', 'You may.']], ...more }) }))
  const ok = await post({})
  assert.equal(ok.status, 200)
  assert.deepEqual((await ok.json()).uses, [0])
  assert.match(body.systemInstruction.parts[0].text, /ONLY the numbered passages/)
  for (const bad of [{ mode: 'other' }, { edition: '3e' }, { passages: [] }, { passages: [['a', 'x'.repeat(1601)]] }, { passages: Array(10).fill(['a', 'b']) }]) assert.equal((await post(bad)).status, 400, JSON.stringify(bad).slice(0, 40))
  assert.equal(validatedRuling({ short: 'x', explanation: '', uses: [], certain: 'clear' }, [['a', 'b']]), null)
})

test('the rules that changed most have an answer of their own in each edition', async () => {
  const both = async (q) => { const a = await answer(q); assert.equal(a.source, 'guide', q); assert.ok(a.changed, q); return a.parts }
  for (const [q, now, then] of [
    ['How does surprise work?', /Disadvantage on its Initiative/, /can’t move or act on its first turn/],
    ['How do I grapple someone?', /Strength or Dexterity save/, /Athletics\) check against/],
    ['Can I shove someone as part of my attack?', /Prone/, /Athletics\) check against/],
    ['Can I hide in dim light?', /DC 15/, /Whoever searches/],
    ['Can I drink a potion as a bonus action?', /takes a Bonus Action/, /takes an action/],
    ['How does two-weapon fighting work?', /Light weapon/, /other hand/],
    ['Can I smite twice in one turn?', /once per turn/, /class feature/],
    ['Does a long rest restore all hit dice?', /all spent Hit Point Dice/, /up to half/],
  ]) {
    const parts = await both(q)
    assert.match(parts[2024].short, now, q)
    assert.match(parts[2014].short, then, q)
  }
  assert.equal((await answer('What happens at 0 hit points?')).title, 'Dropping to 0 Hit Points')
  // Neighbours keep the answers they had.
  for (const [q, title] of [['Can I cast a spell while grappled?', /grappled/], ['Can I hide behind a larger creature?', /cover|behind/i], ['Can I shove an enemy into Spirit Guardians?', /Forced movement/], ['Does Blinding Smite need concentration?', /Blinding Smite/]])
    assert.match((await answer(q)).title, title, q)
})

test('passages that only come close are never called the answer', async () => {
  for (const q of ['Does Mage Armor last until a long rest?', 'Does True Strike give advantage?', 'Does Healing Word heal 2d4?', 'Can I swap weapons during an attack?', 'Can I use Inspiration to reroll?']) {
    const a = await answer(q)
    assert.equal(a.sure, 'unknown', q)
    assert.match(a.parts[a.edition].short, /no written answer|couldn’t find/, q)
  }
  const exact = await answer('What does the prone condition do?')
  assert.equal(exact.sure, 'rules')
  assert.match(exact.parts[2024].quotes[0].title, /Prone/)
  assert.match((await answer('Does Spiritual Weapon need concentration?')).parts[2024].short, /^Yes\./)
  assert.match((await answer('Does Magic Missile need concentration?')).parts[2024].short, /^No\./)
})
