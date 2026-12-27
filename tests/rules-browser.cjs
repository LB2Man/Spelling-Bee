// The Rules Assistant in the chat: written answers, exact quotes, both editions, AI answers and offline use.
const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  path = require('node:path'),
  axe = require('node:fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')
const base = 'http://localhost:4179/'
;(async () => {
  const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
  const errors = [], sent = []
  let reply = () => ({ status: 503, json: { code: 'outage' } })
  const snap = (page, name) => process.env.QA_DIR && page.screenshot({ path: path.join(process.env.QA_DIR, name + '.png') })
  try {
    for (const viewport of [{ width: 1280, height: 850 }, { width: 375, height: 812 }]) {
      const phone = viewport.width < 500, context = await b.newContext({ serviceWorkers: 'block', viewport }), page = await context.newPage()
      page.on('pageerror', (e) => errors.push(String(e)))
      page.setDefaultTimeout(5000)
      await context.route('**/*', (route) => {
        const url = new URL(route.request().url())
        if (url.hostname === 'firestore.googleapis.com') return route.fulfill({ json: { documents: [] }, headers: { 'Access-Control-Allow-Origin': '*' } })
        if (url.pathname.startsWith('/api/')) {
          sent.push(route.request().postDataJSON())
          return route.fulfill(reply(sent.at(-1)))
        }
        const root = path.resolve('dist'), file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname))
        return url.origin === new URL(base).origin && file.startsWith(root + path.sep) ? route.fulfill({ path: file }) : route.abort()
      })
      const chat = page.locator('.beeChat'), last = chat.locator('article').first()
      const ask = async (question) => {
        await chat.locator('textarea').fill(question)
        await chat.locator('form > button:last-child').click()
        await last.filter({ hasText: question }).waitFor()
      }
      await page.goto(base)
      await page.getByRole('button', { name: 'Tools', exact: true }).first().click()
      await page.getByRole('button', { name: /Rules Assistant/ }).click()
      await chat.waitFor()
      assert.equal(await chat.getByRole('button', { name: 'Ask about rules' }).getAttribute('aria-pressed'), 'true')
      assert.equal(await chat.getByLabel('Highest spell level').count(), 0, 'spell limits make way')

      sent.length = 0
      await ask('Can I cast Healing Word and Cure Wounds on the same turn?')
      assert.equal(sent.length, 0, 'a written answer needs no AI')
      assert.ok(await chat.isVisible(), 'the answer stays in the chat')
      await last.getByText(/don’t fit in one turn/).waitFor()
      await last.getByText('Rules as written').waitFor()
      await last.locator('summary').click()
      await last.getByText('On a turn, you can expend only one spell slot to cast a spell.').waitFor()
      assert.match(await last.locator('figcaption').first().innerText(), /SRD 5\.2\.1 \(2024 rules\), page 105/)
      await snap(page, 'rules-' + viewport.width)
      await last.getByRole('button', { name: '2014 rules' }).click()
      await last.getByText(/only a cantrip with a casting time of 1 action is allowed\./).waitFor()
      assert.match(await last.locator('figcaption').first().innerText(), /SRD 5\.1 \(2014 rules\), page 101/)

      // Without the AI, the closest passages are shown as they stand.
      await ask('How does surprise work?')
      await last.getByText(/temporarily unavailable/).waitFor()
      await last.locator('blockquote').first().waitFor()
      assert.equal(sent.at(-1).mode, 'rules')
      reply = () => ({ json: { short: 'You have Disadvantage on Initiative.', explanation: 'Being unaware when combat starts gives Disadvantage on the roll.', example: '', exceptions: [], uses: [0], certain: 'clear' } })
      await last.getByRole('button', { name: 'Ask again' }).click()
      await last.getByText('You have Disadvantage on Initiative.').waitFor()
      await last.getByText(/Explained by Gemini/).first().waitFor()

      // The chat tells the two kinds of questions apart by itself.
      await chat.getByRole('button', { name: 'Choose spells' }).click()
      await ask('Can I cast a spell while grappled?')
      await last.getByText(/Neither Grappled nor Restrained stops you/).waitFor()
      await page.evaluate(axe)
      const found = await page.evaluate(() => window.axe.run('.beeChat', { runOnly: ['wcag2a', 'wcag2aa'] }).then((r) => r.violations.map((v) => v.id + ': ' + v.nodes[0].html.slice(0, 120))))
      assert.deepEqual(found, [])
      assert.ok(await page.evaluate(() => { const c = document.querySelector('.beeChat'); return c.scrollWidth <= c.clientWidth }), 'nothing overflows')
      if (phone) await snap(page, 'rules-chat-phone')

      // A question answered with spells can be sent to the rulebook instead.
      reply = () => ({ status: 503, json: { code: 'outage' } })
      await chat.locator('textarea').fill('Can I cast something through a familiar?')
      await chat.getByRole('button', { name: /Find spells →/ }).click()
      await page.locator('.beeResults').waitFor()
      await page.locator('.beeLaunch').click()
      await last.getByRole('button', { name: 'Answer from the rules' }).click()
      await last.locator('.ruling').waitFor()
      await page.reload()
      await page.locator('.beeLaunch').click()
      await last.locator('.ruling').waitFor()
      await context.close()
    }
    assert.deepEqual(errors, [])
    console.log('Rules Assistant checks passed')
  } finally {
    await b.close()
  }
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
