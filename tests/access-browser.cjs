// Accessibility rules (axe-core) on every main screen, the keyboard path through the site, and returning to the
// same place in the list. Build first.
const { chromium } = require('playwright')
const path = require('node:path'), assert = require('node:assert/strict')
const base = 'http://localhost:4176/'
;(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
  const found = []
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 850 }, serviceWorkers: 'block', reducedMotion: 'reduce' })
    page.setDefaultTimeout(8000)
    page.on('pageerror', (e) => found.push(String(e)))
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (url.hostname === 'firestore.googleapis.com') return route.fulfill({ json: { documents: [] }, headers: { 'Access-Control-Allow-Origin': '*' } })
      if (url.pathname === '/api/beeatrice') return route.fulfill({ json: { kind: 'recommend', message: '', picks: [0, 1].map((index) => ({ index, why: 'It suits you.', quote: '' })), more: [2, 3, 4] } })
      if (url.origin !== new URL(base).origin) return route.abort()
      return route.fulfill({ path: path.resolve('dist', '.' + (url.pathname === '/' ? '/index.html' : url.pathname)) })
    })
    const check = async (screen) => {
      await page.waitForTimeout(250)
      if (!(await page.evaluate(() => !!window.axe))) await page.evaluate(require('axe-core').source)
      const { violations } = await page.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }))
      for (const v of violations) found.push(screen + ': ' + v.id + ' (' + v.nodes.length + ') ' + v.nodes[0].target + ' ' + (v.nodes[0].any[0]?.message || '').slice(0, 160))
    }
    const close = () => page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()))
    await page.goto(base)
    await page.locator('.spellName').first().waitFor()
    // The first Tab offers a way past the header.
    await page.keyboard.press('Tab')
    assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Skip to content')
    await page.keyboard.press('Enter')
    assert.equal(await page.evaluate(() => document.activeElement.id), 'content')
    await check('library')

    // A place far down the list survives a reload, the other page and Back.
    for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 900), await page.waitForTimeout(60)
    await page.waitForTimeout(300)
    const place = await page.evaluate(() => scrollY)
    assert.ok(place > 5000, 'the list did not scroll')
    const near = async (what) => {
      for (let tries = 0; Math.abs((await page.evaluate(() => scrollY)) - place) > 40; tries++) {
        assert.ok(tries < 30, what + ' lost the place: ' + (await page.evaluate(() => scrollY)) + ' instead of ' + place)
        await page.waitForTimeout(100)
      }
    }
    // A real click would first scroll up to the header, and the top would then be the place to return to.
    const go = (name) => page.getByRole('button', { name }).evaluate((b) => b.click())
    await page.reload()
    await page.locator('.spellName').first().waitFor()
    await near('a reload')
    await go('My Spellbooks')
    await page.getByText('Your first spellbook').waitFor()
    await check('spellbooks')
    await go('All Spells')
    await near('switching pages')
    await go('My Spellbooks')
    await page.getByText('Your first spellbook').waitFor()
    await page.goBack()
    await page.locator('.spellName').first().waitFor()
    await near('Back')

    // Opened spells are easy to find again.
    await page.locator('.brand').click()
    await page.getByLabel('Search spells').fill('fireball')
    await page.locator('#row-fireball .spellName').focus()
    await page.keyboard.press('Enter')
    await page.locator('#row-fireball .details').waitFor()
    await check('spell')
    await page.getByLabel('Search spells').fill('')
    await page.locator('.recent').getByRole('button', { name: 'Fireball' }).click()
    await page.locator('#row-fireball .details').waitFor()
    await page.locator('#row-fireball').getByRole('button', { name: 'Compare', exact: true }).click()
    await page.getByLabel('Search spells').fill('fire bolt')
    await page.locator('#row-fire-bolt .spellName').click()
    await page.locator('#row-fire-bolt').getByRole('button', { name: 'Compare', exact: true }).click()
    await page.getByRole('button', { name: 'Compare 2' }).click()
    await check('comparison')
    await close()
    await page.getByRole('button', { name: /^Advanced Filters/ }).click()
    await check('filters')
    await close()
    await page.getByRole('button', { name: 'Quick guide' }).click()
    await check('guide')
    await close()
    await page.locator('.beeLaunch').click()
    await page.getByLabel('Your question').fill('I am a level 7 wizard, I want ice')
    await page.getByRole('button', { name: /Find spells/ }).click()
    await page.locator('.beeResults').waitFor()
    await check('results')
    await page.locator('.beeLaunch').click()
    await check('conversation')
    // A spell named in an answer opens, and the same question can bring other spells.
    const first = page.locator('.beeSpells').first().getByRole('button')
    const names = await first.allInnerTexts()
    await page.getByRole('button', { name: 'Other spells' }).click()
    await page.locator('.beeResults').waitFor()
    await page.locator('.beeLaunch').click()
    assert.ok(!(await first.allInnerTexts()).some((n) => names.includes(n)), 'the same spells came back')
    const name = await first.nth(1).innerText()
    await first.nth(1).click()
    await page.locator('.opened .detailTitle', { hasText: name }).waitFor()
    await page.locator('.beeLaunch').click()
    await page.locator('.beeChat').getByLabel('Character', { exact: true }).selectOption('new')
    await check('character')
    await close()
    assert.deepEqual(found, [])
    console.log('Accessibility, keyboard and scroll checks passed.')
  } catch (error) {
    if (found.length) console.error(found.join('\n'))
    throw error
  } finally {
    await browser.close()
  }
})().catch((error) => { console.error(String(error).slice(0, 600)); process.exitCode = 1 })
