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
    // Drafts, checks, preview, comparison, duplicates and earlier versions.
    await label('Show spells').selectOption('All')
    await find('Fireball')
    await p.locator('.editList button').first().click()
    await label('Description').fill('Each creature in a 20-foot-radius Sphere makes a Constitution saving throw or takes 6d6 Cold damage.')
    await label('Quick summary').fill('Deal 6d6 cold damage.')
    await click('Fix damage')
    await click('Fix damage type')
    await click('Fix saving throw')
    await p.getByText('The description and the filter details agree.').waitFor()
    await click('Preview')
    assert.match(await p.locator('.preview').innerText(), /6d6[\s\S]*Constitution[\s\S]*6d6 Cold damage/)
    await click('Changes')
    assert.match(await p.locator('.differences').innerText(), /8d6[\s\S]*Constitution/)
    await click('Save draft')
    await p.getByText(/Draft of Fireball saved/).waitFor()
    await click('Close')
    await label('Search spells').fill('fireball')
    await p.locator('#row-fireball .spellName').click()
    await p.getByText(/A bright streak/).first().waitFor()
    assert.equal(await p.getByText(/6d6 Cold damage/).count(), 0, 'players don’t see a draft')
    await openPanel()
    await label('Show spells').selectOption('Drafts')
    await p.locator('.editList button').first().click()
    await p.getByText(/You are editing a draft/).waitFor()
    await click('Save preview')
    await click('Save locally')
    await p.getByText('No matching spells.').waitFor()
    await label('Show spells').selectOption('All')
    await p.locator('.editList button').first().click()
    await label('Description').fill('A second version for 6d6 Cold damage and a Constitution saving throw.')
    await click('Save preview')
    await click('Save locally')
    await p.locator('.editList button').first().click()
    await click('History')
    assert.equal(await p.locator('.people li').count(), 3 + 1)
    await p.locator('.people li').nth(1).getByRole('button', { name: 'Compare' }).click()
    assert.match(await p.locator('.differences').innerText(), /A second version/)
    await p.locator('.people li').nth(1).getByRole('button', { name: 'Use this version' }).click()
    assert.match(await label('Description').inputValue(), /20-foot-radius/)
    await click('Duplicate')
    assert.equal(await label('Spell name').inputValue(), 'Fireball (copy)')
    await label('Spell name').fill('Frost Bloom')
    await click('Save preview')
    await click('Save locally')
    await find('Frost Bloom')
    await p.locator('.editList button').waitFor()
    await find('Fireball')
    assert.equal(await p.locator('.editList button').count(), 2, 'Fireball and Delayed Blast Fireball stay')
    await p.locator('.editList button').first().click()
    await click('Restore original')
    await click('Restore original')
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
