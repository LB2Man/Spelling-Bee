import test from 'node:test'
import assert from 'node:assert/strict'
import handler, { classify, steps } from '../netlify/functions/beeatrice.mjs'
import { askServer, explain, recommend } from '../src/utils/assistant.mjs'

const options = [['Fear', 3, 1, 'XPHB|Illusion Frighten creatures in a cone.'], ['Fireball', 3, 0, 'XPHB|Evocation 8d6 Fire']]
const attempts = steps.pick.attempts
const ask = (question = 'scare them', body = { step: 'pick', settings: '', goal: '', options }) =>
  handler(new Request('https://bee.test/api/beeatrice', {
    method: 'POST', headers: { origin: 'https://bee.test', 'content-type': 'application/json' },
    body: JSON.stringify({ question, ...body }),
  }))
const answer = (reason, name = 'Fear') =>
  Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ message: '', picks: [{ index: 0, name, reason }] }) }] } }],
    usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 60 } })
const failure = (status, error = {}) => Response.json({ error: { message: 'private provider text', ...error } }, { status })

// Queue one Gemini response per attempt. Records the models used and the log lines.
function gemini(t, ...replies) {
  const seen = { models: [], bodies: [], logs: [] }
  const old = process.env.GEMINI_API_KEY
  process.env.GEMINI_API_KEY = 'test-secret'
  t.after(() => (old === undefined ? delete process.env.GEMINI_API_KEY : (process.env.GEMINI_API_KEY = old)))
  t.mock.method(console, 'log', (line) => seen.logs.push(line))
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    seen.models.push(url.match(/models\/(.+):/)[1])
    seen.bodies.push(JSON.parse(JSON.parse(init.body).contents[0].parts[0].text))
    const reply = replies.shift()
    if (reply instanceof Error) throw reply
    return reply
  })
  return seen
}
const timeout = () => Object.assign(Error('slow'), { name: 'TimeoutError' })

