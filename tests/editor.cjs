const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  path = require('path')
;(async () => {
  const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' }),
    p = await b.newPage(),
    errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(4000)
  const click = (name) => p.getByRole('button', { name, exact: true }).click(),
    label = (n) => p.getByLabel(n, { exact: true }),
    find = (s) => label('Find a spell to edit').fill(s)
  // The floating chat button covers the corner until the page is scrolled to its end.
  const openPanel = async () => {
    await p.waitForTimeout(350)
    await p.evaluate(() => scrollTo(0, document.body.scrollHeight))
    await click('DM panel')
  }
  try {
    const rows = require('../src/data/catalog.json').spells
    for (const x of rows)
      assert(x.summary?.trim() && x.summary.length < x.description.length, x.id)
    await p.goto(
      require('url').pathToFileURL(path.resolve(process.env.OFFLINE_HTML || '../outputs/Spelling-Bee.html'))
        .href,
    )
    await label('Search spells').fill('fireball')
    await p.locator('#row-fireball .spellName').click()
    await click('Show summary')
    assert.match(await p.locator('.briefText').innerText(), /8d6/)
    await click('Hide summary')
    await openPanel()
    await find('Fireball')
    await p.locator('.editList button').first().click()
    await label('Description').fill('A new burst of 6d6 fire.')
    await label('Quick summary').fill('6d6 fire')
    await click('Save preview')
    await click('Save locally')
    await click('Close')
    await p.reload()
    await p.locator('#row-fireball .spellName').click()
    await p.getByText('A new burst of 6d6 fire.').waitFor()
    await click('View original')
    await p.getByText(/A bright streak/).waitFor()
    await openPanel()
    await find('Fireball')
    await p.locator('.editList button').first().click()
    await click('Restore original')
    await click('Restore original')
    await click('New spell')
    await label('Spell name').fill('Honey ward')
    await label('Description').fill('Bees gather to protect you.')
    await label('Quick summary').fill('Gain protection.')
    await click('Save preview')
    await click('Save locally')
    await find('Honey ward')
    await p.locator('.editList button').click()
    await label('Hide from players').check()
    await click('Save preview')
    await click('Save locally')
    await p.getByLabel('Show spells', { exact: true }).selectOption('Hidden')
    await p.locator('.editList button').click()
    await click('Remove spell')
    await click('Remove spell')
    await click('Close')
    await p.setViewportSize({ width: 390, height: 850 })
    await label('Search spells').fill('absorb elements')
    await p.locator('#row-absorb-elements .spellName').click()
    await click('Show summary')
    assert.match(await p.locator('.briefText').innerText(), /Resist/)
    await openPanel()
    await click('New spell')
    assert(
      await p
        .locator('.editor')
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    )
    assert.deepEqual(errors, [])
    console.log(
      'Descriptions, summaries, original, editing, hiding, homebrew, persistence and mobile checks passed.',
    )
  } catch (e) {
    console.log(
      errors,
      await p
        .locator('dialog')
        .innerText({ timeout: 200 })
        .catch(() => ''),
    )
    throw e
  } finally {
    await b.close()
  }
})()
