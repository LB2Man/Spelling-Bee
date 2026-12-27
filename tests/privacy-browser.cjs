// Watches every request the page makes while a player uses private documents, and looks for marked words from
// them in addresses, headers and bodies. Build first.
const { chromium } = require('playwright')
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict')
const base = 'http://localhost:4176/'
// None of these words can come from the site itself.
const marks = ['Zorblatt', 'quintarelle', 'vexmoor', 'plimsnood', 'grubbish']
const lore = 'My name is Zorblatt Quintarelle and I am a level 6 wizard.\n\nBackstory:\nZorblatt was raised by the vexmoor monks. He fears deep water and dreams of flying machines.\n\nEquipment: plimsnood staff'
;(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 } })
  page.setDefaultTimeout(8000)
  page.on('dialog', (d) => d.accept())
  const sent = [], errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.route('**/*', async (route) => {
    const r = route.request(), url = new URL(r.url())
    sent.push({ ai: url.pathname === '/api/beeatrice', host: url.hostname, all: decodeURIComponent(r.url()) + JSON.stringify(r.headers()) + (r.postData() || '') })
    if (url.hostname === 'firestore.googleapis.com') return route.fulfill({ json: { documents: [] }, headers: { 'Access-Control-Allow-Origin': '*' } })
    if (url.pathname === '/api/beeatrice') return route.fulfill({ json: { kind: 'recommend', message: '', picks: [{ index: 0, why: 'It suits you.', quote: '' }], more: [] } })
    if (url.origin !== new URL(base).origin) return route.abort()
    const file = path.resolve('dist', '.' + (url.pathname === '/' ? '/index.html' : url.pathname))
    return fs.existsSync(file) ? route.fulfill({ path: file, ...(file.endsWith('.mjs') && { contentType: 'text/javascript' }) }) : route.fulfill({ status: 404 })
  })
  const chat = page.locator('.beeChat')
  const open = async () => {
    if (!(await chat.isVisible())) await page.locator('.beeLaunch').click()
    // Right after a reload the button answers before the chat has loaded.
    await chat.waitFor()
  }
  const button = (name, exact = true) => chat.getByRole('button', { name, exact })
  const ask = async (question) => {
    await open()
    await chat.getByLabel('Your question').fill(question)
    await button(/Find spells/, false).click()
    await page.locator('.beeResults').filter({ hasText: question }).waitFor()
    await open()
  }
  const text = (name, body) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(body) })
  const attach = async (name, body) => {
    await chat.locator('input[type=file]').setInputFiles(text(name, body))
    await button(name).waitFor()
  }
  const share = () => chat.getByLabel(/Send short matching passages/)
  const leaks = (from) => sent.slice(from).filter((r) => marks.some((m) => new RegExp(m, 'i').test(r.all)))
  const calls = () => sent.filter((r) => r.ai).length
  const clean = (what, from = 0) => assert.deepEqual(leaks(from), [], what)
  try {
    await page.goto(base)
    await open()

    await attach('grubbish-notes.txt', lore)
    assert.equal(await share().isChecked(), false, 'sharing starts off')
    await button('grubbish-notes.txt').click()
    await page.getByRole('button', { name: 'Make a character' }).click()
    assert.equal(await page.getByLabel('Name', { exact: true }).inputValue(), 'Zorblatt Quintarelle')
    await page.getByRole('button', { name: 'Save character' }).click()
    assert.equal(calls(), 0)
    for (const q of ['Which spells fit my character?', 'Something that suits my backstory', 'help me fly', 'without concentration', 'What else would work?', 'Which spells match my character and stop a boat?']) await ask(q)
    assert.ok(calls() > 0, 'ordinary questions still reach the AI')
    clean('nothing private leaves while sharing is off')

    // Agreeing sends passages of this conversation, and only with a question.
    let from = sent.length
    await share().check()
    assert.equal(sent.length, from, 'ticking the box sends nothing by itself')
    await ask('Which spells fit my character’s fear of water?')
    assert.equal(leaks(from).length, 1)
    assert.ok(!/grubbish/i.test(leaks(from)[0].all), 'the file name stays here')
    assert.ok(JSON.parse(leaks(from)[0].all.match(/\{"question[\s\S]*$/)[0]).story.length <= 1800)

    // Permission ends with a new document, another character or another conversation.
    from = sent.length
    await attach('more.txt', 'The vexmoor monks hid a second ledger under the mill.')
    assert.equal(await share().isChecked(), false, 'a new document asks again')
    await ask('Which spells find something the monks hid?')
    clean('a new document is private until shared', from)
    await share().check()
    await chat.getByLabel('Character', { exact: true }).selectOption('')
    assert.equal(await share().isChecked(), false, 'another character asks again')
    await chat.getByLabel('Character', { exact: true }).selectOption({ index: 1 })
    await share().check()
    await button('New').click()
    assert.equal(await share().isChecked(), false, 'a new conversation asks again')
    await ask('Which spells fit my story?')
    await ask('teleport away')
    clean('a new conversation is private until shared', from)

    // Taking permission back works at once.
    await share().check()
    await share().uncheck()
    await ask('Which spells fit my fear of water?')
    clean('unticking stops it', from)

    // Local mode sends no question at all, even in a conversation that had permission.
    await share().check()
    await button('Switch to local only').click()
    from = sent.length
    await ask('Which spells fit my character?')
    await ask('teleport the zorblatt')
    // The bee picture is all that may still load. The address with its filters isn't passed along either.
    assert.deepEqual([...new Set(sent.slice(from).map((r) => r.all.split('{')[0]))].filter((u) => u !== base + 'bee.svg'), [], 'local mode asks nobody')
    assert.ok(!sent.slice(from).some((r) => /Class=|picks=|[?]sort/.test(r.all)))
    await page.reload()
    await open()
    await ask('what fits my backstory')
    clean('local mode survives a reload', from)
    assert.ok(!sent.slice(from).some((r) => r.ai))
    assert.ok(!/zorblatt|vexmoor/i.test(page.url()), 'the address holds no private text')
    assert.deepEqual([...new Set(sent.filter((r) => marks.some((m) => new RegExp(m, 'i').test(r.all))).map((r) => r.host))], [new URL(base).hostname])
    assert.deepEqual(errors, [])
    console.log('Privacy checks passed. ' + sent.length + ' requests watched, ' + calls() + ' to the AI, ' + leaks(0).length + ' with permission.')
  } finally {
    await browser.close()
  }
})().catch((error) => { console.error(error); process.exitCode = 1 })