test('each provider error gets its real cause', () => {
  for (const [status, body, code] of [
    [400, '{"reason":"API_KEY_INVALID"}', 'invalid_key'], [400, '{"status":"FAILED_PRECONDITION"}', 'region'],
    [400, '{}', 'rejected'], [401, '', 'invalid_key'], [403, '', 'denied'], [404, '', 'model_missing'],
    [429, '{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"}', 'daily_quota'],
    [429, '{"quotaId":"GenerateRequestsPerMinutePerProjectPerModel-FreeTier"}', 'rate_limit'],
    [500, '', 'outage'], [503, '', 'outage'], [504, '', 'timeout'],
  ]) assert.equal(classify(status, body), code, status + ' ' + body)
})
test('a timeout, outage or spent quota moves on to the backup model', async (t) => {
  for (const first of [timeout(), failure(503), failure(429, { quotaId: 'PerDay' }), failure(404)]) {
    await t.test(String(first.status || first.name), async (t) => {
      const seen = gemini(t, first, answer('They flee.'))
      const response = await ask()
      assert.equal(response.status, 200)
      assert.deepEqual((await response.json()).picks, [{ index: 0, reason: 'They flee.' }])
      assert.deepEqual(seen.models, attempts.map((a) => a.model))
    })
  }
})
test('a bad key stops at once and reports itself without provider text', async (t) => {
  const seen = gemini(t, failure(400, { details: [{ reason: 'API_KEY_INVALID' }] }))
  const response = await ask()
  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), { code: 'invalid_key' })
  assert.equal(seen.models.length, 1)
})
test('two failures report the last cause', async (t) => {
  gemini(t, failure(503), timeout())
  const response = await ask()
  assert.equal(response.status, 504)
  assert.deepEqual(await response.json(), { code: 'timeout' })
})
test('invented spells and broken JSON are never shown', async (t) => {
  gemini(t, answer('Boom', 'Ultra Nuke'), Response.json({ candidates: [{ content: { parts: [{ text: '{oops' }] } }] }))
  assert.deepEqual(await (await ask()).json(), { code: 'invalid_reply' })
})
test('a Hebrew question gets a Hebrew answer, or the best one available', async (t) => {
  await t.test('retries an English reply', async (t) => {
    const seen = gemini(t, answer('They flee.'), answer('הם יברחו מפחד.'))
    assert.equal((await (await ask('להפחיד אותם')).json()).picks[0].reason, 'הם יברחו מפחד.')
    assert.equal(seen.bodies[0].replyLanguage, 'Hebrew')
  })
  await t.test('keeps the English reply when the backup fails', async (t) => {
    gemini(t, answer('They flee.'), failure(503))
    assert.equal((await (await ask('להפחיד אותם')).json()).picks[0].reason, 'They flee.')
  })
})
test('replies list each Gemini request for quota counting, without provider text', async (t) => {
  gemini(t, failure(429, { quotaId: 'PerDay' }), answer('They flee.'))
  const usage = (await ask()).headers.get('x-beeatrice-usage')
  assert.deepEqual(JSON.parse(usage).map((u) => [u.model, u.code, u.tokensIn]), [[attempts[0].model, 'daily_quota', undefined], [attempts[1].model, 'ok', 900]])
  assert.ok(!/private|scare|secret/.test(usage))
})
test('logs hold timing and tokens, never the question or the key', async (t) => {
  const seen = gemini(t, answer('They flee.'))
  await ask('My name is Dana and I want to scare them')
  const entry = JSON.parse(seen.logs[0])
  assert.equal(entry.code, 'ok')
  assert.equal(entry.tokensIn, 900)
  assert.ok(!/Dana|test-secret/.test(seen.logs.join()))
})
test('malformed input is refused before any AI call', async (t) => {
  const seen = gemini(t)
  for (const body of ['', 'null', '{"question":"hi"}', '{"step":"pick","question":" ","settings":"","goal":"","options":[["a",1,0,""]]}',
    '{"step":"toString","question":"hi","settings":""}', '{"step":"understand","question":"hi"}', '{"step":"pick","question":"hi","settings":"","goal":"","options":[]}',
    JSON.stringify({ step: 'pick', question: 'hi', settings: '', goal: '', options: Array(31).fill(['a', 1, 0, '']) })])
    assert.equal((await handler(new Request('https://bee.test/api/beeatrice', { method: 'POST', headers: { origin: 'https://bee.test', 'content-type': 'application/json' }, body }))).status, 400)
  assert.equal(seen.models.length, 0)
})
test('each step fits inside the browser timeout and starts on its own free quota', () => {
  for (const step of Object.values(steps)) assert.ok(step.attempts.reduce((n, a) => n + a.timeout, 0) <= 22000)
  assert.notEqual(steps.understand.attempts[0].model, steps.pick.attempts[0].model)
})
const understood = (intent) => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(intent) }] } }] })
const read = { step: 'understand', settings: 'Wizard' }
test('the understand step sends no spells and returns the structured request', async (t) => {
  const intent = { kind: 'recommend', message: '', goal: 'Frighten enemies.', characters: [], ideas: ['Fear'], terms: ['frightened'] }
  const seen = gemini(t, understood(intent))
  assert.deepEqual(await (await ask('scare them', read)).json(), intent)
  assert.deepEqual(seen.models, [steps.understand.attempts[0].model])
  assert.deepEqual(seen.bodies[0], { question: 'scare them', settings: 'Wizard', replyLanguage: 'the language of the question' })
})
test('an unusable understanding is retried on the other model', async (t) => {
  const seen = gemini(t, understood({ kind: 'unclear', message: '', ideas: [] }), understood({ kind: 'unclear', message: 'What should it do?', ideas: [] }))
  assert.equal((await (await ask('help', read)).json()).message, 'What should it do?')
  assert.equal(seen.models.length, 2)
})

const spell = { id: 'fear', name: 'Fear', level: 3, school: 'Illusion', castingTime: 'Action', range: 'Self', duration: '1 minute',
  components: { verbal: true, somatic: true, material: false, cost: 0, consumed: false }, concentration: true, ritual: false,
  classes: ['Wizard'], summary: 'Frighten creatures.', description: 'Each creature becomes Frightened.', source: 'XPHB', aliases: [] }
test('the browser learns why the AI failed and labels local results', async () => {
  for (const [reply, code] of [
    [Response.json({ code: 'daily_quota' }, { status: 429 }), 'daily_quota'],
    [new Response('Too many requests', { status: 429 }), 'busy'],
    [new Response('<html>', { status: 200 }), 'invalid_reply'],
  ]) assert.equal((await askServer({}, async () => reply)).failure, code)
  assert.equal((await askServer({}, async () => { throw timeout() })).failure, 'timeout')
  assert.equal((await askServer({}, async () => { throw TypeError('offline') })).failure, 'network')
  const result = await recommend({ spells: [spell], question: 'scare them', ask: async () => ({ failure: 'outage' }) })
  assert.equal(result.via, 'local')
  assert.equal(result.failure, 'outage')
})
test('a reply pointing outside the submitted list is refused', async () => {
  const result = await recommend({ spells: [spell], question: 'scare them', ask: async () => ({ message: '', picks: [{ index: 7, reason: 'x' }] }) })
  assert.equal(result.failure, 'invalid_reply')
})
test('explanations are readable in both languages and keep setup codes', () => {
  assert.match(explain('daily_quota'), /allowance/)
  assert.match(explain('daily_quota', true), /[א-ת]/)
  assert.match(explain('invalid_key'), /site owner.*invalid_key/)
})
