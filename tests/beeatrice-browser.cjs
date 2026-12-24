// Chat checks in a real browser with a simulated AI. Build first. QA_DIR saves screenshots.
const { chromium } = require('playwright')
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict')
const base = 'http://localhost:4176/'
;(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  let reply, ideas = ['Enemies Abound', 'Crown of Madness', 'Fear']
  const steps = []
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.hostname === 'firestore.googleapis.com') return route.fulfill({ json: { documents: [] }, headers: { 'Access-Control-Allow-Origin': '*' } })
    if (url.pathname === '/api/beeatrice') {
      const body = route.request().postDataJSON()
      steps.push(body.step)
      return route.fulfill(body.step === 'understand' && ideas ? { json: { kind: 'recommend', message: '', goal: 'x', characters: [], ideas, terms: [] } } : reply(body))
    }
    if (url.origin !== new URL(base).origin) return route.abort()
    const file = path.resolve('dist', '.' + (url.pathname === '/' ? '/index.html' : url.pathname))
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 })
  })
  const picks = (...rows) => ({ options }) => ({ json: { message: '', picks: rows.map(([name, reason]) => ({ index: options.findIndex((o) => o[0] === name), reason })) } })
  const ask = async (question) => {
    await page.locator('.beeChat textarea').fill(question)
    await page.locator('.beeChat form').getByRole('button', { name: /Find spells/ }).click()
    await page.locator('.beeChat article > b').first().filter({ hasText: question }).waitFor()
    return page.locator('.beeChat article').first()
  }
  const snap = (name) => process.env.QA_DIR && page.screenshot({ path: path.join(process.env.QA_DIR, name + '.png') })
  // A spell name must keep its line: no squeezing into a narrow column beside the reason.
  const readable = async (turn) => {
    for (const card of await turn.locator('summary').all()) {
      const name = await card.locator('strong').boundingBox(), reason = await card.locator('.beeReason').boundingBox()
      assert.ok(name.height < 30, 'spell name wrapped: ' + name.height)
      assert.ok(reason.y >= name.y + name.height, 'reason beside name')
    }
    const panel = await page.locator('.beeChat').evaluate((e) => [e.scrollWidth, e.clientWidth])
    assert.ok(panel[0] <= panel[1], 'chat overflows sideways')
  }
  try {
    await page.goto(base)
    await page.getByRole('button', { name: /Ask Beeatrice/ }).click()

    reply = picks(['Enemies Abound', 'The target sees everyone as an enemy, so it turns on its own allies.'], ['Crown of Madness', 'A charmed creature must spend its action attacking whoever you choose.'])
    for (const width of [320, 375, 768, 1280]) {
      await page.setViewportSize({ width, height: 812 })
      await readable(await ask('Make them think their friends betrayed them ' + width))
      await snap('chat-' + width)
    }
    await page.setViewportSize({ width: 375, height: 812 })

    reply = picks(['Fear', 'הלחש מבריח קבוצה של אויבים בלי לגרום נזק.'])
    const hebrew = await ask('אני רוצה להפחיד אויבים בלי לפגוע בהם')
    await readable(hebrew)
    assert.equal(await hebrew.locator('.beeReason').evaluate((e) => getComputedStyle(e).direction), 'rtl')
    await snap('chat-hebrew')

    assert.deepEqual(steps.slice(0, 2), ['understand', 'pick'])
    ideas = null
    for (const [status, json, text] of [[429, { code: 'daily_quota' }, /allowance is used up/], [503, { code: 'outage' }, /temporarily unavailable/], [503, { code: 'invalid_key' }, /site owner.*invalid_key/]]) {
      reply = () => ({ status, json })
      const turn = await ask('I want a big boom ' + json.code)
      assert.match(await turn.locator('.beeNotice').innerText(), text)
      assert.match(await turn.innerText(), /without AI/)
      assert.ok(await turn.locator('summary').count())
    }
    await snap('chat-failure')
    reply = () => ({ status: 503, json: { code: 'outage' } })
    assert.match(await (await ask('אני רוצה פיצוץ גדול')).locator('.beeNotice').innerText(), /אינו זמין/)
    await snap('chat-failure-hebrew')

    await page.getByRole('button', { name: 'Clear history' }).click()
    assert.equal(await page.locator('.beeChat article').count(), 0)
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
