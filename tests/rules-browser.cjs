// The Rules Assistant, in its own window and in the chat: written answers, exact quotes, both editions, AI answers and offline use.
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
      const tool = page.locator('dialog[open]')
      const look = async (question) => {
        await tool.getByLabel('Your rules question').fill(question)
        await tool.getByRole('button', { name: 'Ask', exact: true }).click()
      }
      const accessible = async (where) => {
        await page.evaluate(axe)
        const found = await page.evaluate((w) => window.axe.run(w, { runOnly: ['wcag2a', 'wcag2aa'] }).then((r) => r.violations.map((v) => v.id + ': ' + v.nodes[0].html.slice(0, 120))), where)
        assert.deepEqual(found, [])
      }
      sent.length = 0
      await look('Can I concentrate on two spells at once?')
      await tool.getByText(/^No\./).waitFor()
      await tool.getByText('Rules as written · 2024 rules').waitFor()
      assert.equal(sent.length, 0, 'a written answer needs no AI')
      const source = tool.locator('.sources').first()
      assert.match(await source.innerText(), /Source: Player’s Handbook \(2024\)[\s\S]*Rules Glossary, “Concentration”[\s\S]*SRD 5\.2\.1\), page 179/)
      assert.match(await source.locator('a').first().getAttribute('href'), /^https:\/\/media\.dndbeyond\.com\/.*#page=179$/)
      await accessible('dialog[open]')
      await snap(page, 'rules-window-' + viewport.width)

      // An official clarification is named as one, with its link and no invented page.
      await look('Can Dispel Magic remove a skeleton from Animate Dead?')
      await tool.getByText('Official clarification · 2024 rules').waitFor()
      assert.match(await source.innerText(), /Sage Advice Compendium \(2025\)/)
      assert.doesNotMatch(await source.innerText(), /page/)
      // The preference is kept, and 2014 answers come from 2014 books.
      await look('Can I cast Healing Word and Cure Wounds on the same turn?')
      await tool.getByText('Rules as written · 2024 rules').waitFor()
      await tool.getByLabel('Rules preference').selectOption('2014')
      await tool.getByText('Rules as written · 2014 rules').waitFor()
      assert.match(await source.innerText(), /Player’s Handbook \(2014\)[\s\S]*SRD 5\.1\), page 101/)
      await page.reload()
      await page.getByRole('button', { name: 'Tools', exact: true }).first().click()
      await page.getByRole('button', { name: /Rules Assistant/ }).click()
      assert.equal(await tool.getByLabel('Rules preference').inputValue(), '2014')
      await tool.getByLabel('Rules preference').selectOption('2024')
      await tool.getByRole('button', { name: 'Close' }).click()

      // From a combination to the rule behind it, and back.
      await page.goto(base + '?spell=hold-person')
      await page.getByRole('button', { name: 'Find combos' }).click()
      const combo = tool.locator('.combo').first()
      await combo.getByText('How it works').click()
      await combo.getByRole('button', { name: /rule/i }).first().click()
      await page.getByRole('heading', { name: 'Rules Assistant' }).waitFor()
      await page.locator('.rulesAnswer .ruling').waitFor()
      await page.locator('dialog[open]').last().getByRole('button', { name: 'Close' }).click()
      await combo.waitFor()
      await tool.getByRole('button', { name: 'Close' }).click()

      // The chat tells rules questions from spell questions by itself.
      await page.locator('.beeLaunch').click()
      sent.length = 0
      await ask('Can I cast Healing Word and Cure Wounds on the same turn?')
      assert.equal(sent.length, 0, 'a written answer needs no AI')
      assert.ok(await chat.isVisible(), 'the answer stays in the chat')
      await last.getByText(/don’t fit in one turn/).first().waitFor()
      await last.getByText('Read the exact words').first().click()
      await last.getByText('On a turn, you can expend only one spell slot to cast a spell.').waitFor()
      await snap(page, 'rules-' + viewport.width)

      // Without the AI, the closest passages are shown as they stand.
      await ask('What does the prone condition do?')
      await last.getByText(/temporarily unavailable/).waitFor()
      await last.locator('blockquote').first().waitFor()
      assert.equal(sent.at(-1).mode, 'rules')
      reply = () => ({ json: { short: 'You have Disadvantage on Initiative.', explanation: 'Being unaware when combat starts gives Disadvantage on the roll.', example: '', exceptions: [], uses: [0], certain: 'clear' } })
      await last.getByRole('button', { name: 'Ask again' }).click()
      await last.getByText('You have Disadvantage on Initiative.').waitFor()
      await last.getByText(/Gemini explained this/).first().waitFor()

      await ask('Can I cast a spell while grappled?')
      await last.getByText(/Neither Grappled nor Restrained stops you/).waitFor()
      await accessible('.beeChat')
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
