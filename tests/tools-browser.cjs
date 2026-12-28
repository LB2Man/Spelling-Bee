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
          // Whatever is inside a closed fold is not on the screen.
          const shown = (e) => e.checkVisibility() && e.getBoundingClientRect().height > 1, found = []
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
    await Promise.all([['wide', { width: 1200, height: 900 }], ['phone', { width: 390, height: 780 }]].map(async ([size, viewport]) => {
      const { page, box, click, tool, check } = await open(viewport)
      await page.goto(base + '?spell=hold-person')
      await page.getByRole('button', { name: 'Find combos' }).click()
      await box.locator('.combo').first().waitFor()
      assert.equal(await box.getByLabel('Spell', { exact: true }).inputValue(), 'Hold Person')
      const card = box.locator('.combo', { hasText: 'Fireball' }).first()
      await card.getByText('How it works').click()
      assert.match(await card.innerText(), /Cast Hold Person on your first turn[\s\S]*Level 2 · Concentration/)
      await check(size + '-combos')
      await box.getByText('Advanced filters').click()
      await box.getByLabel('Who is casting').selectOption('Cleric')
      await check(size + '-combo-filters')
      assert.ok(await box.locator('.combo').count())
      await click('Control')
      await box.getByLabel('Spell', { exact: true }).fill('silence')
      await box.locator('.combo', { hasText: 'Web' }).first().waitFor()
      // Interchangeable spells share a card, and choosing another shows its own steps.
      await click('All')
      await box.getByLabel('Who is casting').selectOption('')
      await box.getByLabel('Spell', { exact: true }).fill('fire bolt')
      const shared = box.locator('.combo', { has: page.locator('.swap') }).first()
      await shared.getByText('How it works').click()
      const next = await shared.locator('.swap option').nth(1).innerText()
      await shared.locator('.swap select').selectOption({ index: 1 })
      assert.ok((await shared.locator('h3').innerText()).includes(next || '?') && (await shared.locator('ol').innerText()).includes(next))
      await check(size + '-combo-swap')
      await box.getByLabel('Spell', { exact: true }).fill('silence')
      const web = box.locator('.combo', { hasText: 'Web' }).first()
      await web.getByText('How it works').click()
      await web.locator('.comboSpells').getByRole('button', { name: 'Web', exact: true }).click()
      await page.locator('#row-web .detailTitle, #panel-web .detailTitle').first().waitFor()

      // A party of three.
      await tool(/Party Synergy/)
      await check(size + '-party-empty')
      const add = async (name, cls, level, spells) => {
        await click('Add party member')
        await box.getByRole('button', { name: /Enter their details/ }).click()
        await box.getByLabel('Name', { exact: true }).fill(name)
        await box.getByLabel(/^Class/).selectOption(cls)
        await box.getByLabel('Level', { exact: true }).fill(String(level))
        for (const s of spells) {
          await box.getByLabel('Add a spell they have').fill(s)
          await box.locator('.knownSpells', { hasText: s }).waitFor()
        }
        if (spells.length) await check(size + '-member')
        await click('Add to party')
      }
      await add('Mira', 'Cleric', 5, ['Hold Person', 'Spirit Guardians', 'Healing Word'])
      await add('Tor', 'Wizard', 5, ['Fireball', 'Fly', 'Thunderwave'])
      await add('', 'Rogue', 5, [])
      assert.equal(await box.getByText(/JSON/i).count(), 0)
      assert.doesNotMatch(await box.locator('.members li').last().innerText(), /no spells/, 'a Rogue isn’t told to add spells')
      await click('Find party synergies')
      await box.locator('.combo', { hasText: 'Mira and Tor' }).first().waitFor()
      await check(size + '-party')
      await box.getByLabel('Your question about the party').fill('How can I help our Rogue reach flying enemies?')
      await click('Ask')
      await box.getByRole('heading', { name: /Get Rogue there/ }).waitFor()
      assert.match(await box.locator('section', { hasText: 'Get Rogue there' }).innerText(), /Fly[\s\S]*Tor/)
      await box.getByText('Who covers what').click()
      assert.match(await box.locator('.cover').innerText(), /Healing\s+Mira/)
      assert.equal(sent.length, 0, 'a party is worked out on the device')
      await click('Close')
      await page.reload()
      await tool(/Party Synergy/)
      await box.locator('.members li').first().waitFor()
      assert.equal(await box.locator('.members li').count(), 3, 'the party is kept')
      await click('Find party synergies')
      // Something else goes to Beeatrice, without names and only once the player sends it.
      await box.getByLabel('Your question about the party').fill('Which spells suit a heist in the royal bank?')
      await click('Ask')
      const text = await box.locator('textarea').inputValue()
      assert.match(text, /Cleric 5, Wizard 5, Rogue 5.*heist/)
      assert.doesNotMatch(text, /Mira|Tor/)
      assert.equal(sent.length, 0)

      // The playground.
      await page.goto(base + '?spell=fireball')
      await page.getByRole('button', { name: 'Calculate damage' }).click()
      const answer = box.locator('.expected strong')
      await box.getByText('Your numbers and resistances').click()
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

      // One character serves every tool, and a sheet is checked before anybody joins.
      await click('Close')
      await tool(/Party Synergy/)
      await click('Add party member')
      await box.locator('input[type=file]').setInputFiles({ name: 'ada.txt', mimeType: 'text/plain', buffer: Buffer.from('Character name: Ada\nClass: Sorcerer 9\nIntelligence 10\nCharisma 18\nSpells: Fireball, Haste, Shield') })
      await box.getByText(/Read from ada\.txt\. Check every field/).waitFor()
      assert.equal(await box.getByLabel('Name', { exact: true }).inputValue(), 'Ada')
      assert.equal(await box.getByLabel('Level', { exact: true }).inputValue(), '9')
      await box.locator('.knownSpells', { hasText: 'Haste' }).waitFor()
      await check(size + '-sheet')
      await box.getByLabel(/Also save as one of my characters/).check()
      await click('Add to party')
      await box.locator('.members li', { hasText: 'Ada' }).waitFor()
      assert.equal(await box.locator('.members li').count(), 4)
      await click('Remove Ada')
      await box.locator('.members li', { hasText: 'Ada' }).waitFor({ state: 'detached' })
      await click('Add party member')
      await box.getByRole('button', { name: /^Ada/ }).click()
      await box.locator('.members li', { hasText: /Ada[\s\S]*3 spells/ }).waitFor()
      await page.goto(base + '?spell=fireball')
      await page.getByRole('button', { name: 'Calculate damage' }).click()
      await box.getByText('Your numbers and resistances').click()
      await box.getByLabel('Use a character').selectOption({ label: 'Ada' })
      assert.equal(await box.getByLabel('Save DC').inputValue(), '16')
      assert.equal(await box.getByLabel('Character level').inputValue(), '9')
      assert.equal(sent.length, 0, 'a character sheet is sent nowhere')
      await page.close()
    }))
    assert.deepEqual(errors, [])
    console.log('Combo Finder, Party Synergy and Spell Playground checks passed on a computer and a phone.')
  } finally {
    await b.close()
  }
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
