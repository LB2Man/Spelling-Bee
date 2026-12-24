// Run with Playwright installed. Serve only the compiled files inside the isolated browser context.
const { chromium } = require('playwright')
const fs = require('node:fs'),
  assert = require('node:assert/strict')
const path = require('node:path')
const base = 'http://localhost:4176/'
;(async () => {
  const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
  const context = await b.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })
  const p = await context.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  p.setDefaultTimeout(3500)
  await p.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if(url.origin==='https://firestore.googleapis.com' && url.pathname.endsWith('/documents/spellChanges') && route.request().method()==='GET') return route.fulfill({json:{documents:[]},headers:{'Access-Control-Allow-Origin':'*'}})
    if (url.origin !== new URL(base).origin) {
      errors.push('External request ' + url.origin)
      return route.abort()
    }
    const root = path.resolve('dist'),
      file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname))
    if (!file.startsWith(root + path.sep)) return route.abort()
    await route.fulfill({ path: file })
  })
  const byName = (name) => p.getByRole('button', { name, exact: true }).first()
  const click = (name) => byName(name).click()
  const sel = (s) => p.locator(s).first()
  const input = sel('.search input')
  const q = (t) => input.fill(t)
  const snap = async (name) => {
    await p.waitForTimeout(310)
    if (process.env.QA_DIR) await p.screenshot({ path: path.join(process.env.QA_DIR, name + '.png') })
  }
  const fits = async () =>
    assert.ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      'viewport overflow ' + p.viewportSize().width,
    )
  try {
    await p.goto(base)
    await sel('.row').waitFor()
    assert.equal(await sel('.count strong').innerText(), '664')
    for (const width of [
      320, 360, 390, 480, 630, 631, 760, 768, 850, 900, 921, 960, 1024, 1091, 1120, 1280, 1440, 1920,
    ]) {
      await p.setViewportSize({ width, height: 880 })
      await fits()
    }
    await p.setViewportSize({ width: 1360, height: 920 })
    await p.keyboard.press('/')
    assert.equal(await input.evaluate((e) => e === document.activeElement), true)
    await q('firebal')
    assert.equal(await sel('.spellName').innerText(), 'Fireball')
    await q('feeblemind')
    assert.equal(await sel('.spellName').innerText(), 'Befuddlement')
    await q('acezzzxzzx')
    await sel('.empty').waitFor()
    await p.keyboard.press('Escape')
    assert.equal(await input.inputValue(), '')
    await click('All Classes')
    await click('Wizard')
    await click('All Schools')
    await click('Evocation')
    await click('Abjuration')
    await click('All Levels')
    await click('Level 1')
    await click('Level 2')
    await click('Level 3')
    await click('More Filters')
    await p.locator('dialog[open] details').getByText('Action', { exact: true }).click()
    await snap('filters')
    await sel('dialog[open] .gold').click()
    await click('Copy filtered link')
    const link = await p.evaluate(() => navigator.clipboard.readText())
    assert.ok(link.includes('Wizard') && link.includes('Evocation') && link.includes('Abjuration'))
    const count = await sel('.count strong').innerText()
    await p.goto(link)
    await sel('.spellName').waitFor()
    assert.equal(count, await sel('.count strong').innerText())
    assert.ok(+count > 2)
    await click('Sort by Level')
    await click('Reverse sort direction')
    assert.equal(await sel('.lvl').innerText(), '3rd')
    await click('Clear all')
    await q('fire')
    await sel('#row-fireball .spellName').click()
    await sel('#row-fire-bolt .spellName').click()
    assert.equal(await p.locator('.opened').count(), 2)
    await sel('#row-fireball .spellName').scrollIntoViewIfNeeded()
    await snap('details')
    await sel('#row-fireball .detailActions button:nth-child(2)').click()
    const deep = await p.evaluate(() => navigator.clipboard.readText())
    assert.equal(deep, base + '?spell=fireball')
    await p.goto(deep)
    await sel('#row-fireball .details').waitFor()
    await p.reload()
    await sel('#row-fireball .details').waitFor()
    assert.match(await sel('#row-fireball .details').innerText(), /8d6/)
    await click('Save Fireball')
    await sel('dialog[open] input').fill('First')
    await click('Create & save')
    await p.reload()
    await sel('.chosen').waitFor()
    await q('shield')
    await click('Save Shield')
    assert.equal(await sel('#row-shield .spellName').getAttribute('aria-expanded'), 'false')
    await click('My Spellbooks')
    await click('Prepare Shield')
    await p.reload()
    await sel('.prepare.chosen').waitFor()
    await snap('books')
    const event = p.waitForEvent('download')
    await click('Export spellbook')
    const file = await event
    const json = fs.readFileSync(await file.path(), 'utf8')
    assert.deepEqual(JSON.parse(json).book.prepared, ['shield'])
    await click('Duplicate spellbook')
    await sel('dialog[open] .gold').click()
    await click('Rename spellbook')
    await sel('dialog[open] input').fill('Second')
    await click('Rename')
    await click('Delete spellbook')
    await click('Cancel')
    await click('Delete spellbook')
    await sel('dialog[open] .danger').click()
    await sel('input[type=file]').setInputFiles({
      name: 'book.json',
      mimeType: 'application/json',
      buffer: Buffer.from(json),
    })
    await sel('option:has-text("imported")').waitFor({ state: 'attached' })
    await sel('input[type=file]').setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from(json.replace('fireball', 'no-such-id')),
    })
    await sel('dialog[open] [role=alert]').waitFor()
    await click('Close')
    await click('Save Shield')
    await click('Remove spell')
    await click('All Spells')
    await q('magic missile')
    await click('Save Magic Missile')
    await sel('.choices .btn').click()
    await click('My Spellbooks')
    await sel('.bookPicker select').selectOption({ index: 0 })
    await sel('#row-magic-missile').waitFor()
    await click('All Spells')
    await q('ball of bat guano')
    await click('Include descriptions in search')
    await sel('#row-fireball').waitFor()
    await click('Card view')
    await p.reload()
    await sel('.cards').waitFor()
    await p.setViewportSize({ width: 375, height: 812 })
    await q('prismatic wall')
    await sel('#row-prismatic-wall .spellName').click()
    await snap('long')
    await fits()
    await click('Open filters')
    await snap('mobileFilters')
    await click('Close')
    await click('My Spellbooks')
    await fits()
    await snap('mobileBook')
    await click('Quick guide')
    await click('Close')
    const huge = JSON.parse(json)
    huge.book.spells = JSON.parse(fs.readFileSync('src/data/catalog.json')).spells.map((x) => x.id)
    await sel('input[type=file]').setInputFiles({
      name: 'large.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(huge)),
    })
    await p.waitForFunction(() => document.querySelectorAll('article.spell').length === 664)
    await fits()
    await p.locator('.groupTitle').first().click()
    assert.ok((await p.locator('article.spell').count()) < 664)
    console.log('Browser workflows passed. Matching combined filters:', count)
    assert.deepEqual(errors, [])
  } catch (e) {
    console.error(errors, p.url())
    await snap('failure')
    throw e
  } finally {
    await b.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
