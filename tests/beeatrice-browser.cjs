// Chat checks in a real browser with a simulated AI. Build first. QA_DIR saves screenshots.
const { chromium } = require('playwright')
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict')
const base = 'http://localhost:4176/'
;(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 375, height: 812 } })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  let reply, requests = 0
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.hostname === 'firestore.googleapis.com') return route.fulfill({ json: { documents: [] }, headers: { 'Access-Control-Allow-Origin': '*' } })
    if (url.pathname === '/api/beeatrice') {
      const body = route.request().postDataJSON()
      requests++
      return route.fulfill(reply(body))
    }
    if (url.origin !== new URL(base).origin) return route.abort()
    const file = path.resolve('dist', '.' + (url.pathname === '/' ? '/index.html' : url.pathname))
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 })
  })
  const picks = (rows, more = []) => ({ options }) => {
    const at = (name) => options.findIndex((o) => o[0] === name)
    return { json: { kind: 'recommend', message: '', more: more.map(at), picks: rows.map(([name, why, quote]) => ({ index: at(name), why, quote })) } }
  }
  const chat = page.locator('.beeChat'), bar = page.locator('.beeResults')
  const openChat = () => page.getByRole('button', { name: /Ask Beeatrice/ }).last().click()
  const names = () => page.locator('.spell .spellName > span:first-child').allInnerTexts()
  const ask = async (question) => {
    if (!(await chat.isVisible())) await page.locator('.beeLaunch').click()
    await chat.locator('textarea').fill(question)
    await chat.getByRole('button', { name: /Find spells/ }).click()
    await bar.filter({ hasText: question.trim() }).waitFor()
    assert.ok(!(await chat.isVisible()), 'the chat makes way for the table')
  }
  const snap = (name) => process.env.QA_DIR && page.screenshot({ path: path.join(process.env.QA_DIR, name + '.png') })
  const fits = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'page overflows sideways')
  try {
    await page.goto(base)
    // The chat closes from outside, but not from its own edge or when a text selection ends outside.
    for (const width of [375, 1280]) {
      await page.setViewportSize({ width, height: 812 })
      await page.locator('.beeLaunch').click()
      const box = await chat.boundingBox()
      assert.ok(box.width >= Math.min(width * 0.9, 640), 'chat width ' + box.width)
      await page.waitForTimeout(350)
      await snap('chat-' + width)
      if (width === 375) {
        assert.ok(box.width === width && box.height > 811, 'on a phone the chat fills the screen ' + JSON.stringify(box))
        await page.getByRole('button', { name: 'Close Beeatrice' }).click()
        assert.ok(!(await chat.isVisible()))
        continue
      }
      await page.mouse.click(box.x + 6, box.y + box.height / 2)
      assert.ok(await chat.isVisible(), 'a click on the edge keeps the chat open')
      await page.mouse.move(box.x + 60, box.y + 60)
      await page.mouse.down()
      await page.mouse.move(3, 3)
      await page.mouse.up()
      assert.ok(await chat.isVisible(), 'dragging out keeps the chat open')
      await page.mouse.click(3, 3)
      assert.ok(!(await chat.isVisible()), 'a click outside closes the chat')
    }

    const betrayed = [['Enemies Abound', 'The target sees everyone as an enemy, so it turns on its own allies.', 'treats everyone it sees as an enemy'], ['Crown of Madness', 'A charmed creature must spend its action attacking whoever you choose.', 'direct it to attack someone nearby']]
    reply = picks(betrayed, ['Suggestion', 'Fear', 'Phantasmal Force'])
    for (const width of [320, 375, 768, 1280]) {
      await page.setViewportSize({ width, height: 812 })
      await ask('Level 7 wizard, make them think their friends betrayed them ' + width)
      assert.deepEqual(await names(), ['Enemies Abound', 'Crown of Madness', 'Suggestion', 'Fear', 'Phantasmal Force'])
      assert.match(await page.locator('#row-enemies-abound .beeWhy').innerText(), /turns on its own allies/)
      assert.equal(await page.locator('.beeWhy').count(), 2)
      await fits()
      // The artwork must not cover the answer's buttons.
      if (width > 760) {
        const [button, art] = [await bar.getByRole('button', { name: 'Close results' }).boundingBox(), await page.locator('.hero .art').boundingBox()]
        assert.ok(button.x + button.width <= art.x + 12, 'artwork covers the buttons at ' + width)
      }
      await page.waitForTimeout(350)
      await snap('table-' + width)
    }
    assert.equal(requests, 4, 'one request per question')
    // The answer sets real filters, and the player can narrow, sort, reload and go back.
    const tags = page.locator('.activeTags')
    assert.match(await tags.innerText(), /Beeatrice’s picks[\s\S]*Cantrips to level 4[\s\S]*Wizard/)
    await page.locator('#row-fear .spellName').click()
    await page.locator('#row-fear .details').waitFor()
    await page.getByLabel('Sort by', { exact: true }).selectOption('name')
    assert.equal((await names())[0], 'Crown of Madness')
    await page.getByLabel('Sort by', { exact: true }).selectOption('bee')
    await page.reload()
    await bar.waitFor()
    assert.match(await bar.innerText(), /betrayed them 1280/)
    assert.equal((await names())[0], 'Enemies Abound')
    await tags.getByRole('button', { name: /Beeatrice’s picks/ }).click()
    assert.equal(await bar.count(), 0)
    assert.ok((await names()).length > 20, 'without the picks, the filters show everything that fits')
    assert.match(await tags.innerText(), /Wizard/)
    await tags.getByRole('button', { name: 'Clear all' }).click()

    // Filters are enough here, so there is no list of picks.
    await ask('what are the new spells for warlock from the new world of warcraft book')
    assert.equal((await names()).length, 4)
    assert.doesNotMatch(await tags.innerText(), /picks/)
    assert.match(await tags.innerText(), /Warlock[\s\S]*World of Warcraft/)
    await snap('table-listing')
    await bar.getByRole('button', { name: 'Close results' }).click()
    assert.equal(await bar.count(), 0)
    assert.equal(await tags.count(), 0, 'closing restores the earlier view')
    // Back leaves the answer.
    await ask('list wizard ritual spells')
    await page.goBack()
    await page.locator('.spell').first().waitFor()
    assert.equal(await bar.count(), 0)

    // A named spell opens on its full entry, with the trigger before the description.
    await ask('What does Shield do?')
    await page.locator('#row-shield .details').waitFor()
    const headings = await page.locator('#row-shield .reading h3').allInnerTexts()
    assert.ok(headings.indexOf('Reaction trigger') === 0 && headings.indexOf('Description') === 1, headings.join())
    await page.waitForTimeout(500)
    await snap('spell-shield')

    // From a spellbook, results open in the library.
    await page.getByRole('button', { name: 'My Spellbooks' }).click()
    await page.setViewportSize({ width: 375, height: 812 })
    reply = picks([['Fear', 'הלחש מבריח קבוצה של אויבים בלי לגרום נזק.', 'Make creatures drop what they hold and flee']])
    await ask('אני רוצה להפחיד אויבים בלי לפגוע בהם')
    assert.equal(await page.locator('.beeWhy').evaluate((e) => getComputedStyle(e).direction), 'rtl')
    await snap('table-hebrew')

    // An answer without spells stays in the chat.
    reply = () => ({ json: { kind: 'unclear', limits: [], picks: [], more: [], message: 'What should it do?' } })
    await page.locator('.beeLaunch').click()
    await chat.getByRole('button', { name: 'New', exact: true }).click()
    await chat.locator('textarea').fill('help')
    await chat.getByRole('button', { name: /Find spells/ }).click()
    await chat.getByText('What should it do?').waitFor()
    // An earlier answer opens again without a new request.
    const before = requests
    await chat.getByLabel('Conversation', { exact: true }).selectOption({ index: 1 })
    await chat.locator('article', { hasText: 'betrayed them 1280' }).getByRole('button', { name: 'Show 5 spells in the table' }).click()
    assert.equal((await names()).length, 5)
    assert.equal(requests, before)

    for (const [status, json, text] of [[429, { code: 'daily_quota' }, /allowance is used up/], [503, { code: 'outage' }, /temporarily unavailable/], [503, { code: 'invalid_key' }, /site owner.*invalid_key/]]) {
      reply = () => ({ status, json })
      await ask('I want a big boom ' + json.code)
      assert.match(await bar.locator('.beeNotice').innerText(), text)
      assert.match(await bar.innerText(), /without AI/)
      assert.ok((await names()).length)
    }
    await snap('table-failure')
    reply = () => ({ status: 503, json: { code: 'outage' } })
    await ask('אני רוצה פיצוץ גדול')
    assert.match(await bar.locator('.beeNotice').innerText(), /אינו זמין/)

    // A shared link shows the picks without the sender's question.
    await page.evaluate(() => localStorage.clear())
    await page.goto(base + '?sort=bee&picks=fear,shield,not-a-spell')
    await bar.waitFor()
    assert.deepEqual(await names(), ['Fear', 'Shield'])
    assert.match(await bar.innerText(), /Spells picked by Beeatrice/)
    await openChat()
    await page.getByRole('button', { name: 'Clear history' }).click()
    assert.equal(await page.locator('.beeChat article').count(), 0)

    // A file attached while the saved conversations are still being read isn't lost.
    await page.addInitScript(() => {
      const setter = Object.getOwnPropertyDescriptor(IDBTransaction.prototype, 'oncomplete')
      Object.defineProperty(IDBTransaction.prototype, 'oncomplete', { ...setter, set(done) { setter.set.call(this, (e) => setTimeout(() => done.call(this, e), 1000)) } })
    })
    await page.goto(base)
    await openChat()
    await chat.locator('input[type=file]').setInputFiles({ name: 'early.txt', mimeType: 'text/plain', buffer: Buffer.from('Born on a storm-tossed ship.') })
    await page.waitForTimeout(1500)
    await chat.getByRole('button', { name: 'early.txt', exact: true }).waitFor()
    assert.deepEqual(errors, [])
    console.log('Beeatrice chat checks passed.')
  } catch (error) {
    console.error(errors)
    await snap('chat-error')
    throw error
  } finally {
    await browser.close()
  }
})().catch((error) => { console.error(error); process.exitCode = 1 })
