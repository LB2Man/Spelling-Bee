// The Tools menu: combinations, parties and what they lead to, on a computer and a phone.
const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  path = require('node:path'),
  axe = require('node:fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')
const base = 'http://localhost:4178/'
;(async () => {
  const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
  const errors = [],
    sent = []
  async function open(viewport) {
    const context = await b.newContext({ serviceWorkers: 'block', viewport }),
      page = await context.newPage()
    page.on('pageerror', (e) => errors.push(String(e)))
    page.setDefaultTimeout(5000)
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (url.hostname === 'firestore.googleapis.com') return route.fulfill({ json: { documents: [] }, headers: { 'Access-Control-Allow-Origin': '*' } })
      if (url.pathname.startsWith('/api/')) {
        sent.push(route.request().postData())
        return route.fulfill({ status: 503, json: { code: 'outage' } })
      }
      const root = path.resolve('dist'),
        file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname))
      return url.origin === new URL(base).origin && file.startsWith(root + path.sep) ? route.fulfill({ path: file }) : route.abort()
    })
    const box = page.locator('dialog[open]')
    return {
      page,
      box,
      click: (name) => box.getByRole('button', { name, exact: true }).first().click(),
      tool: async (name) => {
        await page.getByRole('button', { name: 'Tools', exact: true }).click()
        await box.getByRole('button', { name }).click()
      },
      check: async (label) => {
        await page.waitForTimeout(250)
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), label + ' overflows the page')
        assert.ok(await box.evaluate((d) => d.scrollWidth <= d.clientWidth + 1), label + ' overflows its window')
        await page.evaluate(axe)
        const found = await page.evaluate(() => window.axe.run('dialog[open]', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }))
        assert.deepEqual(found.violations.map((v) => v.id + ' ' + v.nodes[0].target), [], label)
        if (process.env.QA_DIR) await page.screenshot({ path: path.join(process.env.QA_DIR, 'tools-' + label + '.png') })
      },
    }
  }
  try {
    for (const [size, viewport] of [['wide', { width: 1200, height: 900 }], ['phone', { width: 390, height: 780 }]]) {
      const { page, box, click, tool, check } = await open(viewport)
      await page.goto(base + '?spell=hold-person')
      await page.getByRole('button', { name: 'Find combos' }).click()
      await box.locator('.combo').first().waitFor()
      assert.equal(await box.getByLabel('Spell', { exact: true }).inputValue(), 'Hold Person')
      const card = box.locator('.combo', { hasText: 'Fireball' }).first()
      await card.getByText('How it works').click()
      assert.match(await card.innerText(), /Cast Hold Person on your first turn[\s\S]*level 2 slot[\s\S]*concentration/)
      await check(size + '-combos')
      await box.getByLabel('Your class').selectOption('Cleric')
      assert.match(await box.locator('.combo').first().innerText(), /The Cleric/)
      await click('Control')
      await box.getByLabel('Spell', { exact: true }).fill('silence')
      await box.locator('.combo', { hasText: 'Web' }).first().waitFor()
      await box.locator('.combo h3 button', { hasText: 'Web' }).first().click()
      await page.locator('#row-web .detailTitle, #panel-web .detailTitle').first().waitFor()

      // A party of three.
      await tool(/Party Synergy/)
      await check(size + '-party-empty')
      const add = async (name, cls, level, spells) => {
        await click('Add someone')
        await box.getByLabel('Name', { exact: true }).fill(name)
        await box.getByLabel(/^Class/).selectOption(cls)
        await box.getByLabel('Level', { exact: true }).fill(String(level))
        for (const s of spells) {
          await box.getByLabel('Add a spell they know').fill(s)
          await box.locator('.knownSpells', { hasText: s }).waitFor()
        }
        if (spells.length) await check(size + '-member')
        await click('Save')
      }
      await add('Mira', 'Cleric', 5, ['Hold Person', 'Spirit Guardians', 'Healing Word'])
      await add('Tor', 'Wizard', 5, ['Fireball', 'Fly', 'Thunderwave'])
      await add('', 'Rogue', 5, [])
      await box.locator('.combo', { hasText: 'Mira and Tor' }).first().waitFor()
      await check(size + '-party')
      await box.getByLabel('Ask about your party').fill('How can I help our Rogue reach flying enemies?')
      await click('Ask')
      await box.getByRole('heading', { name: /Get Rogue there/ }).waitFor()
      assert.match(await box.locator('section', { hasText: 'Get Rogue there' }).innerText(), /Fly[\s\S]*Tor/)
      assert.match(await box.locator('.cover').innerText(), /Healing\s+Mira/)
      assert.equal(sent.length, 0, 'a party is worked out on the device')
      await click('Close')
      await page.reload()
      await tool(/Party Synergy/)
      assert.equal(await box.locator('.party li').count(), 3, 'the party is kept')
      // Something else goes to Beeatrice, without names and only once the player sends it.
      await box.getByLabel('Ask about your party').fill('Which spells suit a heist in the royal bank?')
      await click('Ask')
      const text = await box.locator('textarea').inputValue()
      assert.match(text, /Cleric 5, Wizard 5, Rogue 5.*heist/)
      assert.doesNotMatch(text, /Mira|Tor/)
      assert.equal(sent.length, 0)
      await page.close()
    }
    assert.deepEqual(errors, [])
    console.log('Combo Finder and Party Synergy checks passed on a computer and a phone.')
  } finally {
    await b.close()
  }
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
