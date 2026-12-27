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
        await box.waitFor()
        await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))))
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), label + ' overflows the page')
        assert.ok(await box.evaluate((d) => d.scrollWidth <= d.clientWidth + 1), label + ' overflows its window')
        const crowded = await box.evaluate((d) => {
          const shown = (e) => e.getBoundingClientRect().height > 1, found = []
          // Blocks of a tool keep their distance, whatever order the style files load in.
          const blocks = [...d.querySelectorAll('.editor.tool > *')].filter(shown).map((e) => [e.className || e.tagName, e.getBoundingClientRect()])
          for (let i = 1; i < blocks.length; i++) if (blocks[i][1].top - blocks[i - 1][1].bottom < 10) found.push(blocks[i - 1][0] + ' touches ' + blocks[i][0])
          const controls = [...d.querySelectorAll('.editor.tool :is(button, input, select, summary)')].filter((e) => shown(e) && !e.closest('.pick'))
          for (const [i, one] of controls.entries()) for (const two of controls.slice(i + 1)) {
            const a = one.getBoundingClientRect(), b = two.getBoundingClientRect()
            if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) found.push('two controls overlap: ' + one.outerHTML.slice(0, 80) + ' and ' + two.outerHTML.slice(0, 80))
          }
          return found
        })
        assert.deepEqual(crowded, [], label)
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
      await box.locator('.party li').first().waitFor()
      assert.equal(await box.locator('.party li').count(), 3, 'the party is kept')
      // Something else goes to Beeatrice, without names and only once the player sends it.
      await box.getByLabel('Ask about your party').fill('Which spells suit a heist in the royal bank?')
      await click('Ask')
      const text = await box.locator('textarea').inputValue()
      assert.match(text, /Cleric 5, Wizard 5, Rogue 5.*heist/)
      assert.doesNotMatch(text, /Mira|Tor/)
      assert.equal(sent.length, 0)

      // The playground.
      await page.goto(base + '?spell=fireball')
      await page.getByRole('button', { name: 'Calculate damage' }).click()
      const answer = box.locator('.expected strong')
      await box.getByLabel('Save DC').fill('15')
      await box.getByLabel('Target’s save modifier').fill('2')
      assert.equal(await answer.innerText(), '22.3')
      await box.getByLabel('Fire damage').selectOption('immune')
      assert.equal(await answer.innerText(), '0')
      await box.getByLabel('Fire damage').selectOption('normal')
      await box.getByLabel('Targets').fill('3')
      assert.equal(await answer.innerText(), '66.9')
      await check(size + '-play')
      await box.locator('.chart').scrollIntoViewIfNeeded()
      await box.locator('.plot svg').focus()
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('ArrowRight')
      assert.match(await box.locator('.readout').innerText(), /damage[\s\S]*%/)
      await check(size + '-play-chart')
      await box.getByLabel('Add a spell to compare').fill('Lightning Bolt')
      await box.locator('.versus li').nth(1).waitFor()
      await box.getByLabel('Add a spell to compare').fill('Scorching Ray')
      await box.locator('.versus li').nth(2).waitFor()
      await click('By Armor Class')
      await box.getByText('Show as a table').click()
      assert.equal(await box.locator('.chartTable tbody tr').count(), 19)
      await box.getByText('Show as a table').click()
      await click('By slot')
      await box.locator('.chart').scrollIntoViewIfNeeded()
      await check(size + '-play-compare')
      await box.getByLabel('Spell', { exact: true }).fill('Wish')
      await box.getByLabel('Spell', { exact: true }).fill('Prismatic Spray')
      await box.getByText('No calculation for Prismatic Spray.').waitFor()
      await box.getByLabel('Spell', { exact: true }).fill('Burning Hands')
      await click('Area map')
      const map = box.locator('.map'),
        status = box.locator('.areaMap [role=status]')
      const tap = async (x, y) => {
        const r = await map.boundingBox()
        await map.click({ position: { x: ((x + 0.5) / 20) * r.width, y: ((y + 0.5) / 15) * r.height } })
      }
      await click('Add enemy')
      await tap(6, 7)
      assert.match(await status.innerText(), /1 enemy, 0 friends/)
      await click('Aim')
      await tap(4, 2)
      assert.match(await status.innerText(), /0 enemies/)
      await click('Add friend')
      await map.focus()
      await page.keyboard.press('ArrowUp')
      await page.keyboard.press('Enter')
      assert.equal(await box.locator('.map .friend').count(), 2, 'the keyboard adds a creature')
      await click('Aim')
      await tap(12, 7)
      await check(size + '-area')
      await box.getByRole('button', { name: /Calculate damage for 1 enemy/ }).click()
      assert.equal(await box.getByLabel('Targets').inputValue(), '1')
      assert.equal(sent.length, 0, 'the playground asks nobody')
      await page.close()
    }
    assert.deepEqual(errors, [])
    console.log('Combo Finder, Party Synergy and Spell Playground checks passed on a computer and a phone.')
  } finally {
    await b.close()
  }
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
